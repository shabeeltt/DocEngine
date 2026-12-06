"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { TemplateModel } from "../../utils/templateTypes";
import { templateVariableNames } from "../../utils/templateRecord";
import CodeSnippetBlock from "../../components/CodeSnippetBlock";
import {
  parseSpreadsheetFile,
  parseSpreadsheetText,
  exportSampleSpreadsheet,
  groupTableColumns,
  downloadBatchZipArchive,
  createColumnVariableMapping,
  prepareUploadedRows,
} from "../../utils/SpreadsheetFileParser";
import { checkBatchRows, isEmptyValue, templateDataNeeds } from "../../utils/batchDataChecks";
import { valueText } from "../../utils/templateCompiler";
import { AlertTriangle, ArrowLeft, Download, Loader2, Upload } from "lucide-react";
import { getErrorMessage } from "../../utils/errorHelpers";
import { buildFileName, defaultFileNamePattern, makeFileNamesUnique } from "../../utils/fileNames";
import { isModifier } from "../../utils/keyboard";
import { showToast } from "../../components/Toaster";
import ShortcutHelp from "../../components/ShortcutHelp";
import VariableField from "../../components/VariableField";
import SelectMenu from "../../components/SelectMenu";
import { useLeaveConfirm } from "../../utils/useLeaveConfirm";

const BATCH_SHORTCUTS = [
  { keys: "Ctrl U", action: "Upload file" },
  { keys: "Ctrl Enter", action: "Generate PDFs" },
  { keys: "?", action: "Show shortcuts" },
];

interface BatchGeneratorStudioProps {
  template: TemplateModel & { id: string };
  userId: string;
}

interface BatchRecord {
  id: string;
  data: Record<string, unknown>;
  status: "pending" | "generating" | "ready" | "failed";
  error?: string;
  pdfUrl?: string;
  blob?: Blob;
}

// " (2 empty rows skipped)" after an import, or nothing
function blankNote(count: number): string {
  return count > 0 ? ` (${count} empty ${count === 1 ? "row" : "rows"} skipped)` : "";
}

export default function BatchGeneratorStudio({ template }: BatchGeneratorStudioProps) {
  const variables = useMemo(() => {
    return templateVariableNames(template);
  }, [template]);

  // initial sample data generator dynamically adapted to detected template variables
  const initialSampleRows: BatchRecord[] = useMemo(() => {
    const baseSample = template.sampleData || {};
    return [1, 2, 3].map((rowNum) => {
      const rowData: Record<string, unknown> = { ...baseSample };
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
  const [rawUploadedRows, setRawUploadedRows] = useState<Record<string, unknown>[] | null>(null);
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
  const cancelBatchRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // pdf file names, e.g. "{{invoice_no}}" or "{{customer_name}}-{{row}}"
  const [fileNamePattern, setFileNamePattern] = useState(() => defaultFileNamePattern(variables));
  const createdUrlsRef = useRef<string[]>([]);

  // revoke all object urls on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      createdUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      });
      createdUrlsRef.current = [];
    };
  }, []);

  // apply column mapping to raw spreadsheet rows
  const applyMapping = (
    rows: Record<string, unknown>[],
    mapping: Record<string, string>
  ): BatchRecord[] => {
    return rows.map((row, idx) => {
      // turn items.1.description style columns into table rows first
      const mappedData = groupTableColumns(row);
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
          `Loaded ${result.rows.length} rows from CSV/TSV text${blankNote(result.blankRows)}. ${mappedCount} of ${variables.length} variables mapped.`
        );
      } else if (activeInputMode === "json_raw") {
        let parsed: unknown;
        try {
          parsed = JSON.parse(rawText);
        } catch {
          throw new Error("The JSON could not be read. Check for a missing comma or quote.");
        }
        const result = prepareUploadedRows(parsed);
        setRawUploadedRows(result.rows);
        setUploadedHeaders(result.headers);

        const mapping = createColumnVariableMapping(result.headers, variables);
        setColumnMapping(mapping);

        const newRecords = applyMapping(result.rows, mapping);
        setRecords(newRecords);
        if (Object.keys(mapping).length < variables.length) setIsMappingOpen(true);
        setUploadNotice(`Loaded ${result.rows.length} rows from JSON${blankNote(result.blankRows)}.`);
      }
      setActiveInputMode("table");
    } catch (err) {
      setParseError(getErrorMessage(err, "Something went wrong."));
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
        `Imported ${result.rows.length} rows from "${file.name}"${blankNote(result.blankRows)}. ${mappedCount} of ${variables.length} variables automatically mapped.`
      );
    } catch (err) {
      console.error("spreadsheet import error:", err);
      setParseError(getErrorMessage(err, "Failed to process spreadsheet file."));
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
      } catch {}
    }

    const send = () =>
      fetch("/api/generate-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template,
          data: record.data,
          source: "excel_batch",
        }),
      });

    // "busy" (503) and "too many requests" (429) are temporary: wait as asked, or longer each time, and try again
    let response = await send();
    for (let attempt = 1; attempt <= 4 && (response.status === 503 || response.status === 429); attempt++) {
      if (cancelBatchRef.current) break;
      const askedSeconds = Number(response.headers.get("retry-after"));
      const waitMs = Math.min(30_000, (askedSeconds > 0 ? askedSeconds * 1000 : 2000) * attempt);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
      if (cancelBatchRef.current) break;
      response = await send();
    }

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

  // render rows three at a time, with stop support. onlyFailed retries just the rows that failed.
  const handleStartBatch = async (onlyFailed = false) => {
    if (records.length === 0 || isProcessingBatch) return;
    const updated = [...records];
    const queue = updated.map((_, i) => i).filter((i) => !onlyFailed || updated[i].status === "failed");
    if (queue.length === 0) return;

    cancelBatchRef.current = false;
    setIsProcessingBatch(true);
    setBatchProgress({ current: 0, total: queue.length });
    let doneCount = 0;

    // each runner takes the next row from the queue until none are left
    const runner = async () => {
      while (queue.length > 0 && !cancelBatchRef.current) {
        const i = queue.shift()!;
        updated[i] = { ...updated[i], status: "generating", error: undefined };
        setRecords([...updated]);

        try {
          const { blob, url } = await generateSinglePdf(updated[i]);
          updated[i] = { ...updated[i], status: "ready", pdfUrl: url, blob };
        } catch (err) {
          updated[i] = { ...updated[i], status: "failed", error: getErrorMessage(err, "Something went wrong.") };
        }

        doneCount++;
        setBatchProgress({ current: doneCount, total: doneCount + queue.length });
        setRecords([...updated]);
      }
    };

    // three rows render at the same time, matching the worker's small concurrency budget
    await Promise.all([runner(), runner(), runner()]);

    setIsProcessingBatch(false);
    const failed = updated.filter((r) => r.status === "failed").length;
    if (failed > 0) showToast(`${failed} ${failed === 1 ? "row" : "rows"} failed`, { tone: "error" });
  };

  // 1-click download all ready pdfs as a single zip archive
  const handleDownloadZip = async () => {
    const readyItems = records.filter((r) => r.status === "ready" && r.blob);
    if (readyItems.length === 0) return;

    setIsPackagingZip(true);
    try {
      const names = makeFileNamesUnique(
        records
          .map((rec, idx) => (rec.status === "ready" && rec.blob ? buildFileName(fileNamePattern, rec.data, idx + 1) : ""))
          .filter(Boolean)
      );
      const zipItems = readyItems.map((rec, idx) => ({ filename: names[idx], blob: rec.blob! }));

      const zipFilename = `${template.name.toLowerCase().replace(/[^a-z0-9]/g, "-")}-batch-${readyItems.length}-pdfs.zip`;
      await downloadBatchZipArchive(zipItems, zipFilename);
    } catch (err) {
      console.error("error packaging zip archive:", err);
      showToast("Could not build the zip file", { tone: "error" });
    } finally {
      setIsPackagingZip(false);
    }
  };

  const readyCount = records.filter((r) => r.status === "ready").length;

  // uploaded rows and rendered pdfs only live in this tab, so warn before they are lost
  const hasWork = rawUploadedRows !== null || readyCount > 0 || isProcessingBatch;
  const { confirmLeave, leaveDialog } = useLeaveConfirm(
    hasWork,
    "Your uploaded rows and rendered PDFs only live on this page and will be lost."
  );

  const mappedCount = variables.filter((v) => Boolean(columnMapping[v])).length;

  // problems found in the rows before rendering: missing columns, empty values, codes that will not work
  const dataNeeds = useMemo(() => templateDataNeeds(template), [template]);
  const batchChecks = useMemo(
    () =>
      checkBatchRows({
        variables,
        needs: dataNeeds,
        rows: records.map((r) => r.data),
        upload: rawUploadedRows ? { headers: uploadedHeaders, mapping: columnMapping } : null,
        fileNamePattern,
      }),
    [variables, dataNeeds, records, rawUploadedRows, uploadedHeaders, columnMapping, fileNamePattern]
  );
  const batchWarnings = batchChecks.filter((c) => c.level === "warning");
  const batchNotes = batchChecks.filter((c) => c.level === "note");
  const optionalVariables = new Set(dataNeeds.optional);
  const failedCount = records.filter((r) => r.status === "failed").length;

  // shortcuts: ctrl+u uploads, ctrl+enter generates. re-added each render to see the latest state.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isModifier(e)) return;
      if (e.key.toLowerCase() === "u") {
        e.preventDefault();
        fileInputRef.current?.click();
      } else if (e.key === "Enter") {
        e.preventDefault();
        handleStartBatch();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  // render one row from its button, without touching the other rows
  const handleRenderOne = async (recordId: string) => {
    const record = records.find((r) => r.id === recordId);
    if (!record) return;
    const update = (changes: Partial<BatchRecord>) =>
      setRecords((prev) => prev.map((r) => (r.id === recordId ? { ...r, ...changes } : r)));

    update({ status: "generating", error: undefined });
    try {
      const { blob, url } = await generateSinglePdf(record);
      update({ status: "ready", pdfUrl: url, blob });
    } catch (err) {
      update({ status: "failed", error: getErrorMessage(err, "Something went wrong.") });
    }
  };

  const handleReset = () => {
    setRecords(initialSampleRows);
    setRawUploadedRows(null);
    setUploadedHeaders([]);
    setColumnMapping({});
    setIsMappingOpen(false);
    setActiveInputMode("table");
    setUploadNotice(null);
    setParseError(null);
  };

  const showRawCsv = () => {
    setActiveInputMode("csv_raw");
    setRawText(
      variables.join(",") +
        "\n" +
        records.map((r) => variables.map((v) => r.data[v] || "").join(",")).join("\n")
    );
  };

  const showRawJson = () => {
    setActiveInputMode("json_raw");
    setRawText(JSON.stringify(records.map((r) => r.data), null, 2));
  };

  // shared button styles
  const secondaryButton =
    "h-8 px-3 inline-flex items-center gap-1.5 border border-theme bg-surface hover:bg-surface-subtle text-primary text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50";
  const primaryButton =
    "h-8 px-3 inline-flex items-center gap-1.5 bg-nav-btn text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50";
  const modeTab = (active: boolean) =>
    `h-7 px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
      active ? "bg-surface-subtle text-primary" : "text-muted hover:text-primary"
    }`;

  const statusText: Record<BatchRecord["status"], { label: string; color: string }> = {
    pending: { label: "Pending", color: "text-muted" },
    generating: { label: "Rendering", color: "text-terracotta" },
    ready: { label: "Ready", color: "text-green-600" },
    failed: { label: "Failed", color: "text-red-600" },
  };

  return (
    <div className="min-h-screen bg-page text-primary flex flex-col">
      {/* top bar */}
      <header className="h-12 border-b border-theme bg-surface px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/console?tab=templates"
            onClick={confirmLeave}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-muted transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </Link>
          <div className="h-4 w-px bg-theme shrink-0" />
          <h1 className="text-sm font-semibold text-primary truncate">{template.name}</h1>
          <span className="hidden sm:inline text-xs text-muted shrink-0">/ Batch</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ShortcutHelp shortcuts={BATCH_SHORTCUTS} />
          <button type="button" onClick={() => setActiveApiView(!activeApiView)} className={`${secondaryButton} hidden sm:inline-flex`}>
            {activeApiView ? "Hide API example" : "API example"}
          </button>
          <Link href={`/editor/${template.id}`} onClick={confirmLeave} className={secondaryButton}>
            Open editor
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full px-4 sm:px-6 py-5 space-y-4">
        {/* api example for the same template */}
        {activeApiView && (
          <section className="border border-theme bg-surface rounded-lg p-4 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-primary">Generate from your own code</h2>
              <span className="text-xs font-mono text-muted">POST /api/generate-pdf</span>
            </div>
            <CodeSnippetBlock
              language="bash"
              code={`curl -X POST "$DOCENGINE_URL/api/generate-pdf" \\
  -H "Authorization: Bearer $DOCENGINE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "template": { "id": "${template.id}" },
    "data": ${JSON.stringify(records[0]?.data || template.sampleData || {}, null, 2)}
  }' --output document.pdf`}
            />
          </section>
        )}

        {/* variables and file actions */}
        <section className="border border-theme bg-surface rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-primary">
              Variables <span className="text-muted font-normal">{variables.length}</span>
            </h2>
            <div className="mt-2 flex flex-wrap gap-1">
              {variables.map((v) => (
                <span key={v} className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-surface-subtle text-muted">
                  {`{{${v}}}`}
                </span>
              ))}
              {variables.length === 0 && (
                <span className="text-xs text-muted">This template has no variables yet.</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportSampleSpreadsheet(variables, template.sampleData, "xlsx", template.name)}
              className={secondaryButton}
              title="Excel file with the right column names"
            >
              Excel template
            </button>
            <button
              type="button"
              onClick={() => exportSampleSpreadsheet(variables, template.sampleData, "csv", template.name)}
              className={secondaryButton}
            >
              CSV template
            </button>
            <button type="button" onClick={handleReset} className={secondaryButton}>
              Reset
            </button>
            <label className={primaryButton}>
              <Upload className="w-3.5 h-3.5" />
              Upload file
              <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv,.tsv,.json" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        </section>

        {/* upload result and errors */}
        {uploadNotice && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted">{uploadNotice}</span>
            {uploadedHeaders.length > 0 && !isMappingOpen && (
              <button
                type="button"
                onClick={() => setIsMappingOpen(true)}
                className="text-primary underline underline-offset-2 cursor-pointer"
              >
                Edit column mapping
              </button>
            )}
          </div>
        )}
        {parseError && <p className="text-xs text-red-600">{parseError}</p>}

        {/* column mapping */}
        {uploadedHeaders.length > 0 && (
          <section className="border border-theme bg-surface rounded-lg">
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-primary">Column mapping</h2>
                <p className="text-xs text-muted mt-0.5">
                  {mappedCount} of {variables.length} variables matched to {uploadedHeaders.length} columns in the file.
                </p>
              </div>
              <button type="button" onClick={() => setIsMappingOpen(!isMappingOpen)} className={secondaryButton}>
                {isMappingOpen ? "Hide" : "Edit"}
              </button>
            </div>

            {isMappingOpen && (
              <div className="border-t border-subtle p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3">
                {variables.map((variable) => {
                  const mappedCol = columnMapping[variable] || "";
                  const previewVal = mappedCol ? rawUploadedRows?.[0]?.[mappedCol] : undefined;

                  return (
                    <label key={variable} className="block">
                      <span className="flex items-center justify-between text-xs mb-1">
                        <span className="font-mono text-primary">{variable}</span>
                        {!mappedCol && <span className="text-terracotta">Not matched</span>}
                      </span>
                      <SelectMenu
                        label={`Column for ${variable}`}
                        value={mappedCol}
                        onChange={(value) => handleMappingChange(variable, value)}
                        className="w-full"
                        options={[
                          { value: "", label: "Choose a column" },
                          ...uploadedHeaders.map((header) => ({ value: header, label: header })),
                        ]}
                      />
                      {previewVal !== undefined && previewVal !== "" && (
                        <span className="block mt-1 text-[11px] text-muted truncate">
                          Row 1: <span className="font-mono">{String(previewVal)}</span>
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* checks on the data before rendering */}
        {batchChecks.length > 0 && (
          <section className="border border-theme bg-surface rounded-lg px-4 py-3">
            <h2 className="text-sm font-semibold text-primary flex items-center gap-1.5">
              {batchWarnings.length > 0 && <AlertTriangle className="w-3.5 h-3.5 text-terracotta" />}
              {batchWarnings.length > 0
                ? `Check before generating: ${batchWarnings.length} ${batchWarnings.length === 1 ? "problem" : "problems"}`
                : "Notes on this batch"}
            </h2>
            <ul className="mt-2 space-y-1 text-xs">
              {batchWarnings.map((check) => (
                <li key={check.id} className="text-primary pl-3 border-l-2 border-[#D98F56]">
                  {check.message}
                </li>
              ))}
              {batchNotes.map((check) => (
                <li key={check.id} className="text-muted pl-3 border-l-2 border-theme">
                  {check.message}
                </li>
              ))}
            </ul>
            {batchWarnings.length > 0 && (
              <p className="mt-2 text-[11px] text-muted">You can still generate. Empty cells are marked in the table below.</p>
            )}
          </section>
        )}

        {/* rows */}
        <section className="border border-theme bg-surface rounded-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-theme px-3 py-2">
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => setActiveInputMode("table")} className={modeTab(activeInputMode === "table")}>
                Rows <span className="text-muted">{records.length}</span>
              </button>
              <button type="button" onClick={showRawCsv} className={modeTab(activeInputMode === "csv_raw")}>
                CSV
              </button>
              <button type="button" onClick={showRawJson} className={modeTab(activeInputMode === "json_raw")}>
                JSON
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-muted" title="Use {{variables}} and {{row}}">
                File name
                <div className="w-44">
                  <VariableField
                    value={fileNamePattern}
                    onChange={setFileNamePattern}
                    variables={[...variables, "row"]}
                    className="w-full h-8 px-2 font-mono text-xs bg-surface border border-theme rounded-md text-primary focus:outline-none focus:border-muted"
                  />
                </div>
              </label>
              {failedCount > 0 && !isProcessingBatch && (
                <button type="button" onClick={() => handleStartBatch(true)} className={secondaryButton}>
                  Retry failed ({failedCount})
                </button>
              )}
              {readyCount > 0 && (
                <button type="button" onClick={handleDownloadZip} disabled={isPackagingZip} className={secondaryButton}>
                  {!isPackagingZip && <Download className="w-3.5 h-3.5" />}
                  <span>{isPackagingZip ? "Zipping..." : `Download zip (${readyCount})`}</span>
                  {isPackagingZip && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                </button>
              )}
              {isProcessingBatch && (
                <button type="button" onClick={handleCancelBatch} className={`${secondaryButton} hover:text-red-600`}>
                  Stop
                </button>
              )}
              <button
                type="button"
                onClick={() => handleStartBatch()}
                disabled={isProcessingBatch || records.length === 0}
                className={primaryButton}
              >
                <span>
                  {isProcessingBatch
                    ? `Rendering ${batchProgress?.current || 0} of ${batchProgress?.total || 0}`
                    : `Generate ${records.length} ${records.length === 1 ? "PDF" : "PDFs"}`}
                </span>
                {isProcessingBatch && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              </button>
            </div>
          </div>

          {/* paste csv or json */}
          {activeInputMode !== "table" && (
            <div className="p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <span>
                  {activeInputMode === "csv_raw"
                    ? "Comma separated rows, with variable names on the first line."
                    : "A JSON array of objects whose keys match the variables."}
                </span>
                <button type="button" onClick={handleApplyRawData} className={primaryButton}>
                  Load rows
                </button>
              </div>
              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={12}
                className="w-full font-mono text-xs p-3 bg-page border border-theme rounded-md text-primary focus:outline-none focus:border-muted resize-y"
                placeholder={
                  activeInputMode === "csv_raw"
                    ? "invoice_no,customer_name,grand_total\nINV-01,Acme Corp,$120.00"
                    : '[\n  {\n    "invoice_no": "INV-01"\n  }\n]'
                }
              />
            </div>
          )}

          {/* editable table */}
          {activeInputMode === "table" && (
            <div className="overflow-x-auto overflow-y-hidden">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-theme text-muted">
                    <th className="py-2 px-3 w-10 font-medium">#</th>
                    <th className="py-2 px-3 w-24 font-medium">Status</th>
                    {variables.map((v) => (
                      <th key={v} className="py-2 px-3 font-mono font-normal whitespace-nowrap">
                        {v}
                      </th>
                    ))}
                    <th className="py-2 px-3 w-28" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-theme">
                  {records.map((rec, idx) => (
                    <tr key={rec.id} className="hover:bg-surface-subtle/60 transition-colors">
                      <td className="py-1.5 px-3 text-muted font-mono tabular-nums">{idx + 1}</td>
                      <td className="py-1.5 px-3 whitespace-nowrap">
                        <span className={statusText[rec.status].color} title={rec.error}>
                          {statusText[rec.status].label}
                        </span>
                      </td>

                      {variables.map((v) => (
                        <td
                          key={v}
                          className={`py-1 px-1.5 ${
                            !optionalVariables.has(v) && isEmptyValue(rec.data[v]) ? "bg-[#D98F56]/10" : ""
                          }`}
                        >
                          <input
                            type="text"
                            value={valueText(rec.data[v])}
                            disabled={isProcessingBatch}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRecords((prev) =>
                                prev.map((r) => (r.id === rec.id ? { ...r, data: { ...r.data, [v]: val } } : r))
                              );
                            }}
                            className="w-full min-w-28 h-7 px-1.5 bg-transparent border border-transparent hover:border-theme focus:border-muted focus:bg-surface rounded font-mono text-[11px] text-primary outline-none disabled:opacity-60"
                            placeholder="empty"
                          />
                        </td>
                      ))}

                      <td className="py-1.5 px-3 text-right whitespace-nowrap">
                        {rec.pdfUrl ? (
                          <span className="inline-flex items-center gap-3">
                            <a
                              href={rec.pdfUrl}
                              target="_blank"
                              rel="noopener"
                              className="text-muted hover:text-primary font-medium"
                            >
                              Open
                            </a>
                            <a
                              href={rec.pdfUrl}
                              download={buildFileName(fileNamePattern, rec.data, idx + 1)}
                              className="text-primary font-medium underline underline-offset-2"
                            >
                              Download
                            </a>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRenderOne(rec.id)}
                            disabled={rec.status === "generating" || isProcessingBatch}
                            className="text-muted hover:text-primary font-medium cursor-pointer disabled:opacity-50"
                          >
                            {rec.status === "failed" ? "Retry" : "Render"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {leaveDialog}
    </div>
  );
}
