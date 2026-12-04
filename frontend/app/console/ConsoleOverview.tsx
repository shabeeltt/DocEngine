"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, FileText, Gauge, KeyRound, Plus, ScrollText } from "lucide-react";
import DailyGenerationsChart from "./DailyGenerationsChart";
import LocalDate from "../components/LocalDate";
import { TemplateRow } from "./TemplateList";
import { GenerationLogRow } from "./GenerationLogList";

interface ConsoleOverviewProps {
  templates: TemplateRow[];
  apiKeyCount: number;
  logs: GenerationLogRow[];
  totalLogCount: number;
  onOpenCreate: () => void;
  onOpenCreateKey: () => void;
  onShowTab: (tab: "templates" | "api-keys" | "logs") => void;
}

const SOURCE_LABELS: Record<GenerationLogRow["source"], string> = {
  api: "API",
  excel_batch: "Batch",
  preview: "Editor",
};

const SHORT_TIME: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };

// a bordered block with a title row, used for the two lists
function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border border-theme bg-surface rounded-lg overflow-hidden">
      <div className="h-10 px-4 flex items-center justify-between border-b border-theme">
        <h2 className="text-xs font-semibold text-primary">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function ViewAll({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-primary cursor-pointer"
    >
      View all
      <ArrowRight className="w-3 h-3" />
    </button>
  );
}

// a card that opens something on click or enter, but is a plain block, not a button,
// so its text can still be selected and copied (browsers never select text inside buttons)
function clickableCard(action: () => void) {
  return {
    role: "link",
    tabIndex: 0,
    onClick: action,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter") action();
    },
  };
}

// first page of the console: numbers at a glance and what changed last
export default function ConsoleOverview({
  templates,
  apiKeyCount,
  logs,
  totalLogCount,
  onOpenCreate,
  onOpenCreateKey,
  onShowTab,
}: ConsoleOverviewProps) {
  // time the page was opened, "last 7 days" counts back from here
  const [openedAt] = useState(() => Date.now());

  const stats = useMemo(() => {
    const weekAgo = openedAt - 7 * 24 * 60 * 60 * 1000;
    const lastWeek = logs.filter((l) => new Date(l.created_at).getTime() >= weekAgo).length;
    const failed = logs.filter((l) => l.status === "failed").length;
    const successRate = logs.length ? `${(((logs.length - failed) / logs.length) * 100).toFixed(1)}%` : "-";
    return { lastWeek, failed, successRate };
  }, [logs, openedAt]);

  const recentTemplates = [...templates].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5);
  const recentLogs = logs.slice(0, 6);

  const numbers = [
    { label: "Templates", value: templates.length.toLocaleString("en-US"), icon: FileText, tab: "templates" as const },
    { label: "API keys", value: apiKeyCount.toLocaleString("en-US"), icon: KeyRound, tab: "api-keys" as const },
    {
      label: "PDFs generated",
      value: totalLogCount.toLocaleString("en-US"),
      note: `${stats.lastWeek} in the last 7 days`,
      icon: ScrollText,
      tab: "logs" as const,
    },
    {
      label: "Success rate",
      value: stats.successRate,
      note: stats.failed ? `${stats.failed} failed` : logs.length ? "No failures" : undefined,
      icon: Gauge,
      tab: "logs" as const,
    },
  ];

  return (
    <div className="space-y-4">
      {/* numbers, each card opens its page */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {numbers.map((item) => (
          <div
            key={item.label}
            {...clickableCard(() => onShowTab(item.tab))}
            className="group p-4 outline-none focus-visible:border-muted min-w-0 text-left border border-theme bg-surface rounded-lg cursor-pointer hover:border-muted/60 hover:bg-surface-subtle/50 transition-colors"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
              <span className="flex items-center gap-1.5 truncate">
                <item.icon className="w-3.5 h-3.5 shrink-0" />
                {item.label}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,transform] duration-150" />
            </div>
            <div className="mt-2 text-2xl font-semibold text-primary">{item.value}</div>
            <div className="text-[11px] text-muted truncate h-4">{item.note}</div>
          </div>
        ))}
      </div>

      <DailyGenerationsChart logs={logs} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Panel title="Recent templates" action={templates.length > 0 && <ViewAll onClick={() => onShowTab("templates")} />}>
          {recentTemplates.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <FileText className="w-4 h-4 mx-auto text-muted" />
              <p className="mt-2 text-xs text-muted">No templates yet.</p>
              <button
                type="button"
                onClick={onOpenCreate}
                className="mt-3 h-7 px-3 inline-flex items-center gap-1.5 bg-nav-btn text-xs font-medium rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New template
              </button>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <tbody>
                {recentTemplates.map((t) => (
                  <tr key={t.id} className="hover:bg-surface-subtle transition-colors">
                    <td className="py-2 px-4 max-w-0 w-full">
                      <Link href={`/editor/${t.id}`} className="block truncate text-primary font-medium hover:underline underline-offset-2">
                        {t.name}
                      </Link>
                    </td>
                    <td className="py-2 px-4 text-muted whitespace-nowrap">
                      {t.page_size} · {t.orientation === "landscape" ? "Landscape" : "Portrait"}
                    </td>
                    <td className="py-2 px-4 text-muted whitespace-nowrap tabular-nums text-right">
                      <LocalDate value={t.updated_at} options={{ month: "short", day: "numeric" }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        <Panel title="Recent generations" action={logs.length > 0 && <ViewAll onClick={() => onShowTab("logs")} />}>
          {recentLogs.length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-muted">
              PDFs made from the editor, a batch or the API show up here.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <tbody>
                {recentLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-4 max-w-0 w-full">
                      <span className="block truncate text-primary">{log.template_name || "Inline template"}</span>
                    </td>
                    <td className="py-2 px-4 text-muted whitespace-nowrap hidden sm:table-cell">{SOURCE_LABELS[log.source]}</td>
                    <td className="py-2 px-4 whitespace-nowrap">
                      <span className={log.status === "success" ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}>
                        {log.status === "success" ? "Success" : "Failed"}
                      </span>
                    </td>
                    <td className="py-2 px-4 text-muted whitespace-nowrap tabular-nums text-right">
                      <LocalDate value={log.created_at} options={SHORT_TIME} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>

      {/* shortcuts to the two other ways of working */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div
          {...clickableCard(onOpenCreateKey)}
          className="outline-none focus-visible:border-muted p-4 border border-theme bg-surface rounded-lg text-left hover:bg-surface-subtle/60 transition-colors cursor-pointer flex items-start gap-3"
        >
          <KeyRound className="w-4 h-4 mt-0.5 text-muted shrink-0" />
          <span>
            <span className="block text-xs font-semibold text-primary">Create an API key</span>
            <span className="block mt-0.5 text-[11px] text-muted">Generate PDFs from your own code or automations.</span>
          </span>
        </div>
        <Link
          href="/docs"
          className="p-4 border border-theme bg-surface rounded-lg hover:bg-surface-subtle/60 transition-colors flex items-start gap-3"
        >
          <BookOpen className="w-4 h-4 mt-0.5 text-muted shrink-0" />
          <span>
            <span className="block text-xs font-semibold text-primary">Read the docs</span>
            <span className="block mt-0.5 text-[11px] text-muted">Variables, sections, spreadsheet columns and the API.</span>
          </span>
        </Link>
      </div>
    </div>
  );
}
