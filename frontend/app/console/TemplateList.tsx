"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Copy, Check, FileText, Pencil, SearchX } from "lucide-react";
import TemplateThumbnail from "../components/TemplateThumbnail";
import { showToast } from "../components/Toaster";
import { TemplateSection } from "../utils/templateTypes";
import EmptyState from "../components/EmptyState";
import LocalDate from "../components/LocalDate";
import { createClient } from "../utils/supabase/client";
import ConfirmationDialog from "../components/ConfirmationDialog";
import { getErrorMessage } from "../utils/errorHelpers";

export interface TemplateRow {
  id: string;
  name: string;
  description: string | null;
  page_size: string;
  orientation: string;
  schema_json: { sections?: TemplateSection[]; primaryColor?: string; accentColor?: string };
  sample_data: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

interface TemplateListProps {
  templates: TemplateRow[];
  userId: string;
  onOpenCreate: () => void;
  searchQuery: string;
  onClearSearch: () => void;
  // "edited" (default), "name" or "created"
  sortBy: string;
}

export default function TemplateList({
  templates,
  userId,
  onOpenCreate,
  searchQuery,
  onClearSearch,
  sortBy,
}: TemplateListProps) {
  const router = useRouter();
  // rename in place: the card id being renamed and the text typed so far
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");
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
      showToast("Template duplicated");
    } catch (err) {
      console.error("Failed to duplicate template:", err);
      showToast("Could not duplicate the template", { tone: "error" });
      setDuplicatingId(null);
    }
  };

  const startRename = (template: TemplateRow) => {
    setRenamingId(template.id);
    setRenameText(template.name);
  };

  // save the new name, or just close the field when nothing changed
  const saveRename = async (template: TemplateRow) => {
    const name = renameText.trim();
    if (!name || name === template.name) {
      setRenamingId(null);
      return;
    }
    const supabase = createClient();
    const { error } = await supabase
      .from("templates")
      .update({ name, updated_at: new Date().toISOString() })
      .eq("id", template.id);
    if (error) {
      showToast("Could not rename the template", { tone: "error" });
      setRenamingId(null);
      return;
    }
    // keep the field until the card shows the new name, so the old one never flashes back
    startRefresh(() => {
      router.refresh();
      setRenamingId(null);
    });
    showToast("Renamed");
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
      showToast("Template deleted");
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
    return Array.from(new Set(matches));
  };

  if (templates.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="No templates yet"
        text="Design a document once, then fill it with any data."
        action={{ label: "New template", onClick: onOpenCreate, primary: true }}
      />
    );
  }

  // match the name, description or template id
  const query = searchQuery.trim().toLowerCase();
  const filteredTemplates = templates
    .filter(
      (template) =>
        !query ||
        template.name.toLowerCase().includes(query) ||
        template.id.toLowerCase().includes(query) ||
        (template.description || "").toLowerCase().includes(query)
    )
    .sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "created") return b.created_at.localeCompare(a.created_at);
      return b.updated_at.localeCompare(a.updated_at);
    });

  const secondaryButton =
    "h-7 px-2.5 inline-flex items-center border border-theme bg-surface hover:bg-surface-subtle text-primary font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50";

  return (
    <div className="space-y-3">
      {filteredTemplates.length === 0 && (
        <EmptyState
          icon={SearchX}
          title={`No results for "${searchQuery.trim()}"`}
          action={{ label: "Clear search", onClick: onClearSearch }}
        />
      )}

      {/* popLayout takes a leaving card out of the layout at once, so the page never grows while it fades */}
      <div className="relative grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
        <AnimatePresence initial={false} mode="popLayout">
        {filteredTemplates.map((template) => {
          const vars = extractVariables(template.schema_json?.sections);
          const sectionsCount = template.schema_json?.sections?.length || 0;

          return (
            // cards fade in, fade out and slide into their new spot when the list changes
            <motion.div
              key={template.id}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              className="border border-theme bg-surface rounded-lg p-4 flex flex-col justify-between hover:border-muted/40 transition-colors"
            >
              <div>
                <div className="flex gap-3">
                  <TemplateThumbnail
                    sections={template.schema_json?.sections || []}
                    data={template.sample_data || {}}
                    primaryColor={template.schema_json?.primaryColor || "#2A3B5F"}
                    accentColor={template.schema_json?.accentColor || "#D98F56"}
                    landscape={template.orientation === "landscape"}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      {renamingId === template.id ? (
                        <input
                          autoFocus
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          onBlur={() => saveRename(template)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            if (e.key === "Escape") setRenamingId(null);
                          }}
                          className="min-w-0 flex-1 -my-0.5 -ml-1 px-1 h-6 text-sm font-semibold text-primary bg-surface-subtle border border-theme rounded focus:outline-none focus:border-muted"
                        />
                      ) : (
                        <span className="group/name min-w-0 flex items-center gap-1">
                          <h3 className="font-semibold text-sm text-primary truncate">{template.name}</h3>
                          <button
                            type="button"
                            onClick={() => startRename(template)}
                            className="p-0.5 rounded text-muted hover:text-primary opacity-0 group-hover/name:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                            title="Rename"
                            aria-label="Rename template"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        </span>
                      )}
                      <span className="text-[11px] text-muted shrink-0 tabular-nums">
                        {template.page_size} · <LocalDate value={template.updated_at} options={{ month: "short", day: "numeric" }} />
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

                    {/* fixed heights here keep every card the same size, even when search leaves one */}
                    <p className="text-xs text-muted mt-2 h-8 line-clamp-2">{template.description}</p>
                  </div>
                </div>

                <div className="mt-3 h-11 overflow-hidden flex flex-wrap content-start gap-1 items-center">
                  <span className="text-[11px] text-muted mr-1">
                    {sectionsCount} {sectionsCount === 1 ? "section" : "sections"}
                  </span>
                  {vars.slice(0, 4).map((v) => (
                    <span
                      key={v}
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-subtle text-muted"
                    >
                      {v}
                    </span>
                  ))}
                  {vars.length > 4 && <span className="text-[11px] text-muted">+{vars.length - 4} more</span>}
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
            </motion.div>
          );
        })}
        </AnimatePresence>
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
