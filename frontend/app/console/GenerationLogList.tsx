"use client";

import { useState, useMemo, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, RefreshCw, ChevronLeft, ChevronRight, ScrollText, SearchX, X } from "lucide-react";
import EmptyState from "../components/EmptyState";
import LocalDate from "../components/LocalDate";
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
  // why it failed, empty for successful renders and older logs
  error_message?: string | null;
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

// date ranges for the time filter, in hours
const RANGES: Record<string, { label: string; hours: number }> = {
  "24h": { label: "Last 24 hours", hours: 24 },
  "7d": { label: "Last 7 days", hours: 24 * 7 },
  "30d": { label: "Last 30 days", hours: 24 * 30 },
};

const selectClass =
  "h-8 px-2 bg-surface border border-theme rounded-md text-xs text-primary cursor-pointer focus:outline-none focus:border-muted";

const SHORT_TIME: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };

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
  const [templateParam, setTemplateParam] = useUrlParam("template");
  const [rangeParam, setRangeParam] = useUrlParam("range");
  const range = rangeParam && RANGES[rangeParam] ? RANGES[rangeParam] : null;
  // time the list was opened, the date filter counts back from here
  const [openedAt] = useState(() => Date.now());
  const [selectedLog, setSelectedLog] = useState<GenerationLogRow | null>(null);

  const changePage = (value: number) => setPageParam(value > 1 ? String(value) : null);

  const changeStatus = (value: StatusFilter) => {
    setStatusParam(value === "all" ? null : value);
    changePage(1);
  };

  const changeSource = (value: SourceFilter) => {
    setSourceParam(value === "all" ? null : value);
    changePage(1);
  };

  const changeTemplate = (value: string) => {
    setTemplateParam(value || null);
    changePage(1);
  };

  const changeRange = (value: string) => {
    setRangeParam(value || null);
    changePage(1);
  };

  const clearFilters = () => {
    changeStatus("all");
    changeSource("all");
    changeTemplate("");
    changeRange("");
  };

  // templates that appear in the logs, for the template filter
  const templateOptions = useMemo(() => {
    const names = new Map<string, string>();
    logs.forEach((log) => {
      if (log.template_id) names.set(log.template_id, log.template_name || "Deleted template");
    });
    return Array.from(names, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [logs]);

  // close the detail panel with escape
  useEffect(() => {
    if (!selectedLog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedLog(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedLog]);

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

  const filteredLogs = useMemo(() => {
    const since = range ? openedAt - range.hours * 60 * 60 * 1000 : 0;
    return logs.filter(
      (log) =>
        (statusFilter === "all" || log.status === statusFilter) &&
        (sourceFilter === "all" || log.source === sourceFilter) &&
        (!templateParam || log.template_id === templateParam) &&
        new Date(log.created_at).getTime() >= since
    );
  }, [logs, statusFilter, sourceFilter, templateParam, range, openedAt]);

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
          { label: "Generations", value: totalCount.toLocaleString("en-US") },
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
          <select value={templateParam || ""} onChange={(e) => changeTemplate(e.target.value)} className={selectClass}>
            <option value="">All templates</option>
            {templateOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <select value={rangeParam && RANGES[rangeParam] ? rangeParam : ""} onChange={(e) => changeRange(e.target.value)} className={selectClass}>
            <option value="">Any time</option>
            {Object.entries(RANGES).map(([key, r]) => (
              <option key={key} value={key}>
                {r.label}
              </option>
            ))}
          </select>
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
                      onClick={clearFilters}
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
                  onClick={() => setSelectedLog(log)}
                  className="hover:bg-surface-subtle/60 transition-colors cursor-pointer"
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
                    <LocalDate value={log.created_at} options={SHORT_TIME} />
                  </td>
                  <td className="py-2 px-4">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyId(log.id);
                      }}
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
            {isPartial && ` (latest ${logs.length} of ${totalCount.toLocaleString("en-US")} loaded)`}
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

      {/* detail panel for one log, opened by clicking a row */}
      <AnimatePresence>
        {selectedLog && (
          <motion.div
            className="fixed inset-0 z-50 bg-black/30"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => setSelectedLog(null)}
          >
            <motion.aside
              initial={{ x: 24, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 24, opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.2, 0, 0, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-0 h-full w-full sm:w-96 bg-surface border-l border-theme shadow-xl p-5 overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-primary">Generation</h3>
                <button
                  type="button"
                  onClick={() => setSelectedLog(null)}
                  className="p-1 rounded text-muted hover:text-primary hover:bg-surface-subtle cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <dl className="mt-4 divide-y divide-theme text-xs">
                {([
                  ["Status", selectedLog.status === "success" ? "Success" : "Failed"],
                  ["Template", selectedLog.template_name || "Inline template"],
                  ["Source", SOURCE_LABELS[selectedLog.source]],
                  ["Duration", typeof selectedLog.duration_ms === "number" ? `${selectedLog.duration_ms} ms` : "-"],
                  ["Time", <LocalDate key="time" value={selectedLog.created_at} />],
                  ["Log id", selectedLog.id],
                  ["Template id", selectedLog.template_id || "-"],
                ] as [string, React.ReactNode][]).map(([label, value]) => (
                  <div key={label} className="py-2 flex justify-between gap-4">
                    <dt className="text-muted shrink-0">{label}</dt>
                    <dd className="text-primary text-right break-all">{value}</dd>
                  </div>
                ))}
              </dl>

              {selectedLog.status === "failed" && (
                <div className="mt-4">
                  <div className="text-xs text-muted mb-1">Error</div>
                  <p className="text-xs text-red-600 dark:text-red-400 bg-surface-subtle border border-theme rounded-md p-2.5 font-mono break-words whitespace-pre-wrap">
                    {selectedLog.error_message || "No error message was saved for this log."}
                  </p>
                </div>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}