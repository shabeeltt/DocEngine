"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, Check } from "lucide-react";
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
  const [isRefreshing, startRefresh] = useTransition();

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
      <div className="border border-dashed border-theme rounded-lg p-8 text-center bg-surface">
        <h3 className="text-sm font-semibold text-primary">No templates yet</h3>
        <p className="text-xs text-muted mt-1 max-w-sm mx-auto">
          Create a template, add variables like {"{{customer_name}}"}, then fill it from a spreadsheet or the API.
        </p>
        <button
          onClick={onOpenCreate}
          className="mt-4 h-8 px-3 bg-nav-btn font-medium text-xs rounded-md cursor-pointer"
        >
          Create template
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

  const secondaryButton =
    "h-7 px-2.5 inline-flex items-center border border-theme bg-surface hover:bg-surface-subtle text-primary font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50";

  return (
    <div className="space-y-3">
      {filteredTemplates.length === 0 && (
        <div className="border border-dashed border-theme rounded-lg p-8 text-center bg-surface">
          <p className="text-xs text-muted break-all">No templates match &quot;{searchQuery}&quot;</p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
        {filteredTemplates.map((template) => {
          const vars = extractVariables(template.schema_json?.sections);
          const sectionsCount = template.schema_json?.sections?.length || 0;
          const updated = new Date(template.updated_at).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          });

          return (
            <div
              key={template.id}
              className="border border-theme bg-surface rounded-lg p-4 flex flex-col justify-between hover:border-muted/40 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold text-sm text-primary truncate">{template.name}</h3>
                  <span className="text-[11px] text-muted shrink-0 tabular-nums">
                    {template.page_size} · {updated}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleCopyId(template.id, e)}
                  className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-mono text-muted hover:text-primary cursor-pointer"
                  title="Copy the template id for API calls"
                >
                  <span>{template.id.slice(0, 8)}</span>
                  {copiedId === template.id ? (
                    <Check className="w-3 h-3 text-green-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>

                {template.description && (
                  <p className="text-xs text-muted mt-2 line-clamp-2">{template.description}</p>
                )}

                <div className="mt-3 flex flex-wrap gap-1 items-center">
                  <span className="text-[11px] text-muted mr-1">
                    {sectionsCount} {sectionsCount === 1 ? "section" : "sections"}
                  </span>
                  {vars.map((v) => (
                    <span
                      key={v}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-subtle text-muted"
                    >
                      {v}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-subtle flex items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    href={`/editor/${template.id}`}
                    className="h-7 px-3 inline-flex items-center bg-nav-btn font-medium rounded-md"
                  >
                    Edit
                  </Link>
                  <Link href={`/batch/${template.id}`} className={secondaryButton}>
                    Run batch
                  </Link>
                  <button
                    type="button"
                    onClick={(e) => handleDuplicate(template, e)}
                    disabled={duplicatingId === template.id}
                    className={secondaryButton}
                  >
                    {duplicatingId === template.id ? "Copying..." : "Duplicate"}
                  </button>
                </div>

                <button
                  onClick={() => setTemplateToDelete({ id: template.id, name: template.name })}
                  disabled={deletingId === template.id}
                  className="text-muted hover:text-red-600 font-medium transition-colors cursor-pointer disabled:opacity-50"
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
        title="Delete template"
        description={`"${templateToDelete?.name}" will be deleted permanently. This cannot be undone.`}
        confirmLabel="Delete template"
        requireVerificationText="DELETE"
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
