"use client";

import { useState, useMemo, useEffect } from "react";
import { Check, Copy, RefreshCw, Terminal, FileSpreadsheet, Eye, AlertCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";

export interface GenerationLogRow {
  id: string;
  user_id: string;
  template_id: string | null;
  template_name?: string | null;
  source: "api" | "excel_batch" | "preview";
  status: "success" | "failed";
  duration_ms: number | null;
  created_at: string;
}

interface GenerationLogListProps {
  logs: GenerationLogRow[];
}

const PAGE_SIZE = 10;

export default function GenerationLogList({ logs }: GenerationLogListProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "failed">("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "api" | "excel_batch" | "preview">("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // reset to page 1 whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, sourceFilter]);

  // handle copy id
  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (_) {}
  };

  // refresh logs
  const handleRefresh = () => {
    setIsRefreshing(true);
    router.refresh();
    setTimeout(() => setIsRefreshing(false), 500);
  };

  // computed metrics
  const metrics = useMemo(() => {
    const total = logs.length;
    if (total === 0) return { total: 0, successRate: "100%", avgLatency: "0ms" };

    const successCount = logs.filter((l) => l.status === "success").length;
    const rate = ((successCount / total) * 100).toFixed(1);

    const validDurations = logs
      .map((l) => l.duration_ms)
      .filter((d): d is number => typeof d === "number" && d > 0);
    const avg = validDurations.length > 0
      ? Math.round(validDurations.reduce((acc, v) => acc + v, 0) / validDurations.length)
      : 0;

    return {
      total,
      successRate: `${rate}%`,
      avgLatency: `${avg}ms`,
    };
  }, [logs]);

  // filtered logs
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (statusFilter !== "all" && log.status !== statusFilter) return false;
      if (sourceFilter !== "all" && log.source !== sourceFilter) return false;
      return true;
    });
  }, [logs, statusFilter, sourceFilter]);

  // pagination calculations
  const totalPages = Math.ceil(filteredLogs.length / PAGE_SIZE) || 1;
  const paginatedLogs = useMemo(() => {
    const startIndex = (currentPage - 1) * PAGE_SIZE;
    return filteredLogs.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredLogs, currentPage]);

  if (logs.length === 0) {
    return (
      <div className="border border-dashed border-theme rounded-xl p-12 text-center bg-surface flex flex-col items-center justify-center">
        <h3 className="text-sm font-bold text-primary tracking-tight">
          No generation logs yet
        </h3>
        <p className="text-xs text-muted mt-1 max-w-sm leading-normal">
          Generate PDFs via the Spreadsheet Batch Studio, Designer preview, or call the developer REST API endpoint to see real-time execution logs.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* metrics overview cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 border border-theme bg-surface rounded-xl shadow-xs">
          <div className="text-[11px] font-medium text-muted">Total Generations</div>
          <div className="text-xl font-bold tracking-tight text-primary mt-1">
            {metrics.total}
          </div>
        </div>

        <div className="p-3.5 border border-theme bg-surface rounded-xl shadow-xs">
          <div className="text-[11px] font-medium text-muted">Success Rate</div>
          <div className="text-xl font-bold tracking-tight text-primary mt-1">
            {metrics.successRate}
          </div>
        </div>

        <div className="p-3.5 border border-theme bg-surface rounded-xl shadow-xs">
          <div className="text-[11px] font-medium text-muted">Avg Render Duration</div>
          <div className="text-xl font-bold tracking-tight text-primary mt-1">
            {metrics.avgLatency}
          </div>
        </div>
      </div>

      {/* filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* status filter */}
          <div className="flex items-center gap-1 border border-theme rounded-lg p-0.5 bg-surface-subtle text-xs">
            {(["all", "success", "failed"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer capitalize ${
                  statusFilter === s
                    ? "bg-surface text-primary shadow-xs"
                    : "text-muted hover:text-primary"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* source filter */}
          <div className="flex items-center gap-1 border border-theme rounded-lg p-0.5 bg-surface-subtle text-xs">
            {(["all", "api", "excel_batch", "preview"] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setSourceFilter(src)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                  sourceFilter === src
                    ? "bg-surface text-primary shadow-xs"
                    : "text-muted hover:text-primary"
                }`}
              >
                {src === "all" ? "All Sources" : src === "excel_batch" ? "Batch" : src.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="h-8 px-2.5 rounded-lg border border-theme bg-surface hover:bg-surface-subtle text-xs font-semibold text-primary transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-muted ${isRefreshing ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* logs table */}
      <div className="border border-theme bg-surface rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-surface-subtle border-b border-theme text-[11px] font-semibold text-muted">
              <tr>
                <th className="py-2.5 px-3 text-center w-12 font-mono">S.No</th>
                <th className="py-2.5 px-4">Log ID</th>
                <th className="py-2.5 px-4">Template</th>
                <th className="py-2.5 px-4">Source</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Duration</th>
                <th className="py-2.5 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-theme">
              {paginatedLogs.map((log, idx) => {
                const serialNumber = (currentPage - 1) * PAGE_SIZE + idx + 1;
                const date = new Date(log.created_at);
                const formattedDate = date.toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                });

                return (
                  <tr key={log.id} className="hover:bg-surface-subtle/50 transition-colors">
                    {/* serial number */}
                    <td className="py-2.5 px-3 text-center font-mono text-[11px] text-muted">
                      {serialNumber}
                    </td>

                    {/* log id */}
                    <td className="py-2.5 px-4 font-mono text-[11px] text-muted">
                      <button
                        type="button"
                        onClick={() => handleCopyId(log.id)}
                        className="inline-flex items-center gap-1 hover:text-primary cursor-pointer transition-colors"
                        title="Click to copy full log ID"
                      >
                        <span>{log.id.slice(0, 8)}...</span>
                        {copiedId === log.id ? (
                          <Check className="w-3 h-3 text-terracotta shrink-0" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-40 shrink-0" />
                        )}
                      </button>
                    </td>

                    {/* template name */}
                    <td className="py-2.5 px-4 font-medium text-primary">
                      {log.template_name || (log.template_id ? `Template (${log.template_id.slice(0, 6)})` : "Ad-hoc Template")}
                    </td>

                    {/* source badge */}
                    <td className="py-2.5 px-4">
                      {log.source === "api" && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-surface-subtle border border-theme text-terracotta">
                          <Terminal className="w-3 h-3" />
                          <span>REST API</span>
                        </span>
                      )}
                      {log.source === "excel_batch" && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-surface-subtle border border-theme text-primary">
                          <FileSpreadsheet className="w-3 h-3 text-muted" />
                          <span>Batch Run</span>
                        </span>
                      )}
                      {log.source === "preview" && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-surface-subtle border border-theme text-muted">
                          <Eye className="w-3 h-3" />
                          <span>Preview</span>
                        </span>
                      )}
                    </td>

                    {/* status badge */}
                    <td className="py-2.5 px-4">
                      {log.status === "success" ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span>Success</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                          <AlertCircle className="w-3 h-3 text-red-500" />
                          <span>Failed</span>
                        </span>
                      )}
                    </td>

                    {/* duration */}
                    <td className="py-2.5 px-4 font-mono text-[11px] text-muted">
                      {typeof log.duration_ms === "number" ? `${log.duration_ms}ms` : "-"}
                    </td>

                    {/* timestamp */}
                    <td className="py-2.5 px-4 text-right text-[11px] text-muted font-mono">
                      {formattedDate}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* pagination footer */}
        <div className="px-4 py-3 border-t border-theme bg-surface-subtle flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted">
          <div>
            Showing <span className="font-semibold text-primary">{Math.min((currentPage - 1) * PAGE_SIZE + 1, filteredLogs.length)}</span> to{" "}
            <span className="font-semibold text-primary">{Math.min(currentPage * PAGE_SIZE, filteredLogs.length)}</span> of{" "}
            <span className="font-semibold text-primary">{filteredLogs.length}</span> logs
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] mr-1">
              Page <span className="font-semibold text-primary">{currentPage}</span> of{" "}
              <span className="font-semibold text-primary">{totalPages}</span>
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
              disabled={currentPage <= 1}
              className="p-1 rounded border border-theme bg-surface text-primary hover:bg-surface-subtle disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
              title="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(p + 1, totalPages))}
              disabled={currentPage >= totalPages}
              className="p-1 rounded border border-theme bg-surface text-primary hover:bg-surface-subtle disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-xs"
              title="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
