"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Check, Loader2 } from "lucide-react";
import { createClient } from "../utils/supabase/client";
import ConfirmationDialog from "../components/ConfirmationDialog";
import { getErrorMessage } from "../utils/errorHelpers";

export interface TemplateRow {
  id: string;
  name: string;
  description: string | null;
  page_size: string;
  orientation: string;
  schema_json: { sections?: unknown[] };
  sample_data: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

interface TemplateListProps {
  templates: TemplateRow[];
  userId: string;
  onOpenCreate: () => void;
  searchQuery: string;
}

export default function TemplateList({
  templates,
  userId,
  onOpenCreate,
  searchQuery,
}: TemplateListProps) {
  const router = useRouter();
  const [templateToDelete, setTemplateToDelete] = useState<{ id: string; name: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isNavigating, startTransition] = useTransition();
  const [isRefreshing, startRefresh] = useTransition();
  const [navigatingKey, setNavigatingKey] = useState<string | null>(null);

  const handleNavigate = (key: string, path: string) => {
    setNavigatingKey(key);
    startTransition(() => {
      router.push(path);
    });
  };

  const handlePrefetch = (path: string) => {
    try {
      router.prefetch(path);
    } catch {}
  };

  const handleCopyId = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error("Failed to copy template ID:", err);
    }
  };

  const handleDuplicate = async (template: TemplateRow, e: React.MouseEvent) => {
    e.stopPropagation();
    setDuplicatingId(template.id);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("templates").insert({
        user_id: userId,
        name: `${template.name} (Copy)`,
        description: template.description || "",
        page_size: template.page_size,
        orientation: template.orientation || "portrait",
        schema_json: template.schema_json,
        sample_data: template.sample_data || {},
      });

      if (error) throw error;

      // clear the loader only once the new card is rendered
      startRefresh(() => {
        router.refresh();
        setDuplicatingId(null);
      });
    } catch (err) {
      console.error("Failed to duplicate template:", err);
      setDuplicatingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!templateToDelete) return;
    setDeletingId(templateToDelete.id);
    setDeleteError(null);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("templates")
        .delete()
        .eq("id", templateToDelete.id);

      if (error) {
        throw error;
      }

      // close the dialog in the same render that removes the card
      startRefresh(() => {
        router.refresh();
        setTemplateToDelete(null);
        setDeletingId(null);
      });
    } catch (err) {
      console.error("Failed to delete template:", err);
      setDeleteError(getErrorMessage(err, "Failed to delete template. Please try again."));
      setDeletingId(null);
    }
  };

  // helper to extract variable tokens from sections
  const extractVariables = (sections?: unknown[]): string[] => {
    if (!sections || !Array.isArray(sections)) return [];
    const text = JSON.stringify(sections);
    const matches = text.match(/\{\{([a-zA-Z0-9_-]+)\}\}/g);
    if (!matches) return [];
    return Array.from(new Set(matches)).slice(0, 5);
  };

  if (templates.length === 0) {
    return (
      <div className="border border-dashed border-theme rounded-xl p-8 text-center bg-surface flex flex-col items-center justify-center">
        <h3 className="text-sm font-bold text-primary tracking-tight">
          No templates found
        </h3>
        <p className="text-xs text-muted mt-1 max-w-sm leading-normal">
          Create a template, add variables like {"{{customer_name}}"}, then fill it from a spreadsheet or the API.
        </p>
        <button
          onClick={onOpenCreate}
          className="mt-4 px-4 py-2 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-sm"
        >
          Create First Template
        </button>
      </div>
    );
  }

  const filteredTemplates = templates.filter((template) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      template.name.toLowerCase().includes(q) ||
      (template.description && template.description.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-3">

      {filteredTemplates.length === 0 && (
        <div className="border border-dashed border-theme rounded-xl p-8 text-center bg-surface">
          <p className="text-xs text-muted">No templates match &quot;{searchQuery}&quot;</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
        {filteredTemplates.map((template) => {
        const vars = extractVariables(template.schema_json?.sections);
        const sectionsCount = template.schema_json?.sections?.length || 0;

        return (
          <div
            key={template.id}
            className="border border-theme bg-surface rounded-xl p-4 flex flex-col justify-between hover:border-terracotta/40 transition-colors"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-bold text-sm text-primary tracking-tight line-clamp-1">
                  {template.name}
                </h3>
                <span className="text-[10px] text-muted shrink-0 tabular-nums">
                  {template.page_size} · {new Date(template.updated_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                </span>
              </div>

              <div className="flex items-center gap-1.5 mt-1.5">
                <button
                  type="button"
                  onClick={(e) => handleCopyId(template.id, e)}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-surface-subtle hover:bg-surface border border-theme text-[10px] font-mono text-muted hover:text-primary transition-all cursor-pointer"
                  title="Click to copy full Template ID for API calls"
                >
                  <span>ID: {template.id.slice(0, 8)}...</span>
                  {copiedId === template.id ? (
                    <Check className="w-3 h-3 text-green-500" />
                  ) : (
                    <Copy className="w-3 h-3 text-muted hover:text-primary" />
                  )}
                  {copiedId === template.id && (
                    <span className="text-green-500 font-semibold text-[9px]">Copied!</span>
                  )}
                </button>
              </div>

              {template.description && (
                <p className="text-xs text-muted mt-1 line-clamp-2 leading-normal">
                  {template.description}
                </p>
              )}

              <div className="mt-3 flex flex-wrap gap-1 items-center">
                <span className="text-[10px] text-muted font-medium mr-1">
                  {sectionsCount} {sectionsCount === 1 ? "block" : "blocks"}:
                </span>
                {vars.map((v) => (
                  <span
                    key={v}
                    className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-subtle border border-subtle text-terracotta font-medium"
                  >
                    {v}
                  </span>
                ))}
                {vars.length === 0 && (
                  <span className="text-[10px] text-muted italic">no variables</span>
                )}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-theme flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNavigate(`${template.id}:editor`, `/editor/${template.id}`)}
                  onMouseEnter={() => handlePrefetch(`/editor/${template.id}`)}
                  disabled={isNavigating}
                  className={`px-3 py-1.5 font-semibold text-[11px] rounded-lg transition-all duration-200 shadow-xs flex items-center gap-1.5 cursor-pointer disabled:cursor-wait ${
                    isNavigating && navigatingKey === `${template.id}:editor`
                      ? "bg-nav-btn opacity-85 ring-1 ring-terracotta/40"
                      : "bg-nav-btn hover:opacity-95"
                  }`}
                  title="Open template visual designer"
                >
                  {isNavigating && navigatingKey === `${template.id}:editor` ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-white" />
                      <span>Opening...</span>
                    </>
                  ) : (
                    <span>Edit</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate(`${template.id}:batch`, `/batch/${template.id}`)}
                  onMouseEnter={() => handlePrefetch(`/batch/${template.id}`)}
                  disabled={isNavigating}
                  className={`px-2.5 py-1.5 border font-medium text-[11px] rounded-lg transition-all duration-200 flex items-center gap-1.5 shadow-xs cursor-pointer disabled:cursor-wait ${
                    isNavigating && navigatingKey === `${template.id}:batch`
                      ? "border-terracotta bg-surface text-terracotta ring-1 ring-terracotta/30"
                      : "border-theme hover:border-terracotta/50 bg-surface-subtle text-primary hover:bg-surface"
                  }`}
                  title="Open spreadsheet batch generator"
                >
                  {isNavigating && navigatingKey === `${template.id}:batch` ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-terracotta shrink-0" />
                      <span>Opening...</span>
                    </>
                  ) : (
                    <span>Run batch</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={(e) => handleDuplicate(template, e)}
                  disabled={duplicatingId === template.id}
                  className="px-2.5 py-1.5 border border-theme hover:border-terracotta/50 bg-surface-subtle font-medium text-[11px] text-muted hover:text-primary rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  title="Duplicate this template"
                >
                  {duplicatingId === template.id ? "Duplicating..." : "Duplicate"}
                </button>
              </div>

              <button
                onClick={() => setTemplateToDelete({ id: template.id, name: template.name })}
                disabled={deletingId === template.id}
                className="text-muted hover:text-red-500 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          </div>
        );
      })}
      </div>

      <ConfirmationDialog
        isOpen={!!templateToDelete}
        title="Delete Document Template"
        description={`Are you sure you want to delete "${templateToDelete?.name}"?`}
        confirmLabel="Permanently Delete"
        cancelLabel="Cancel"
        variant="danger"
        requireVerificationText="DELETE"
        verificationPrompt={`This action is non-reversible. The template "${templateToDelete?.name}" and all its blocks will be deleted permanently.`}
        errorMessage={deleteError}
        isLoading={deletingId !== null || isRefreshing}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          setTemplateToDelete(null);
          setDeleteError(null);
        }}
      />
    </div>
  );
}
