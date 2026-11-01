"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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

export default function ConsoleClient({
  initialTemplates,
  initialApiKeys,
  initialLogs,
  userId,
}: ConsoleClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"templates" | "api-keys" | "logs">("templates");
  const [isCreateTemplateOpen, setIsCreateTemplateOpen] = useState(false);
  const [isCreateKeyOpen, setIsCreateKeyOpen] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<{ rawKey: string; keyName: string } | null>(null);

  const handleKeyCreated = (rawKey: string, keyName: string) => {
    router.refresh();
    setNewlyCreatedKey({ rawKey, keyName });
  };

  return (
    <div className="space-y-6">
      {/* console top tabs */}
      <div className="flex items-center gap-1 border-b border-theme pb-px">
        <button
          type="button"
          onClick={() => setActiveTab("templates")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === "templates"
              ? "border-terracotta text-primary bg-surface-subtle/50"
              : "border-transparent text-muted hover:text-primary hover:border-theme"
          }`}
        >
          Document Templates ({initialTemplates.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("api-keys")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === "api-keys"
              ? "border-terracotta text-primary bg-surface-subtle/50"
              : "border-transparent text-muted hover:text-primary hover:border-theme"
          }`}
        >
          API Keys ({initialApiKeys.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("logs")}
          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === "logs"
              ? "border-terracotta text-primary bg-surface-subtle/50"
              : "border-transparent text-muted hover:text-primary hover:border-theme"
          }`}
        >
          Generation Logs ({initialLogs.length})
        </button>
      </div>

      {/* templates view */}
      {activeTab === "templates" && (
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-primary">
                Document Templates
              </h1>
              <p className="text-xs text-muted mt-0.5 leading-normal">
                Design structured templates with dynamic placeholders and run batch generations.
              </p>
            </div>

            <button
              onClick={() => setIsCreateTemplateOpen(true)}
              className="px-4 py-2 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-sm self-start sm:self-auto"
            >
              + New Template
            </button>
          </div>

          <TemplateList
            templates={initialTemplates}
            userId={userId}
            onOpenCreate={() => setIsCreateTemplateOpen(true)}
          />

          <CreateTemplateModal
            isOpen={isCreateTemplateOpen}
            onClose={() => setIsCreateTemplateOpen(false)}
            userId={userId}
          />
        </div>
      )}

      {/* api keys view */}
      {activeTab === "api-keys" && (
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-primary">
                Developer API Keys
              </h1>
              <p className="text-xs text-muted mt-0.5 leading-normal">
                Authenticate your backend microservices and automation pipelines to generate PDFs via REST API.
              </p>
            </div>

            <button
              onClick={() => setIsCreateKeyOpen(true)}
              className="px-4 py-2 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-sm self-start sm:self-auto"
            >
              + Generate API Key
            </button>
          </div>

          <ApiKeyList
            apiKeys={initialApiKeys}
            userId={userId}
            onOpenCreate={() => setIsCreateKeyOpen(true)}
          />

          <CreateApiKeyModal
            isOpen={isCreateKeyOpen}
            userId={userId}
            onClose={() => setIsCreateKeyOpen(false)}
            onCreated={handleKeyCreated}
          />

          <SecretKeyDisplayModal
            isOpen={Boolean(newlyCreatedKey)}
            rawKey={newlyCreatedKey?.rawKey || null}
            keyName={newlyCreatedKey?.keyName || ""}
            onClose={() => setNewlyCreatedKey(null)}
          />
        </div>
      )}

      {/* generation logs view */}
      {activeTab === "logs" && (
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-primary">
                Generation Logs & Audit
              </h1>
              <p className="text-xs text-muted mt-0.5 leading-normal">
                Inspect real-time execution logs, latency metrics, and delivery statuses across REST API and batch runs.
              </p>
            </div>
          </div>

          <GenerationLogList logs={initialLogs} />
        </div>
      )}
    </div>
  );
}
