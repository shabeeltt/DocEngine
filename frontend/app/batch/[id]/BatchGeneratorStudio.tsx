"use client";

import { useState, useMemo, useRef, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TemplateModel } from "../../utils/templateTypes";
import { extractTemplateVariables } from "../../utils/templateCompiler";
import CodeSnippetBlock from "../../components/CodeSnippetBlock";
import {
  parseSpreadsheetFile,
  parseSpreadsheetText,
  exportSampleSpreadsheet,
  downloadBatchZipArchive,
  createColumnVariableMapping,
} from "../../utils/SpreadsheetFileParser";
import {
  FileSpreadsheet,
  Download,
  Upload,
  Archive,
  Loader2,
  Check,
  AlertCircle,
  FileText,
} from "lucide-react";

interface BatchGeneratorStudioProps {
  template: TemplateModel & { id: string };
  userId: string;
}

interface BatchRecord {
  id: string;
  data: Record<string, any>;
  status: "pending" | "generating" | "ready" | "failed";
  error?: string;
  pdfUrl?: string;
  blob?: Blob;
}

export default function BatchGeneratorStudio({ template }: BatchGeneratorStudioProps) {
  const router = useRouter();

  const handleBack = () => {
    setNavTarget("back");
    startNavigationTransition(() => {
      if (typeof window !== "undefined" && window.history.length > 1) {
        router.back();
      } else {
        router.push("/console");
      }
    });
  };

  const variables = useMemo(() => {
    return extractTemplateVariables(template.sections);
  }, [template.sections]);

  // initial sample data generator dynamically adapted to detected template variables
  const initialSampleRows: BatchRecord[] = useMemo(() => {
    const baseSample = template.sampleData || {};
    return [1, 2, 3].map((rowNum) => {
      const rowData: Record<string, any> = { ...baseSample };
      if (variables.length === 0) {
        // if template has no variables, make sure sample row identifiers are varied
        Object.keys(rowData).forEach((key) => {
          if (rowNum > 1 && typeof rowData[key] === "string" && /\d+/.test(rowData[key])) {
            rowData[key] = rowData[key].replace(/\d+/, (m: string) =>
              String(parseInt(m, 10) + rowNum - 1)
            );
          }
        });
      }
      variables.forEach((variable) => {
        if (rowData[variable] !== undefined && rowData[variable] !== "") {
          if (rowNum > 1 && typeof rowData[variable] === "string" && /\d+/.test(rowData[variable])) {
            rowData[variable] = rowData[variable].replace(/\d+/, (m: string) =>
              String(parseInt(m, 10) + rowNum - 1)
            );
          }
        } else {
          const norm = variable.toLowerCase();
          if (norm.includes("date")) {
            rowData[variable] = `2026-10-${String(20 + rowNum).padStart(2, "0")}`;
          } else if (norm.includes("email")) {
            rowData[variable] = `user${rowNum}@example.com`;
          } else if (norm.includes("name")) {
            const names = ["Vertex Analytics Inc", "Nexus Cloud Systems", "Horizon Distributed Corp"];
            rowData[variable] = names[rowNum - 1] || `Recipient ${rowNum}`;
          } else if (norm.includes("total") || norm.includes("amount") || norm.includes("price")) {
            rowData[variable] = `$${(1200 * rowNum).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
          } else if (norm.includes("no") || norm.includes("num") || norm.includes("id")) {
            rowData[variable] = `DOC-2026-${String(900 + rowNum)}`;
          } else {
            rowData[variable] = `Sample ${variable.replace(/_/g, " ")} ${rowNum}`;
          }
        }
      });
      return {
        id: `rec_${rowNum}`,
        data: rowData,
        status: "pending",
      };
    });
  }, [template.sampleData, variables]);

  const [records, setRecords] = useState<BatchRecord[]>(initialSampleRows);
  const [rawUploadedRows, setRawUploadedRows] = useState<Record<string, any>[] | null>(null);
  const [uploadedHeaders, setUploadedHeaders] = useState<string[]>([]);
  const [columnMapping, setColumnMapping] = useState<Record<string, string>>({});
  const [isMappingOpen, setIsMappingOpen] = useState(false);

  const [activeInputMode, setActiveInputMode] = useState<"table" | "csv_raw" | "json_raw">("table");
  const [rawText, setRawText] = useState<string>("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [isPackagingZip, setIsPackagingZip] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [activeApiView, setActiveApiView] = useState(false);
  const [isNavigating, startNavigationTransition] = useTransition();
  const [navTarget, setNavTarget] = useState<string | null>(null);

  const handleNav = (target: string, path: string) => {
    setNavTarget(target);
    startNavigationTransition(() => {
      router.push(path);
    });
  };

  const cancelBatchRef = useRef(false);
  const createdUrlsRef = useRef<string[]>([]);

  // revoke all object urls on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      createdUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch (_) {}
      });
      createdUrlsRef.current = [];
    };
  }, []);

  // apply column mapping to raw spreadsheet rows
  const applyMapping = (
    rows: Record<string, any>[],
    mapping: Record<string, string>
  ): BatchRecord[] => {
    return rows.map((row, idx) => {
      const mappedData: Record<string, any> = { ...row };
      variables.forEach((variable) => {
        const sourceColumn = mapping[variable];
        if (sourceColumn && row[sourceColumn] !== undefined) {
          mappedData[variable] = row[sourceColumn];
        } else if (mappedData[variable] === undefined) {
          mappedData[variable] = "";
        }
      });
      return {
        id: `row_${idx + 1}`,
        data: mappedData,
        status: "pending",
      };
    });
  };

  // handle user changing a variable's mapped column dropdown
  const handleMappingChange = (variable: string, selectedHeader: string) => {
    const updatedMapping = { ...columnMapping, [variable]: selectedHeader };
    setColumnMapping(updatedMapping);

    if (rawUploadedRows && rawUploadedRows.length > 0) {
      const updatedRecords = applyMapping(rawUploadedRows, updatedMapping);
      setRecords(updatedRecords);
    }
  };

  // handle raw csv or json import
  const handleApplyRawData = () => {
    setParseError(null);
    setUploadNotice(null);
    try {
      if (activeInputMode === "csv_raw") {
        const result = parseSpreadsheetText(rawText);
        setRawUploadedRows(result.rows);
        setUploadedHeaders(result.headers);

        const mapping = createColumnVariableMapping(result.headers, variables);
        setColumnMapping(mapping);

        const newRecords = applyMapping(result.rows, mapping);
        setRecords(newRecords);

        const mappedCount = Object.keys(mapping).length;
        if (mappedCount < variables.length) {
          setIsMappingOpen(true);
        }

        setUploadNotice(
          `Loaded ${result.rows.length} rows from CSV/TSV text. ${mappedCount} of ${variables.length} variables mapped.`
        );
      } else if (activeInputMode === "json_raw") {
        const parsed = JSON.parse(rawText);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          throw new Error("JSON must be a non-empty array of objects.");
        }
        const headers = Array.from(
          new Set(parsed.flatMap((item) => (typeof item === "object" && item !== null ? Object.keys(item) : [])))
        );
        setRawUploadedRows(parsed);
        setUploadedHeaders(headers);

        const mapping = createColumnVariableMapping(headers, variables);
        setColumnMapping(mapping);

        const newRecords = applyMapping(parsed, mapping);
        setRecords(newRecords);
        setUploadNotice(`Loaded ${parsed.length} records from raw JSON.`);
      }
      setActiveInputMode("table");
    } catch (err: any) {
      setParseError(err.message);
    }
  };

  // handle file upload (.xlsx, .xls, .csv, .tsv, .json)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setParseError(null);
    setUploadNotice(null);

    try {
      const result = await parseSpreadsheetFile(file);
      if (result.rows.length === 0) {
        throw new Error("No data rows found in spreadsheet.");
      }

      setRawUploadedRows(result.rows);
      setUploadedHeaders(result.headers);

      // auto-map columns to template variables using fuzzy/synonym matching
      const mapping = createColumnVariableMapping(result.headers, variables);
      setColumnMapping(mapping);

      const newRecords = applyMapping(result.rows, mapping);
      setRecords(newRecords);
      setActiveInputMode("table");

      const mappedCount = Object.keys(mapping).length;
      // if not all variables were auto-mapped, automatically expand the mapping UI
      if (mappedCount < variables.length) {
        setIsMappingOpen(true);
      } else {
        setIsMappingOpen(false);
      }

      setUploadNotice(
        `Imported ${result.rows.length} rows from "${file.name}". ${mappedCount} of ${variables.length} variables automatically mapped.`
      );
    } catch (err: any) {
      console.error("spreadsheet import error:", err);
      setParseError(err.message || "Failed to process spreadsheet file.");
    } finally {
      e.target.value = "";
    }
  };

  // generate single pdf and track blob url for cleanup
  const generateSinglePdf = async (record: BatchRecord): Promise<{ blob: Blob; url: string }> => {
    // if record already had a blob url, revoke it before creating a fresh one
    if (record.pdfUrl) {
      try {
        URL.revokeObjectURL(record.pdfUrl);
      } catch (_) {}
    }

    const response = await fetch("/api/generate-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        template,
        data: record.data,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.details || err.error || "Rendering failed");
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    createdUrlsRef.current.push(url);
    return { blob, url };
  };

  // cancel running batch
  const handleCancelBatch = () => {
    cancelBatchRef.current = true;
  };

  // run batch generation sequentially through concurrency queue with cancellation support
  const handleStartBatch = async () => {
    if (records.length === 0) return;
    cancelBatchRef.current = false;
    setIsProcessingBatch(true);
    setBatchProgress({ current: 0, total: records.length });

    const updated = [...records];

    for (let i = 0; i < updated.length; i++) {
      if (cancelBatchRef.current) {
        break;
      }

      setBatchProgress({ current: i + 1, total: updated.length });
      updated[i] = { ...updated[i], status: "generating", error: undefined };
      setRecords([...updated]);

      try {
        const { blob, url } = await generateSinglePdf(updated[i]);
        updated[i] = { ...updated[i], status: "ready", pdfUrl: url, blob };
      } catch (err: any) {
        updated[i] = { ...updated[i], status: "failed", error: err.message };
      }

      setRecords([...updated]);
    }

    setIsProcessingBatch(false);
  };

  // 1-click download all ready pdfs as a single zip archive
  const handleDownloadZip = async () => {
    const readyItems = records.filter((r) => r.status === "ready" && r.blob);
    if (readyItems.length === 0) return;

    setIsPackagingZip(true);
    try {
      const usedFilenames = new Map<string, number>();
      const zipItems = readyItems.map((rec, idx) => {
        const docIdentifier = rec.data.invoice_no || rec.data.id || `${idx + 1}`;
        const safeDocId = String(docIdentifier).replace(/[^a-zA-Z0-9_-]/g, "_");
        const safeName = template.name.toLowerCase().replace(/[^a-z0-9]/g, "-");
        
        let candidateName = `${safeName}-${safeDocId}.pdf`;
        const count = usedFilenames.get(candidateName) || 0;
        usedFilenames.set(candidateName, count + 1);

        if (count > 0) {
          candidateName = `${safeName}-${safeDocId}-${idx + 1}.pdf`;
        }

        return {
          filename: candidateName,
          blob: rec.blob!,
        };
      });

      const zipFilename = `${template.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-batch-${readyItems.length}-pdfs.zip`;
      await downloadBatchZipArchive(zipItems, zipFilename);
    } catch (err: any) {
      console.error("error packaging zip archive:", err);
    } finally {
      setIsPackagingZip(false);
    }
  };

  const readyCount = records.filter((r) => r.status === "ready").length;

  return (
    <div className="min-h-screen bg-page text-primary flex flex-col font-sans">
      {/* top navbar */}
      <header className="h-14 border-b border-theme bg-surface px-6 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            onMouseEnter={() => router.prefetch("/console")}
            disabled={isNavigating}
            className={`px-2.5 py-1.5 border font-semibold text-xs rounded-lg transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:cursor-wait shadow-xs shrink-0 ${
              isNavigating && navTarget === "back"
                ? "border-theme bg-surface text-muted"
                : "border-theme bg-surface-subtle hover:bg-surface hover:border-terracotta/50 text-primary"
            }`}
            title="Go back"
          >
            {isNavigating && navTarget === "back" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-muted" />
            ) : (
              <svg
                className="w-3.5 h-3.5 text-muted transition-colors"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2.5"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
            )}
            <span>{isNavigating && navTarget === "back" ? "Returning..." : "Back"}</span>
          </button>
          <div className="h-4 w-[1px] bg-theme" />
          <h1 className="font-bold text-sm tracking-tight text-primary flex items-center gap-2">
            <span>{template.name}</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-subtle border border-theme text-muted">
              Batch Generator
            </span>
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveApiView(!activeApiView)}
            className="px-3 py-1.5 border border-theme hover:border-terracotta/40 bg-surface-subtle font-medium text-xs rounded-lg transition-colors cursor-pointer"
          >
            {activeApiView ? "Hide API Info" : "Developer REST API"}
          </button>
          <button
            type="button"
            onClick={() => handleNav("designer", `/editor/${template.id}`)}
            onMouseEnter={() => router.prefetch(`/editor/${template.id}`)}
            disabled={isNavigating}
            className={`px-3 py-1.5 border font-medium text-xs rounded-lg transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:cursor-wait shadow-xs ${
              isNavigating && navTarget === "designer"
                ? "border-terracotta bg-surface text-terracotta ring-1 ring-terracotta/30"
                : "border-theme hover:border-terracotta/40 bg-surface-subtle text-primary"
            }`}
          >
            {isNavigating && navTarget === "designer" ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-terracotta" />
                <span>Opening Designer...</span>
              </>
            ) : (
              <span>Open Designer</span>
            )}
          </button>
        </div>
      </header>

      {/* main content container */}
      <main className="flex-1 w-full px-6 lg:px-10 py-6 space-y-5">
        {/* developer rest api panel */}
        {activeApiView && (
          <div className="border border-theme bg-surface rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-theme">
              <div>
                <h2 className="text-xs font-bold text-primary tracking-tight">
                  Developer REST API Endpoint
                </h2>
                <p className="text-[11px] text-muted mt-0.5">
                  Generate PDFs on the fly from backend microservices or background automation pipelines.
                </p>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-subtle border border-theme text-terracotta font-semibold">
                POST /api/generate-pdf
              </span>
            </div>

            <div className="mt-4">
              <CodeSnippetBlock
                language="bash"
                code={`curl -X POST https://your-domain.com/api/generate-pdf \\
  -H "Authorization: Bearer doc_live_YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "template": { "id": "${template.id}" },
    "data": ${JSON.stringify(records[0]?.data || template.sampleData || {}, null, 2)}
  }' --output document.pdf`}
              />
            </div>
          </div>
        )}

        {/* variables & download template header bar */}
        <div className="border border-theme bg-surface rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted">
              Template Variables ({variables.length})
            </h2>
            <div className="mt-2 flex flex-wrap gap-1.5 items-center">
              {variables.map((v) => (
                <span
                  key={v}
                  className="text-xs font-mono px-2 py-1 rounded bg-surface-subtle border border-subtle text-terracotta font-medium"
                >
                  {`{{${v}}}`}
                </span>
              ))}
              {variables.length === 0 && (
                <span className="text-xs text-muted italic">
                  No dynamic placeholders found in template blocks.
                </span>
              )}
            </div>
          </div>

          {/* spreadsheet actions: upload and template download */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* download pre-formatted spreadsheet template */}
            <button
              type="button"
              onClick={() => exportSampleSpreadsheet(variables, template.sampleData, "xlsx", template.name)}
              className="px-3 py-1.5 border border-theme hover:border-terracotta/40 bg-surface-subtle text-xs font-medium rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 shadow-xs"
              title="Download an Excel file pre-filled with matching column headers"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-green-600" />
              <span>Download Excel Template</span>
            </button>
            <button
              type="button"
              onClick={() => exportSampleSpreadsheet(variables, template.sampleData, "csv", template.name)}
              className="px-2.5 py-1.5 border border-theme hover:border-terracotta/40 bg-surface-subtle text-xs font-medium rounded-lg cursor-pointer transition-colors flex items-center gap-1 shadow-xs"
              title="Download a CSV template"
            >
              <FileText className="w-3.5 h-3.5 text-muted" />
              <span>CSV</span>
            </button>

            {/* upload spreadsheet file */}
            <label className="px-3.5 py-1.5 bg-nav-btn font-semibold text-xs rounded-lg cursor-pointer transition-colors flex items-center gap-1.5 shadow-xs">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Spreadsheet</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                setRecords(initialSampleRows);
                setRawUploadedRows(null);
                setUploadedHeaders([]);
                setColumnMapping({});
                setIsMappingOpen(false);
                setActiveInputMode("table");
                setUploadNotice(null);
                setParseError(null);
              }}
              className="px-3 py-1.5 border border-theme hover:border-terracotta/40 bg-surface-subtle text-xs font-medium rounded-lg cursor-pointer transition-colors"
            >
              Reset
            </button>
          </div>
        </div>

        {/* upload feedback notice */}
        {uploadNotice && (
          <div className="p-3 bg-surface border border-green-500/30 rounded-xl text-xs text-green-600 flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{uploadNotice}</span>
            </div>
            {uploadedHeaders.length > 0 && !isMappingOpen && (
              <button
                type="button"
                onClick={() => setIsMappingOpen(true)}
                className="text-[11px] font-semibold text-terracotta hover:underline cursor-pointer ml-3"
              >
                Configure Column Mapping
              </button>
            )}
          </div>
        )}

        {/* parse error notice */}
        {parseError && (
          <div className="p-3 bg-surface border border-red-500/30 rounded-xl text-xs text-red-500 flex items-center gap-2 shadow-xs">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        )}

        {/* visual spreadsheet column mapping card */}
        {uploadedHeaders.length > 0 && (
          <div className="border border-theme bg-surface rounded-xl p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-theme gap-2">
              <div>
                <h3 className="text-xs font-bold text-primary tracking-tight flex items-center gap-2">
                  <span>Spreadsheet Column Mapping</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-subtle border border-theme text-muted">
                    {uploadedHeaders.length} columns in file
                  </span>
                </h3>
                <p className="text-[11px] text-muted mt-0.5 leading-normal">
                  Map each template variable to a column from your spreadsheet. The table updates in real time.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-medium text-muted">
                  {variables.filter((v) => Boolean(columnMapping[v])).length} of {variables.length} mapped
                </span>
                <button
                  type="button"
                  onClick={() => setIsMappingOpen(!isMappingOpen)}
                  className="px-2.5 py-1 text-xs font-semibold border border-theme rounded-lg bg-surface-subtle hover:bg-surface transition-colors cursor-pointer"
                >
                  {isMappingOpen ? "Collapse Mapping" : "Edit Mapping"}
                </button>
              </div>
            </div>

            {isMappingOpen && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {variables.map((variable) => {
                  const mappedCol = columnMapping[variable] || "";
                  const previewVal = mappedCol && rawUploadedRows?.[0]?.[mappedCol];

                  return (
                    <div
                      key={variable}
                      className={`p-3 rounded-xl border transition-colors flex flex-col gap-2 ${
                        mappedCol
                          ? "border-theme bg-surface-subtle/40"
                          : "border-terracotta/40 bg-terracotta/5"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-bold text-terracotta">
                          {`{{${variable}}}`}
                        </span>
                        {mappedCol ? (
                          <span className="text-[10px] text-green-600 font-semibold flex items-center gap-1">
                            <Check className="w-3 h-3" /> Mapped
                          </span>
                        ) : (
                          <span className="text-[10px] text-terracotta font-semibold">
                            Needs Mapping
                          </span>
                        )}
                      </div>

                      <select
                        value={mappedCol}
                        onChange={(e) => handleMappingChange(variable, e.target.value)}
                        className="w-full h-8 px-2 text-xs bg-surface border border-theme rounded-lg text-primary focus:outline-none focus:border-terracotta transition-colors font-medium cursor-pointer"
                      >
                        <option value="">-- Choose column from Excel --</option>
                        {uploadedHeaders.map((header) => {
                          const preview = rawUploadedRows?.[0]?.[header];
                          const previewStr =
                            preview !== undefined && preview !== ""
                              ? ` (e.g. "${String(preview).slice(0, 16)}")`
                              : "";
                          return (
                            <option key={header} value={header}>
                              {header}
                              {previewStr}
                            </option>
                          );
                        })}
                      </select>

                      {previewVal !== undefined && previewVal !== "" && (
                        <div className="text-[10px] text-muted truncate">
                          Row 1 preview:{" "}
                          <span className="font-mono text-primary font-medium">
                            {String(previewVal)}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* table container */}
        <div className="border border-theme bg-surface rounded-xl overflow-hidden shadow-xs">
          <div className="flex items-center justify-between border-b border-theme px-4 py-2.5 bg-surface-subtle">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveInputMode("table")}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeInputMode === "table"
                    ? "bg-surface text-primary shadow-xs"
                    : "text-muted hover:text-primary"
                }`}
              >
                Table View ({records.length} records)
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveInputMode("csv_raw");
                  setRawText(
                    variables.join(",") +
                      "\n" +
                      records.map((r) => variables.map((v) => r.data[v] || "").join(",")).join("\n")
                  );
                }}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeInputMode === "csv_raw"
                    ? "bg-surface text-primary shadow-xs"
                    : "text-muted hover:text-primary"
                }`}
              >
                Raw CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveInputMode("json_raw");
                  setRawText(JSON.stringify(records.map((r) => r.data), null, 2));
                }}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeInputMode === "json_raw"
                    ? "bg-surface text-primary shadow-xs"
                    : "text-muted hover:text-primary"
                }`}
              >
                Raw JSON
              </button>
            </div>

            <div className="flex items-center gap-2">
              {readyCount > 0 && (
                <button
                  type="button"
                  onClick={handleDownloadZip}
                  disabled={isPackagingZip}
                  className="px-3.5 py-1.5 bg-surface border border-theme hover:border-terracotta/40 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                  title="Download all rendered PDFs in a single clean ZIP archive"
                >
                  {isPackagingZip ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Archive className="w-3.5 h-3.5 text-terracotta" />
                  )}
                  <span>
                    {isPackagingZip
                      ? "Packaging ZIP..."
                      : `Download All as ZIP (${readyCount})`}
                  </span>
                </button>
              )}

              {isProcessingBatch && (
                <button
                  type="button"
                  onClick={handleCancelBatch}
                  className="px-3 py-1.5 border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 text-red-500 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Stop Batch
                </button>
              )}

              <button
                type="button"
                onClick={handleStartBatch}
                disabled={isProcessingBatch || records.length === 0}
                className="px-4 py-1.5 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-50 flex items-center gap-1.5"
              >
                {isProcessingBatch && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {isProcessingBatch
                    ? `Rendering ${batchProgress?.current || 0} of ${batchProgress?.total || 0}...`
                    : `Generate ${records.length} PDFs`}
                </span>
              </button>
            </div>
          </div>

          {/* raw text editor mode */}
          {activeInputMode !== "table" && (
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-muted">
                <span>
                  {activeInputMode === "csv_raw"
                    ? "Paste comma-separated rows with variable names as the header line."
                    : "Paste a JSON array of objects with keys matching template variables."}
                </span>
                <button
                  type="button"
                  onClick={handleApplyRawData}
                  className="px-3 py-1 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  Parse & Load Table
                </button>
              </div>

              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={12}
                className="w-full font-mono text-xs p-3 bg-page border border-theme rounded-lg text-primary focus:outline-none focus:border-terracotta transition-colors resize-y"
                placeholder={
                  activeInputMode === "csv_raw"
                    ? "invoice_no,customer_name,grand_total\nINV-01,Acme Corp,$120.00"
                    : '[\n  {\n    "invoice_no": "INV-01"\n  }\n]'
                }
              />
            </div>
          )}

          {/* tabular preview mode */}
          {activeInputMode === "table" && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-theme bg-surface-subtle text-muted uppercase text-[10px] tracking-wider">
                    <th className="py-2.5 px-4 w-12 font-medium">#</th>
                    <th className="py-2.5 px-4 w-28 font-medium">Status</th>
                    {variables.map((v) => (
                      <th key={v} className="py-2.5 px-4 font-mono font-medium lowercase">
                        {v}
                      </th>
                    ))}
                    <th className="py-2.5 px-4 w-32 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-theme">
                  {records.map((rec, idx) => (
                    <tr key={rec.id} className="hover:bg-surface-subtle/50 transition-colors">
                      <td className="py-2.5 px-4 text-muted text-[11px] font-mono">{idx + 1}</td>
                      <td className="py-2.5 px-4">
                        {rec.status === "pending" && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-surface-subtle border border-theme text-muted">
                            Pending
                          </span>
                        )}
                        {rec.status === "generating" && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-terracotta/10 border border-terracotta/30 text-terracotta animate-pulse">
                            Rendering
                          </span>
                        )}
                        {rec.status === "ready" && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-green-500/10 border border-green-500/30 text-green-600 font-semibold flex items-center gap-1 w-fit">
                            <Check className="w-3 h-3" />
                            <span>Ready</span>
                          </span>
                        )}
                        {rec.status === "failed" && (
                          <span
                            className="text-[10px] font-medium px-2 py-0.5 rounded bg-red-500/10 border border-red-500/30 text-red-500"
                            title={rec.error}
                          >
                            Failed
                          </span>
                        )}
                      </td>

                      {variables.map((v) => (
                        <td key={v} className="p-1 font-mono text-[11px] text-primary">
                          <input
                            type="text"
                            value={rec.data[v] !== undefined ? String(rec.data[v]) : ""}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRecords((prev) => {
                                const next = [...prev];
                                next[idx] = {
                                  ...next[idx],
                                  data: {
                                    ...next[idx].data,
                                    [v]: val,
                                  },
                                };
                                return next;
                              });
                            }}
                            className="w-full px-2 py-1 bg-transparent hover:bg-surface-subtle focus:bg-surface border border-transparent hover:border-theme focus:border-terracotta rounded text-[11px] font-mono text-primary outline-none transition-colors"
                            placeholder="empty"
                          />
                        </td>
                      ))}

                      <td className="py-2.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {rec.pdfUrl ? (
                            <a
                              href={rec.pdfUrl}
                              download={`${template.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-${rec.data.invoice_no || idx + 1}.pdf`}
                              className="px-2.5 py-1 bg-nav-btn font-semibold text-[11px] rounded-md transition-colors shadow-xs flex items-center gap-1"
                            >
                              <Download className="w-3 h-3" />
                              <span>PDF</span>
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={async () => {
                                const updated = [...records];
                                updated[idx] = { ...updated[idx], status: "generating", error: undefined };
                                setRecords([...updated]);
                                try {
                                  const { blob, url } = await generateSinglePdf(updated[idx]);
                                  updated[idx] = { ...updated[idx], status: "ready", pdfUrl: url, blob };
                                } catch (e: any) {
                                  updated[idx] = { ...updated[idx], status: "failed", error: e.message };
                                }
                                setRecords([...updated]);
                              }}
                              disabled={rec.status === "generating"}
                              className="text-muted hover:text-primary text-[11px] font-medium transition-colors cursor-pointer"
                            >
                              Test PDF
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
