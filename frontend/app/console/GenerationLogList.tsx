"use client";

import { useState, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Check, Copy, RefreshCw, ChevronLeft, ChevronRight, ScrollText, SearchX } from "lucide-react";
import EmptyState from "../components/EmptyState";
import { useUrlParam } from "../utils/urlState";
import { PAGE_SIZE_OPTIONS, getSavedPageSize, savePageSize } from "../utils/userPreferences";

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
  // the latest logs loaded by the console
  logs: GenerationLogRow[];
  // every log the user has, which can be more than were loaded
  totalCount: number;
}

type StatusFilter = "all" | "success" | "failed";
type SourceFilter = "all" | GenerationLogRow["source"];

const SOURCE_LABELS: Record<SourceFilter, string> = {
  all: "All sources",
  api: "API",
  excel_batch: "Batch",
  preview: "Editor",
};

const filterButton = (active: boolean) =>
  `h-7 px-2.5 rounded text-xs font-medium transition-colors cursor-pointer ${
    active ? "bg-surface text-primary" : "text-muted hover:text-primary"
  }`;

const pageButton =
  "h-7 w-7 inline-flex items-center justify-center rounded-md border border-theme bg-surface text-primary hover:bg-surface-subtle disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer";

export default function GenerationLogList({ logs, totalCount }: GenerationLogListProps) {
  const router = useRouter();
  // filters and page live in the url, so a refresh or a link keeps the same view
  const [statusParam, setStatusParam] = useUrlParam("status");
  const [sourceParam, setSourceParam] = useUrlParam("source");
  const [pageParam, setPageParam] = useUrlParam("page");
  const statusFilter: StatusFilter = statusParam === "success" || statusParam === "failed" ? statusParam : "all";
  const sourceFilter: SourceFilter =
    sourceParam && sourceParam in SOURCE_LABELS ? (sourceParam as SourceFilter) : "all";
  const page = Math.max(1, Number(pageParam) || 1);

  const changePage = (value: number) => setPageParam(value > 1 ? String(value) : null);

  const changeStatus = (value: StatusFilter) => {
    setStatusParam(value === "all" ? null : value);
    changePage(1);
  };

  const changeSource = (value: SourceFilter) => {
    setSourceParam(value === "all" ? null : value);
    changePage(1);
  };

  // this list only mounts after the logs tab is opened, so reading the browser setting here is safe
  const [pageSize, setPageSize] = useState(getSavedPageSize);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isRefreshing, startRefresh] = useTransition();

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  // reload the console data, the spinner runs until the new logs are on screen
  const handleRefresh = () => startRefresh(() => router.refresh());

  const handlePageSize = (size: number) => {
    setPageSize(size);
    savePageSize(size);
    changePage(1);
  };

  // stats over the loaded logs
  const stats = useMemo(() => {
    const successCount = logs.filter((l) => l.status === "success").length;
    const durations = logs.map((l) => l.duration_ms).filter((d): d is number => typeof d === "number" && d > 0);
    const average = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0;
    return {
      successRate: logs.length ? `${((successCount / logs.length) * 100).toFixed(1)}%` : "-",
      averageRender: average ? `${average} ms` : "-",
    };
  }, [logs]);

  const filteredLogs = useMemo(
    () =>
      logs.filter(
        (log) =>
          (statusFilter === "all" || log.status === statusFilter) &&
          (sourceFilter === "all" || log.source === sourceFilter)
      ),
    [logs, statusFilter, sourceFilter]
  );

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const firstIndex = (currentPage - 1) * pageSize;
  const visibleLogs = filteredLogs.slice(firstIndex, firstIndex + pageSize);

  if (logs.length === 0) {
    return (
      <EmptyState
        icon={ScrollText}
        title="No PDFs generated yet"
      />
    );
  }

  const isPartial = totalCount > logs.length;

  return (
    <div className="space-y-3">
      {/* stats */}
      <div className="grid grid-cols-3 divide-x divide-theme border border-theme bg-surface rounded-lg">
        {[
          { label: "Generations", value: totalCount.toLocaleString() },
          { label: isPartial ? `Success rate, last ${logs.length}` : "Success rate", value: stats.successRate },
          { label: isPartial ? `Average render, last ${logs.length}` : "Average render", value: stats.averageRender },
        ].map((item) => (
          <div key={item.label} className="px-4 py-2.5 min-w-0">
            <div className="text-[11px] text-muted truncate">{item.label}</div>
            <div className="text-base font-semibold text-primary tabular-nums">{item.value}</div>
          </div>
        ))}
      </div>

      {/* filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 border border-theme rounded-md p-0.5 bg-surface-subtle">
            {(["all", "success", "failed"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => changeStatus(s)}
                className={`${filterButton(statusFilter === s)} capitalize`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-0.5 border border-theme rounded-md p-0.5 bg-surface-subtle">
            {(Object.keys(SOURCE_LABELS) as SourceFilter[]).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => changeSource(src)}
                className={filterButton(sourceFilter === src)}
              >
                {SOURCE_LABELS[src]}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="h-8 px-2.5 rounded-md border border-theme bg-surface hover:bg-surface-subtle text-xs font-medium text-primary flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-muted ${isRefreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* table */}
      <div className="border border-theme bg-surface rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-theme text-muted">
              <tr>
                <th className="py-2 px-4 font-medium">Template</th>
                <th className="py-2 px-4 font-medium">Source</th>
                <th className="py-2 px-4 font-medium">Status</th>
                <th className="py-2 px-4 font-medium text-right">Duration</th>
                <th className="py-2 px-4 font-medium">Time</th>
                <th className="py-2 px-4 font-medium">Log id</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-theme">
              {visibleLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted">
                    <SearchX className="w-4 h-4 mx-auto mb-2" />
                    No logs match these filters.
                    <button
                      type="button"
                      onClick={() => {
                        changeStatus("all");
                        changeSource("all");
                      }}
                      className="block mx-auto mt-2 text-primary underline underline-offset-2 cursor-pointer"
                    >
                      Clear filters
                    </button>
                  </td>
                </tr>
              )}
              {visibleLogs.map((log, idx) => (
                // rows fade up slightly, one after another, when the page or filter changes
                <motion.tr
                  key={log.id}
                  initial={{ opacity: 0, y: 2 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.12, delay: Math.min(idx, 10) * 0.01 }}
                  className="hover:bg-surface-subtle/60 transition-colors"
                >
                  <td className="py-2 px-4 text-primary">
                    {log.template_name || <span className="text-muted">Inline template</span>}
                  </td>
                  <td className="py-2 px-4 text-muted">{SOURCE_LABELS[log.source]}</td>
                  <td className="py-2 px-4">
                    <span className={log.status === "success" ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}>
                      {log.status === "success" ? "Success" : "Failed"}
                    </span>
                  </td>
                  <td className="py-2 px-4 text-muted text-right tabular-nums">
                    {typeof log.duration_ms === "number" ? `${log.duration_ms} ms` : "-"}
                  </td>
                  <td className="py-2 px-4 text-muted whitespace-nowrap tabular-nums">
                    {new Date(log.created_at).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="py-2 px-4">
                    <button
                      type="button"
                      onClick={() => handleCopyId(log.id)}
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-muted hover:text-primary cursor-pointer"
                      title="Copy the full log id"
                    >
                      {log.id.slice(0, 8)}
                      {copiedId === log.id ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3 opacity-50" />}
                    </button>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* paging */}
        <div className="px-4 py-2 border-t border-theme flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span className="tabular-nums">
            {filteredLogs.length === 0
              ? "0 logs"
              : `${firstIndex + 1}-${Math.min(firstIndex + pageSize, filteredLogs.length)} of ${filteredLogs.length}`}
            {isPartial && ` (latest ${logs.length} of ${totalCount.toLocaleString()} loaded)`}
          </span>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5">
              Rows
              <select
                value={pageSize}
                onChange={(e) => handlePageSize(Number(e.target.value))}
                className="h-7 px-1.5 bg-surface border border-theme rounded-md text-primary cursor-pointer focus:outline-none focus:border-muted"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => changePage(currentPage - 1)}
                disabled={currentPage <= 1}
                className={pageButton}
                title="Previous page"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 tabular-nums">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => changePage(currentPage + 1)}
                disabled={currentPage >= totalPages}
                className={pageButton}
                title="Next page"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
