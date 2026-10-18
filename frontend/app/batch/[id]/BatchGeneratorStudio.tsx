"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TemplateModel } from "../../utils/templateTypes";
import { extractTemplateVariables } from "../../utils/templateCompiler";
import CodeSnippetBlock from "../../components/CodeSnippetBlock";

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
}

// simple csv parser handling commas and line breaks
function parseCsv(text: string): Record<string, string>[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().replace(/^["']|["']$/g, ""));
  const rows: Record<string, string>[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map((v) => v.trim().replace(/^["']|["']$/g, ""));
    const row: Record<string, string> = {};
    headers.forEach((header, idx) => {
      row[header] = values[idx] || "";
    });
    rows.push(row);
  }

  return rows;
}

export default function BatchGeneratorStudio({ template }: BatchGeneratorStudioProps) {
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/console");
    }
  };

  const variables = useMemo(() => {
    return extractTemplateVariables(template.sections);
  }, [template.sections]);

  // initial sample data generator based on detected variables
  const initialSampleRows: BatchRecord[] = useMemo(() => {
    const baseSample = template.sampleData || {};
    return [
      {
        id: "rec_1",
        data: {
          ...baseSample,
          invoice_no: "INV-2026-901",
          customer_name: "Vertex Analytics Inc",
          customer_email: "accounts@vertex.io",
          grand_total: "$1,200.00",
        },
        status: "pending",
      },
      {
        id: "rec_2",
        data: {
          ...baseSample,
          invoice_no: "INV-2026-902",
          customer_name: "Nexus Cloud Systems",
          customer_email: "billing@nexuscloud.dev",
          grand_total: "$3,450.00",
        },
        status: "pending",
      },
      {
        id: "rec_3",
        data: {
          ...baseSample,
          invoice_no: "INV-2026-903",
          customer_name: "Horizon Distributed Corp",
          customer_email: "finance@horizon-dc.com",
          grand_total: "$850.00",
        },
        status: "pending",
      },
    ];
  }, [template.sampleData]);

  const [records, setRecords] = useState<BatchRecord[]>(initialSampleRows);
  const [activeInputMode, setActiveInputMode] = useState<"table" | "csv_raw" | "json_raw">("table");
  const [rawText, setRawText] = useState<string>("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [activeApiView, setActiveApiView] = useState(false);

  // handle raw csv or json import
  const handleApplyRawData = () => {
    setParseError(null);
    try {
      if (activeInputMode === "csv_raw") {
        const parsed = parseCsv(rawText);
        if (parsed.length === 0) {
          throw new Error("No valid rows found. Include a header line followed by data rows.");
        }
        setRecords(
          parsed.map((row, idx) => ({
            id: `csv_rec_${idx + 1}`,
            data: row,
            status: "pending",
          }))
        );
      } else if (activeInputMode === "json_raw") {
        const parsed = JSON.parse(rawText);
        if (!Array.isArray(parsed) || parsed.length === 0) {
          throw new Error("JSON must be a non-empty array of objects.");
        }
        setRecords(
          parsed.map((item, idx) => ({
            id: `json_rec_${idx + 1}`,
            data: item,
            status: "pending",
          }))
        );
      }
      setActiveInputMode("table");
    } catch (err: any) {
      setParseError(err.message);
    }
  };

  // handle file upload (.csv or .json)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) return;

      if (file.name.endsWith(".json")) {
        try {
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            setRecords(
              parsed.map((item, idx) => ({
                id: `file_rec_${idx + 1}`,
                data: item,
                status: "pending",
              }))
            );
            setActiveInputMode("table");
            return;
          }
        } catch {
          // fallback to csv
        }
      }

      const parsedCsv = parseCsv(content);
      if (parsedCsv.length > 0) {
        setRecords(
          parsedCsv.map((row, idx) => ({
            id: `file_rec_${idx + 1}`,
            data: row,
            status: "pending",
          }))
        );
        setActiveInputMode("table");
      }
    };
    reader.readAsText(file);
  };

  // generate single pdf
  const generateSinglePdf = async (record: BatchRecord): Promise<{ blob: Blob; url: string }> => {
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
    return { blob, url };
  };

  // run batch generation sequentially
  const handleStartBatch = async () => {
    if (records.length === 0) return;
    setIsProcessingBatch(true);
    setBatchProgress({ current: 0, total: records.length });

    const updated = [...records];

    for (let i = 0; i < updated.length; i++) {
      setBatchProgress({ current: i + 1, total: updated.length });
      updated[i] = { ...updated[i], status: "generating", error: undefined };
      setRecords([...updated]);

      try {
        const { url } = await generateSinglePdf(updated[i]);
        updated[i] = { ...updated[i], status: "ready", pdfUrl: url };
      } catch (err: any) {
        updated[i] = { ...updated[i], status: "failed", error: err.message };
      }

      setRecords([...updated]);
    }

    setIsProcessingBatch(false);
  };

  // trigger download for ready records
  const handleDownloadAll = () => {
    records.forEach((rec, idx) => {
      if (rec.pdfUrl) {
        setTimeout(() => {
          const a = document.createElement("a");
          a.href = rec.pdfUrl!;
          const docId = rec.data.invoice_no || rec.data.id || `doc_${idx + 1}`;
          a.download = `${template.name.toLowerCase().replace(/\s+/g, "-")}-${docId}.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }, idx * 250);
      }
    });
  };

  const readyCount = records.filter((r) => r.status === "ready").length;

  return (
    <div className="min-h-screen bg-canvas text-primary flex flex-col font-sans">
      {/* top navbar */}
      <header className="h-14 border-b border-theme bg-surface px-6 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="px-2.5 py-1.5 border border-theme bg-surface-subtle hover:bg-surface hover:border-terracotta/50 text-primary rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
            title="Go back"
          >
            <svg
              className="w-3.5 h-3.5 text-muted transition-colors"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2.5"
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
            <span>Back</span>
          </button>
          <div className="h-4 w-[1px] bg-theme" />
          <h1 className="font-bold text-sm tracking-tight text-primary flex items-center gap-2">
            <span>{template.name}</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-subtle border border-theme text-muted">
              Batch Runner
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
          <Link
            href={`/editor/${template.id}`}
            className="px-3 py-1.5 border border-theme hover:border-terracotta/40 bg-surface-subtle font-medium text-xs rounded-lg transition-colors"
          >
            Open Designer
          </Link>
        </div>
      </header>

      {/* main content container */}
      <main className="flex-1 w-full px-6 py-6 max-w-6xl mx-auto space-y-6">
        {/* developer rest api panel */}
        {activeApiView && (
          <div className="border border-theme bg-surface rounded-xl p-5 shadow-xs">
            <div className="flex items-center justify-between pb-3 border-b border-theme">
              <div>
                <h2 className="text-xs font-bold text-primary tracking-tight">
                  Developer REST API Endpoint
                </h2>
                <p className="text-[11px] text-muted mt-0.5">
                  Generate PDFs on the fly from backend microservices or background queues.
                </p>
              </div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-subtle border border-theme text-terracotta font-semibold">
                POST /api/generate-pdf
              </span>
            </div>

            <div className="mt-4">
              <CodeSnippetBlock
                language="bash"
                code={`curl -X POST https://docengine.dev/api/generate-pdf \\
  -H "Content-Type: application/json" \\
  -d '{
    "template": { "id": "${template.id}" },
    "data": ${JSON.stringify(records[0]?.data || template.sampleData || {}, null, 2)}
  }' --output document.pdf`}
              />
            </div>
          </div>
        )}

        {/* variables summary banner */}
        <div className="border border-theme bg-surface rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted">
              Detected Template Variables ({variables.length})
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

          <div className="flex items-center gap-2 shrink-0">
            <label className="px-3 py-1.5 border border-theme hover:border-terracotta/40 bg-surface-subtle text-xs font-medium rounded-lg cursor-pointer transition-colors">
              <span>Upload CSV / JSON</span>
              <input
                type="file"
                accept=".csv,.tsv,.json,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <button
              onClick={() => {
                setRecords(initialSampleRows);
                setActiveInputMode("table");
              }}
              className="px-3 py-1.5 border border-theme hover:border-terracotta/40 bg-surface-subtle text-xs font-medium rounded-lg cursor-pointer transition-colors"
            >
              Reset Sample Rows
            </button>
          </div>
        </div>

        {/* input tabs */}
        <div className="border border-theme bg-surface rounded-xl overflow-hidden shadow-xs">
          <div className="flex items-center justify-between border-b border-theme px-4 py-2 bg-surface-subtle">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setActiveInputMode("table")}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeInputMode === "table"
                    ? "bg-surface text-primary shadow-xs"
                    : "text-muted hover:text-primary"
                }`}
              >
                Table Data ({records.length} records)
              </button>
              <button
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
                Paste CSV
              </button>
              <button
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
                Paste JSON
              </button>
            </div>

            <div className="flex items-center gap-2">
              {readyCount > 0 && (
                <button
                  onClick={handleDownloadAll}
                  className="px-3 py-1 bg-surface border border-theme hover:border-terracotta/40 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Download All ({readyCount})
                </button>
              )}
              <button
                onClick={handleStartBatch}
                disabled={isProcessingBatch || records.length === 0}
                className="px-4 py-1 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              >
                {isProcessingBatch
                  ? `Rendering ${batchProgress?.current || 0} of ${batchProgress?.total || 0}...`
                  : `Generate ${records.length} PDFs`}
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
                  onClick={handleApplyRawData}
                  className="px-3 py-1 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  Parse & Load Table
                </button>
              </div>

              {parseError && (
                <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-500 text-xs rounded-lg font-mono">
                  {parseError}
                </div>
              )}

              <textarea
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                rows={12}
                className="w-full font-mono text-xs p-3 bg-canvas border border-theme rounded-lg text-primary focus:outline-none focus:border-terracotta transition-colors resize-y"
                placeholder={activeInputMode === "csv_raw" ? "invoice_no,customer_name,grand_total\nINV-01,Acme Corp,$120.00" : "[\n  {\n    \"invoice_no\": \"INV-01\"\n  }\n]"}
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
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-green-500/10 border border-green-500/30 text-green-600 font-semibold">
                            PDF Ready
                          </span>
                        )}
                        {rec.status === "failed" && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-red-500/10 border border-red-500/30 text-red-500" title={rec.error}>
                            Failed
                          </span>
                        )}
                      </td>

                      {variables.map((v) => (
                        <td key={v} className="py-2.5 px-4 font-mono text-[11px] text-primary truncate max-w-xs">
                          {rec.data[v] !== undefined ? String(rec.data[v]) : (
                            <span className="text-muted italic">undefined</span>
                          )}
                        </td>
                      ))}

                      <td className="py-2.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {rec.pdfUrl ? (
                            <a
                              href={rec.pdfUrl}
                              download={`${template.name.toLowerCase().replace(/\s+/g, "-")}-${rec.data.invoice_no || idx + 1}.pdf`}
                              className="px-2.5 py-1 bg-nav-btn font-semibold text-[11px] rounded-md transition-colors shadow-xs"
                            >
                              Download
                            </a>
                          ) : (
                            <button
                              onClick={async () => {
                                const updated = [...records];
                                updated[idx] = { ...updated[idx], status: "generating", error: undefined };
                                setRecords([...updated]);
                                try {
                                  const { url } = await generateSinglePdf(updated[idx]);
                                  updated[idx] = { ...updated[idx], status: "ready", pdfUrl: url };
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
