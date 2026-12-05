"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Copy, CopyPlus, Check, Download, FileText, MoreHorizontal, Pencil, SearchX, Trash2 } from "lucide-react";
import TemplateThumbnail from "../components/TemplateThumbnail";
import ActionMenu from "../components/ActionMenu";
import { showToast } from "../components/Toaster";
import { TemplateSection } from "../utils/templateTypes";
import { templateToFile, templateFileName } from "../utils/templateFile";
import EmptyState from "../components/EmptyState";
import LocalDate from "../components/LocalDate";
import { createClient } from "../utils/supabase/client";
import ConfirmationDialog from "../components/ConfirmationDialog";
import { getErrorMessage } from "../utils/errorHelpers";
import { TemplateView } from "../utils/userPreferences";

export interface TemplateRow {
  id: string;
  name: string;
  description: string | null;
  page_size: string;
  orientation: string;
  schema_json: { sections?: TemplateSection[]; primaryColor?: string; accentColor?: string; fontFamily?: "sans" | "serif" | "mono" };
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
  // compact table or cards with a page thumbnail
  view: TemplateView;
}

export default function TemplateList({
  templates,
  userId,
  onOpenCreate,
  searchQuery,
  onClearSearch,
  sortBy,
  view,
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

  const handleCopyId = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      if (!e) showToast("Template id copied");
    } catch (err) {
      console.error("Failed to copy template ID:", err);
    }
  };

  const handleDuplicate = async (template: TemplateRow) => {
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

  // download the template as a .json file, which can be imported again from the create dialog
  const handleExport = (template: TemplateRow) => {
    const text = templateToFile({
      name: template.name,
      description: template.description || "",
      pageSize: template.page_size === "Letter" ? "Letter" : "A4",
      orientation: template.orientation === "landscape" ? "landscape" : "portrait",
      fontFamily: template.schema_json?.fontFamily,
      primaryColor: template.schema_json?.primaryColor,
      accentColor: template.schema_json?.accentColor,
      sections: template.schema_json?.sections || [],
      sampleData: template.sample_data || {},
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    link.download = templateFileName(template.name);
    link.click();
    URL.revokeObjectURL(link.href);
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
  const iconButton =
    "h-7 w-7 hidden sm:inline-flex items-center justify-center rounded-md text-muted hover:text-primary hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-50";

  // the name with a rename pencil on hover, or the rename field. used by both views
  const renderName = (template: TemplateRow, asLink: boolean) =>
    renamingId === template.id ? (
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
        {asLink ? (
          <Link href={`/editor/${template.id}`} className="font-medium text-primary truncate hover:underline underline-offset-2">
            {template.name}
          </Link>
        ) : (
          <h3 className="font-semibold text-sm text-primary truncate">{template.name}</h3>
        )}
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
    );

  const copyIdButton = (template: TemplateRow) => (
    <button
      type="button"
      onClick={(e) => handleCopyId(template.id, e)}
      className="inline-flex items-center gap-1.5 text-[11px] font-mono text-muted hover:text-primary cursor-pointer"
      title="Copy the template id for API calls"
    >
      <span>{template.id.slice(0, 8)}</span>
      {copiedId === template.id ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3" />}
    </button>
  );

  return (
    <div className="space-y-3">
      {filteredTemplates.length === 0 && (
        <EmptyState
          icon={SearchX}
          title={`No results for "${searchQuery.trim()}"`}
          action={{ label: "Clear search", onClick: onClearSearch }}
        />
      )}

      {view === "list" && filteredTemplates.length > 0 && (
        <div className="border border-theme bg-surface rounded-lg overflow-hidden">
          <div className="overflow-x-auto overflow-y-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-subtle/60 border-b border-theme text-muted text-[11px]">
                <tr>
                  <th className="py-2 px-4 font-medium">Name</th>
                  <th className="py-2 px-4 font-medium hidden md:table-cell">Template id</th>
                  <th className="py-2 px-4 font-medium hidden lg:table-cell">Paper</th>
                  <th className="py-2 px-4 font-medium hidden xl:table-cell text-right">Sections</th>
                  <th className="py-2 px-4 font-medium hidden xl:table-cell text-right">Variables</th>
                  <th className="py-2 px-4 font-medium hidden sm:table-cell">Last edited</th>
                  <th className="py-2 px-4 font-medium text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredTemplates.map((template) => {
                  const vars = extractVariables(template.schema_json?.sections);
                  return (
                    // rows only fade in, so the table never changes size while animating
                    <motion.tr
                      key={template.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.12 }}
                      className="hover:bg-surface-subtle transition-colors"
                    >
                      <td className="py-1.5 px-4 max-w-0 w-full min-w-40">
                        <div className="flex items-center min-w-0">{renderName(template, true)}</div>
                      </td>
                      <td className="py-1.5 px-4 hidden md:table-cell">{copyIdButton(template)}</td>
                      <td className="py-1.5 px-4 hidden lg:table-cell text-muted whitespace-nowrap">
                        {template.page_size} · {template.orientation === "landscape" ? "Landscape" : "Portrait"}
                      </td>
                      <td className="py-1.5 px-4 hidden xl:table-cell text-muted text-right tabular-nums">
                        {template.schema_json?.sections?.length || 0}
                      </td>
                      <td
                        className="py-1.5 px-4 hidden xl:table-cell text-muted text-right tabular-nums"
                        title={vars.join(", ")}
                      >
                        {vars.length}
                      </td>
                      <td className="py-1.5 px-4 hidden sm:table-cell text-muted whitespace-nowrap tabular-nums">
                        <LocalDate value={template.updated_at} options={{ month: "short", day: "numeric", year: "numeric" }} />
                      </td>
                      <td className="py-1.5 px-4">
                        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                          <Link href={`/editor/${template.id}`} className="h-7 px-2.5 inline-flex items-center bg-nav-btn font-medium rounded-md">
                            Edit
                          </Link>
                          <Link href={`/batch/${template.id}`} className={secondaryButton}>
                            Run batch
                          </Link>
                          {/* on phones only edit and run batch fit, the grid view has the rest */}
                          <span className="hidden sm:block w-px h-4 bg-[var(--border-color)] mx-1" />
                          <button
                            type="button"
                            onClick={() => handleDuplicate(template)}
                            disabled={duplicatingId === template.id}
                            className={iconButton}
                            title="Duplicate"
                            aria-label="Duplicate"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleExport(template)}
                            className={iconButton}
                            title="Export as a .json file"
                            aria-label="Export as a .json file"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTemplateToDelete({ id: template.id, name: template.name })}
                            disabled={deletingId === template.id}
                            className={`${iconButton} hover:text-red-600`}
                            title="Delete"
                            aria-label="Delete"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2 border-t border-theme text-xs text-muted tabular-nums">
            {filteredTemplates.length} of {templates.length} templates
          </div>
        </div>
      )}

      {/* popLayout takes a leaving card out of the layout at once, so the page never grows while it fades */}
      {view === "grid" && (
      <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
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
              className="group/card border border-theme bg-surface rounded-lg overflow-hidden flex flex-col hover:border-muted/60 transition-colors duration-300"
            >
              {/* page preview, the top of the page peeks out. on hover only the backdrop softens:
                  moving the tiny zoomed page makes its text shimmer, so it stays still */}
              <Link
                href={`/editor/${template.id}`}
                aria-label={`Edit ${template.name}`}
                className="h-40 pt-5 flex justify-center items-start overflow-hidden bg-surface-subtle group-hover/card:bg-surface-subtle/40 border-b border-theme transition-colors duration-300"
              >
                <div>
                  <TemplateThumbnail
                    sections={template.schema_json?.sections || []}
                    data={template.sample_data || {}}
                    primaryColor={template.schema_json?.primaryColor || "#2A3B5F"}
                    accentColor={template.schema_json?.accentColor || "#D98F56"}
                    landscape={template.orientation === "landscape"}
                    width={template.orientation === "landscape" ? 196 : 136}
                  />
                </div>
              </Link>

              <div className="p-4 flex-1 flex flex-col">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1 flex">{renderName(template, false)}</div>
                  <ActionMenu
                    items={[
                      { label: "Duplicate", icon: CopyPlus, onSelect: () => handleDuplicate(template), disabled: duplicatingId === template.id },
                      { label: "Export as .json", icon: Download, onSelect: () => handleExport(template) },
                      { label: "Copy template id", icon: Copy, onSelect: () => handleCopyId(template.id) },
                      { label: "Delete", icon: Trash2, danger: true, onSelect: () => setTemplateToDelete({ id: template.id, name: template.name }) },
                    ]}
                    trigger={
                      <button
                        type="button"
                        className="-mr-1.5 -mt-1 h-7 w-7 shrink-0 inline-flex items-center justify-center rounded-md text-muted hover:text-primary hover:bg-surface-subtle data-[state=open]:bg-surface-subtle cursor-pointer transition-colors"
                        aria-label="More actions"
                        title="More actions"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    }
                  />
                </div>

                <div className="mt-1 text-[11px] text-muted truncate">
                  {template.page_size} · {template.orientation === "landscape" ? "Landscape" : "Portrait"} · {sectionsCount}{" "}
                  {sectionsCount === 1 ? "section" : "sections"} · Edited{" "}
                  <LocalDate value={template.updated_at} options={{ month: "short", day: "numeric" }} />
                </div>

                {/* fixed heights keep every card the same size, even when search leaves one */}
                <p className="mt-2 text-xs text-muted h-8 line-clamp-2">{template.description}</p>

                <div className="mt-2 h-5 overflow-hidden flex flex-wrap gap-1 items-center">
                  {vars.slice(0, 3).map((v) => (
                    <span key={v} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-subtle text-muted">
                      {v}
                    </span>
                  ))}
                  {vars.length > 3 && <span className="text-[11px] text-muted">+{vars.length - 3}</span>}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                  <Link href={`/editor/${template.id}`} className="h-8 inline-flex items-center justify-center bg-nav-btn font-medium rounded-md">
                    Edit
                  </Link>
                  <Link href={`/batch/${template.id}`} className={`${secondaryButton} h-8 justify-center`}>
                    Run batch
                  </Link>
                </div>
              </div>
            </motion.div>
          );
        })}
        </AnimatePresence>
      </div>
      )}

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
