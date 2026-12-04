"use client";

import { useState, useEffect, useRef } from "react";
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
  userId: string;
}

type Tab = "templates" | "api-keys" | "logs";

export default function ConsoleClient({
  initialTemplates,
  initialApiKeys,
  initialLogs,
  userId,
}: ConsoleClientProps) {
  const [activeTab, setActiveTab] = useState<Tab>("templates");
  const [isCreateTemplateOpen, setIsCreateTemplateOpen] = useState(false);
  const [isCreateKeyOpen, setIsCreateKeyOpen] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<{ rawKey: string; keyName: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  // ctrl+f / cmd+f jumps to template search instead of the browser find bar
  const showSearch = activeTab === "templates" && initialTemplates.length > 0;
  useEffect(() => {
    if (!showSearch || isCreateTemplateOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSearch, isCreateTemplateOpen]);

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "templates", label: "Templates", count: initialTemplates.length },
    { id: "api-keys", label: "API Keys", count: initialApiKeys.length },
    { id: "logs", label: "Logs", count: initialLogs.length },
  ];

  return (
    <div className="space-y-4">
      {/* tabs, with search and the main action on the same line (stacked on phones) */}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center border-b border-theme">
        <div className="flex items-center gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`-mb-px h-9 px-3 flex items-center gap-1.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "border-terracotta text-primary"
                  : "border-transparent text-muted hover:text-primary"
              }`}
            >
              {tab.label}
              <span className="text-[10px] font-mono text-muted tabular-nums">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="sm:ml-auto sm:mb-1.5 flex items-center gap-2">
          {showSearch && (
            <div className="relative flex-1 sm:flex-none">
              <input
                ref={searchRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  // escape clears the search and leaves the field
                  if (e.key === "Escape") {
                    setSearchQuery("");
                    e.currentTarget.blur();
                  }
                }}
                placeholder="Search templates"
                className="h-8 w-full sm:w-56 pl-3 pr-12 text-xs bg-surface border border-theme rounded-md text-primary placeholder:text-muted focus:outline-none focus:border-muted transition-colors"
              />
              <kbd className="hidden sm:block absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-muted pointer-events-none">
                Ctrl F
              </kbd>
            </div>
          )}

          {activeTab !== "logs" && (
            <button
              type="button"
              onClick={() =>
                activeTab === "templates" ? setIsCreateTemplateOpen(true) : setIsCreateKeyOpen(true)
              }
              className="h-8 px-3 bg-nav-btn font-medium text-xs rounded-md transition-colors cursor-pointer shrink-0"
            >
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
          <p className="text-xs text-muted">
            Keys authenticate calls to <span className="font-mono text-primary">POST /api/generate-pdf</span>.
          </p>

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

      {activeTab === "logs" && <GenerationLogList logs={initialLogs} />}
    </div>
  );
}
