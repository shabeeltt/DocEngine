"use client";

import { useState, useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import { MotionConfig } from "motion/react";
import { setUrlParams, useUrlParam } from "../utils/urlState";
import { isModifier, isTyping } from "../utils/keyboard";
import ShortcutHelp from "../components/ShortcutHelp";
import CreateTemplateModal from "./CreateTemplateModal";
import TemplateList, { TemplateRow } from "./TemplateList";
import ApiKeyList from "./ApiKeyList";
import CreateApiKeyModal from "./CreateApiKeyModal";
import SecretKeyDisplayModal from "./SecretKeyDisplayModal";
import GenerationLogList, { GenerationLogRow } from "./GenerationLogList";
import { ApiKeyRow } from "../utils/apiKeyHelpers";

interface ConsoleClientProps {
  initialTemplates: TemplateRow[];
  initialApiKeys: ApiKeyRow[];
  initialLogs: GenerationLogRow[];
  totalLogCount: number;
  userId: string;
}

type Tab = "templates" | "api-keys" | "logs";

const CONSOLE_SHORTCUTS = [
  { keys: "N", action: "New template or API key" },
  { keys: "/", action: "Search templates" },
  { keys: "Ctrl F", action: "Search templates" },
  { keys: "Esc", action: "Clear search" },
  { keys: "?", action: "Show shortcuts" },
];

export default function ConsoleClient({
  initialTemplates,
  initialApiKeys,
  initialLogs,
  totalLogCount,
  userId,
}: ConsoleClientProps) {
  // tab and search live in the url, so a refresh or a link opens the same view
  const [tabParam, setTabParam] = useUrlParam("tab");
  const activeTab: Tab = tabParam === "api-keys" || tabParam === "logs" ? tabParam : "templates";
  const [queryParam, setQueryParam] = useUrlParam("q");
  const searchQuery = queryParam || "";

  // switching tabs drops the other tab's search and filters
  const changeTab = (tab: Tab) => {
    setUrlParams({ q: null, sort: null, status: null, source: null, page: null, template: null, range: null });
    setTabParam(tab === "templates" ? null : tab);
  };

  const changeSearch = (text: string) => setQueryParam(text);
  const [sortParam, setSortParam] = useUrlParam("sort");
  const sortBy = sortParam === "name" || sortParam === "created" ? sortParam : "edited";

  const [isCreateTemplateOpen, setIsCreateTemplateOpen] = useState(false);
  const [isCreateKeyOpen, setIsCreateKeyOpen] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<{ rawKey: string; keyName: string } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const showSearch = activeTab === "templates" && initialTemplates.length > 0;
  const isModalOpen = isCreateTemplateOpen || isCreateKeyOpen || Boolean(newlyCreatedKey);

  // shortcuts: ctrl+f or / focuses search, n opens the create dialog for the current tab
  useEffect(() => {
    if (isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const focusSearch = (isModifier(e) && e.key.toLowerCase() === "f") || (e.key === "/" && !isTyping(e));
      if (focusSearch && showSearch) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key.toLowerCase() === "n" && !isTyping(e) && !isModifier(e) && !e.altKey) {
        if (activeTab === "templates") setIsCreateTemplateOpen(true);
        if (activeTab === "api-keys") setIsCreateKeyOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSearch, isModalOpen, activeTab]);

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "templates", label: "Templates", count: initialTemplates.length },
    { id: "api-keys", label: "API Keys", count: initialApiKeys.length },
    { id: "logs", label: "Logs", count: totalLogCount },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
        {/* tabs, with search and the main action on the same line (stacked on phones) */}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center border-b border-theme">
          <div className="flex items-center gap-1">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => changeTab(tab.id)}
                className={`-mb-px h-9 px-3 flex items-center gap-1.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? "border-terracotta text-primary"
                    : "border-transparent text-muted hover:text-primary"
                }`}
              >
                {tab.label}
                <span className="font-normal text-muted tabular-nums">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="sm:ml-auto sm:mb-1.5 flex items-center gap-2">
            <ShortcutHelp shortcuts={CONSOLE_SHORTCUTS} />
            {showSearch && (
              <select
                value={sortBy}
                onChange={(e) => setSortParam(e.target.value === "edited" ? null : e.target.value)}
                className="h-8 px-2 bg-surface border border-theme rounded-md text-xs text-primary cursor-pointer focus:outline-none focus:border-muted"
                title="Sort templates"
              >
                <option value="edited">Last edited</option>
                <option value="created">Newest</option>
                <option value="name">Name</option>
              </select>
            )}
            {showSearch && (
              <div className="relative flex-1 sm:flex-none">
                <input
                  ref={searchRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => changeSearch(e.target.value)}
                  onKeyDown={(e) => {
                    // escape clears the search and leaves the field
                    if (e.key === "Escape") {
                      changeSearch("");
                      e.currentTarget.blur();
                    }
                  }}
                  placeholder="Search name or id"
                  className="h-8 w-full sm:w-56 pl-3 pr-12 text-xs bg-surface border border-theme rounded-md text-primary placeholder:text-muted focus:outline-none focus:border-muted transition-colors"
                />
                <kbd className="hidden sm:block absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted pointer-events-none">
                  Ctrl F
                </kbd>
              </div>
            )}

            {/* hidden on an empty list, the empty state has its own button */}
            {((activeTab === "templates" && initialTemplates.length > 0) ||
              (activeTab === "api-keys" && initialApiKeys.length > 0)) && (
              <button
                type="button"
                onClick={() =>
                  activeTab === "templates" ? setIsCreateTemplateOpen(true) : setIsCreateKeyOpen(true)
                }
                className="h-8 px-3 inline-flex items-center gap-1.5 bg-nav-btn font-medium text-xs rounded-md transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {activeTab === "templates" ? "New template" : "New API key"}
              </button>
            )}
          </div>
        </div>

        {activeTab === "templates" && (
          <>
            <TemplateList
              templates={initialTemplates}
              userId={userId}
              onOpenCreate={() => setIsCreateTemplateOpen(true)}
              searchQuery={searchQuery}
              onClearSearch={() => changeSearch("")}
              sortBy={sortBy}
            />
            <CreateTemplateModal
              isOpen={isCreateTemplateOpen}
              onClose={() => setIsCreateTemplateOpen(false)}
              userId={userId}
            />
          </>
        )}

        {activeTab === "api-keys" && (
          <>
            {initialApiKeys.length > 0 && (
              <p className="text-xs text-muted">
                Use a key as a Bearer token for <span className="font-mono text-primary">POST /api/generate-pdf</span>.
              </p>
            )}

            <ApiKeyList apiKeys={initialApiKeys} onOpenCreate={() => setIsCreateKeyOpen(true)} />

            <CreateApiKeyModal
              isOpen={isCreateKeyOpen}
              userId={userId}
              onClose={() => setIsCreateKeyOpen(false)}
              onCreated={(rawKey, keyName) => setNewlyCreatedKey({ rawKey, keyName })}
            />

            <SecretKeyDisplayModal
              isOpen={Boolean(newlyCreatedKey)}
              rawKey={newlyCreatedKey?.rawKey || null}
              keyName={newlyCreatedKey?.keyName || ""}
              onClose={() => setNewlyCreatedKey(null)}
            />
          </>
        )}

        {activeTab === "logs" && <GenerationLogList logs={initialLogs} totalCount={totalLogCount} />}
      </div>
    </MotionConfig>
  );
}
