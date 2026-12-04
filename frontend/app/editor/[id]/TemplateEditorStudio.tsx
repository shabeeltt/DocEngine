"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, GripVertical } from "lucide-react";
import QRCode from "qrcode";
import { generateBarcodeDataUrl } from "../../utils/barcodeGenerator";
import { createClient } from "../../utils/supabase/client";
import {
  TemplateModel,
  TemplateSection,
  SectionType,
  HeaderConfig,
  MetadataGridConfig,
  ItemsTableConfig,
  CodeVerificationConfig,
  TextBlockConfig,
  FooterConfig,
  SectionConfig,
} from "../../utils/templateTypes";
import { interpolateText, interpolateRawText, safeImageUrl } from "../../utils/templateCompiler";
import { getErrorMessage } from "../../utils/errorHelpers";

interface TemplateEditorStudioProps {
  initialTemplate: TemplateModel & { id: string };
}

export default function TemplateEditorStudio({
  initialTemplate,
}: TemplateEditorStudioProps) {
  const router = useRouter();
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [template, setTemplate] = useState<TemplateModel & { id: string }>(initialTemplate);
  const [description, setDescription] = useState(initialTemplate.description || "");
  const [isNavigating, startNavigationTransition] = useTransition();
  const [navTarget, setNavTarget] = useState<string | null>(null);

  const handleNav = (target: string, path: string) => {
    if (hasUnsavedChanges) {
      const confirmLeave = window.confirm(
        "You have unsaved changes to this template. Are you sure you want to leave without saving?"
      );
      if (!confirmLeave) return;
    }
    setNavTarget(target);
    startNavigationTransition(() => {
      router.push(path);
    });
  };

  const handleBack = () => {
    if (hasUnsavedChanges) {
      const confirmLeave = window.confirm(
        "You have unsaved changes to this template. Are you sure you want to leave without saving?"
      );
      if (!confirmLeave) return;
    }
    setNavTarget("back");
    startNavigationTransition(() => {
      // always load the console fresh so new or edited templates show up
      router.push("/console");
    });
  };

  // protect from accidental tab close or page reload when unsaved changes exist
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const [sampleData, setSampleData] = useState<Record<string, unknown>>(
    initialTemplate.sampleData && Object.keys(initialTemplate.sampleData).length > 0
      ? initialTemplate.sampleData
      : {
          invoice_no: "INV-2026-8812",
          issue_date: "2026-10-17",
          customer_name: "Acme Hyperware Ltd",
          customer_email: "billing@acme.com",
          payment_status: "Paid",
          grand_total: "$2,450.00",
          payment_notes: "Paid by bank transfer. Thank you for your business.",
          items: [
            { description: "Website redesign", quantity: 1, unit_price: "$1,800.00", amount: "$1,800.00" },
            { description: "Hosting (12 months)", quantity: 1, unit_price: "$650.00", amount: "$650.00" },
          ],
        }
  );

  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    template.sections?.[0]?.id || null
  );
  const [activeTab, setActiveTab] = useState<"block" | "page" | "data">("block");
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [sampleDataRaw, setSampleDataRaw] = useState(JSON.stringify(sampleData, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState(false);

  // drag and drop reordering state
  const [draggedItem, setDraggedItem] = useState<{
    type: "existing" | "new";
    sectionId?: string;
    sectionType?: SectionType;
    sourceIndex?: number;
  } | null>(null);

  const [dropTarget, setDropTarget] = useState<{
    targetIndex: number;
    position: "before" | "after";
    zone: "sidebar" | "canvas";
  } | null>(null);

  // copy template id to clipboard
  const handleCopyTemplateId = () => {
    navigator.clipboard.writeText(template.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  // generate qr code and barcode previews for canvas
  useEffect(() => {
    let cancelled = false;
    const generateQrs = async () => {
      const qrs: Record<string, string> = {};
      for (const sec of template.sections) {
        if (sec.type === "code_verification") {
          const cfg = sec.config as CodeVerificationConfig;
          const val = interpolateRawText(cfg.value, sampleData);
          if (cfg.codeType === "barcode") {
            try {
              qrs[sec.id] = generateBarcodeDataUrl(val || "DOC-0001", {
                barColor: template.primaryColor || "#2A3B5F",
                height: 48,
                showText: false,
              });
            } catch (e) {
              console.error("failed to generate barcode preview:", e);
            }
          } else {
            try {
              qrs[sec.id] = await QRCode.toDataURL(val || "https://example.com", {
                width: 100,
                margin: 1,
                color: { dark: template.primaryColor || "#2A3B5F", light: "#FFFFFF" },
              });
            } catch (e) {
              console.error("failed to generate qr preview:", e);
            }
          }
        }
      }
      if (!cancelled) setQrPreviews(qrs);
    };
    // wait for a short pause in typing before redrawing codes
    const timer = setTimeout(generateQrs, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [template, sampleData]);

  // save template schema to supabase
  const handleSave = async () => {
    setIsSaving(true);
    setSaveStatus(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("templates")
        .update({
          name: template.name,
          description: description,
          page_size: template.pageSize,
          orientation: template.orientation || "portrait",
          schema_json: {
            sections: template.sections,
            primaryColor: template.primaryColor || "#2A3B5F",
            accentColor: template.accentColor || "#D98F56",
            fontFamily: template.fontFamily || "sans",
          },
          sample_data: sampleData,
          updated_at: new Date().toISOString(),
        })
        .eq("id", template.id);

      if (error) throw error;
      setHasUnsavedChanges(false);
      setSaveStatus("Saved successfully.");
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (err) {
      setSaveStatus(`Failed to save: ${getErrorMessage(err, "Something went wrong.")}`);
    } finally {
      setIsSaving(false);
    }
  };

  // trigger pdf generation via worker
  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    setPdfError(null);
    try {
      const response = await fetch("/api/generate-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template: { ...template, sampleData },
          data: sampleData,
        }),
      });

      if (!response.ok) {
        const errorJson = await response.json();
        throw new Error(errorJson.details || errorJson.error || "Failed to generate PDF");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${template.name.toLowerCase().replace(/\s+/g, "-")}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setPdfError(getErrorMessage(err, "Something went wrong."));
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // update section config
  const updateSectionConfig = (sectionId: string, newConfig: SectionConfig) => {
    setHasUnsavedChanges(true);
    setTemplate((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, config: newConfig } : s)),
    }));
  };

  // reorder sections via drag and drop
  const handleReorder = (fromIndex: number, toIndex: number, position: "before" | "after") => {
    if (fromIndex === toIndex) return;

    setHasUnsavedChanges(true);
    const newSections = [...template.sections];
    const [moved] = newSections.splice(fromIndex, 1);

    let insertIndex = toIndex;
    if (fromIndex < toIndex) {
      insertIndex = position === "before" ? toIndex - 1 : toIndex;
    } else {
      insertIndex = position === "before" ? toIndex : toIndex + 1;
    }

    insertIndex = Math.max(0, Math.min(newSections.length, insertIndex));
    newSections.splice(insertIndex, 0, moved);
    setTemplate((prev) => ({ ...prev, sections: newSections }));
    setSelectedSectionId(moved.id);
  };

  // insert new section at specific position or at the end
  const handleInsertNewSection = (
    type: SectionType,
    atIndex?: number,
    position: "before" | "after" = "after"
  ) => {
    const id = `sec_${crypto.randomUUID().slice(0, 8)}`;
    let newConfig: SectionConfig = {};

    if (type === "header") {
      newConfig = { companyName: "Acme Corp", documentTitle: "INVOICE", tagline: "Official Receipt" };
    } else if (type === "metadata_grid") {
      newConfig = {
        columns: 3,
        fields: [
          { label: "Document ID", value: "{{invoice_no}}" },
          { label: "Date", value: "{{issue_date}}" },
          { label: "Customer", value: "{{customer_name}}" },
        ],
      };
    } else if (type === "items_table") {
      newConfig = {
        dataKey: "items",
        columns: [
          { key: "description", label: "Description", width: "60%", align: "left" },
          { key: "quantity", label: "Qty", width: "20%", align: "center" },
          { key: "amount", label: "Amount", width: "20%", align: "right" },
        ],
        showTotals: true,
        totalLabel: "Grand Total",
        totalValue: "{{grand_total}}",
      };
    } else if (type === "code_verification") {
      newConfig = {
        codeType: "qr_code",
        value: "https://example.com/invoices/{{invoice_no}}",
        label: "Scan to view online",
        caption: "Links to the online copy of this document",
      };
    } else if (type === "text_block") {
      newConfig = { heading: "Terms & Conditions", content: "{{payment_notes}}" };
    } else if (type === "footer") {
      newConfig = { notes: "Thank you for your business.", terms: "", showPageNumbers: true };
    }

    setHasUnsavedChanges(true);
    const newSection: TemplateSection = { id, type, config: newConfig };
    const newSections = [...template.sections];

    if (atIndex !== undefined) {
      const insertIndex = position === "before" ? atIndex : atIndex + 1;
      const clampedIndex = Math.max(0, Math.min(newSections.length, insertIndex));
      newSections.splice(clampedIndex, 0, newSection);
    } else {
      newSections.push(newSection);
    }

    setTemplate((prev) => ({ ...prev, sections: newSections }));
    setSelectedSectionId(id);
    setActiveTab("block");
  };

  // add new section block at end
  const handleAddSection = (type: SectionType) => {
    handleInsertNewSection(type);
  };

  // remove section
  const handleRemoveSection = (sectionId: string) => {
    setHasUnsavedChanges(true);
    setTemplate((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== sectionId),
    }));
    if (selectedSectionId === sectionId) {
      setSelectedSectionId(template.sections.find((s) => s.id !== sectionId)?.id || null);
    }
  };

  // reorder sections
  const handleMoveSection = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= template.sections.length) return;
    setHasUnsavedChanges(true);
    const newSections = [...template.sections];
    const [moved] = newSections.splice(index, 1);
    newSections.splice(targetIndex, 0, moved);
    setTemplate((prev) => ({ ...prev, sections: newSections }));
  };

  // handle sample json update
  const handleJsonChange = (val: string) => {
    setSampleDataRaw(val);
    setHasUnsavedChanges(true);
    try {
      const parsed = JSON.parse(val);
      setSampleData(parsed);
      setJsonError(null);
    } catch {
      setJsonError("Invalid JSON syntax");
    }
  };

  const selectedSection = template.sections.find((s) => s.id === selectedSectionId);

  const isLandscape = template.orientation === "landscape";
  const isA4 = template.pageSize !== "Letter";

  // dynamic dimensions matching standard paper aspect ratios
  // A4 ratio: 1 : 1.414 (210mm x 297mm)
  // Letter ratio: 1 : 1.294 (8.5in x 11in)
  const canvasWidth = isLandscape ? (isA4 ? "1020px" : "960px") : (isA4 ? "720px" : "740px");
  const canvasMinHeight = isLandscape ? (isA4 ? "720px" : "740px") : (isA4 ? "1018px" : "958px");

  const activeFontFamily =
    template.fontFamily === "serif"
      ? 'Georgia, Cambria, "Times New Roman", Times, serif'
      : template.fontFamily === "mono"
      ? 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
      : '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  const primaryColor = template.primaryColor || "#2A3B5F";
  const accentColor = template.accentColor || "#D98F56";

  return (
    <div className="h-screen max-h-screen overflow-hidden bg-page flex flex-col font-sans select-none">
      {/* top studio toolbar */}
      <header className="h-14 shrink-0 border-b border-theme bg-surface px-5 flex items-center justify-between z-30 relative">
        {/* left: back button & template title */}
        <div className="flex items-center gap-3 z-10">
          <button
            type="button"
            onClick={handleBack}
            onMouseEnter={() => router.prefetch("/console")}
            disabled={isNavigating}
            className={`px-2.5 py-1.5 border font-semibold text-xs rounded-lg transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:cursor-wait shadow-xs shrink-0 ${
              isNavigating && navTarget === "back"
                ? "border-theme bg-surface text-muted"
                : "border-theme bg-surface-subtle hover:bg-surface hover:border-terracotta/50 text-primary"
            }`}
            title="Go back"
          >
            {isNavigating && navTarget === "back" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-muted" />
            ) : (
              <svg
                className="w-3.5 h-3.5 text-muted transition-colors"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2.5"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
            )}
            <span>{isNavigating && navTarget === "back" ? "Returning..." : "Back"}</span>
          </button>
          <div className="h-4 w-[1px] bg-theme" />

          {/* template name field - clean inline editable */}
          <input
            type="text"
            value={template.name}
            onChange={(e) => {
              setTemplate((prev) => ({ ...prev, name: e.target.value }));
              setHasUnsavedChanges(true);
            }}
            placeholder="Untitled Template"
            className="h-8 px-2.5 text-sm font-bold text-primary bg-transparent hover:bg-surface-subtle focus:bg-surface border border-transparent hover:border-theme focus:border-terracotta rounded-lg transition-colors outline-none w-48 sm:w-64 tracking-tight"
            title="Click to rename template"
          />
        </div>

        {/* center: perfectly centered document format & page setup pill */}
        <div className="hidden md:flex absolute left-1/2 -translate-x-1/2 items-center z-10">
          <button
            type="button"
            onClick={() => setActiveTab("page")}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer flex items-center gap-2 shadow-xs ${
              activeTab === "page"
                ? "border-terracotta bg-surface-subtle text-primary ring-1 ring-terracotta/30"
                : "border-theme bg-surface-subtle hover:bg-surface hover:border-terracotta/50 text-muted hover:text-primary"
            }`}
            title="Click to configure paper format, orientation, typography, and palette in Page Setup"
          >
            <span>{template.pageSize === "A4" ? "A4" : "US Letter"}</span>
            <span className="text-muted/40">/</span>
            <span className="capitalize">{template.orientation || "portrait"}</span>
            <span className="text-muted/40">/</span>
            <span className="text-terracotta font-medium">Page Setup</span>
          </button>
        </div>

        {/* right: actions */}
        <div className="flex items-center gap-2.5 z-10">
          {hasUnsavedChanges && !saveStatus && (
            <span className="text-[11px] text-muted italic">Unsaved changes</span>
          )}
          {saveStatus && (
            <span className="text-[11px] text-terracotta font-medium">{saveStatus}</span>
          )}
          {pdfError && (
            <span className="text-[11px] text-red-500 font-medium truncate max-w-xs">{pdfError}</span>
          )}
          <button
            type="button"
            onClick={() => handleNav("batch", `/batch/${template.id}`)}
            onMouseEnter={() => router.prefetch(`/batch/${template.id}`)}
            disabled={isNavigating}
            className={`px-3 py-1.5 text-xs font-semibold border rounded-md transition-all duration-200 cursor-pointer disabled:cursor-wait shadow-xs flex items-center gap-1.5 ${
              isNavigating && navTarget === "batch"
                ? "border-terracotta bg-surface text-terracotta ring-1 ring-terracotta/30"
                : "border-theme bg-surface-subtle hover:border-terracotta/50 text-primary"
            }`}
            title="Open spreadsheet batch generator for this template"
          >
            {isNavigating && navTarget === "batch" ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-terracotta" />
                <span>Opening Batch...</span>
              </>
            ) : (
              <span>Run Batch</span>
            )}
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-3.5 py-1.5 text-xs font-semibold border border-theme bg-surface-subtle hover:border-terracotta text-primary rounded-md transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSaving ? "Saving..." : "Save Template"}
          </button>
          <button
            onClick={handleDownloadPdf}
            disabled={isGeneratingPdf}
            className="px-4 py-1.5 text-xs font-semibold bg-nav-btn text-white rounded-md transition-colors cursor-pointer disabled:opacity-50 shadow-xs flex items-center gap-2"
          >
            {isGeneratingPdf ? "Rendering PDF..." : "Download PDF"}
          </button>
        </div>
      </header>

      {/* 3-panel workspace */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* left panel: block hierarchy and section inserter */}
        <aside className="w-64 border-r border-theme bg-surface flex flex-col shrink-0 h-full overflow-hidden">
          <div className="p-3.5 border-b border-theme flex items-center justify-between shrink-0">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">
              Document Blocks ({template.sections.length})
            </span>
          </div>

          {/* block list with smooth drag and drop reordering */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (e.target === e.currentTarget && template.sections.length > 0) {
                setDropTarget({
                  targetIndex: template.sections.length - 1,
                  position: "after",
                  zone: "sidebar",
                });
              }
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (draggedItem) {
                if (draggedItem.type === "existing" && draggedItem.sourceIndex !== undefined) {
                  handleReorder(draggedItem.sourceIndex, template.sections.length - 1, "after");
                } else if (draggedItem.type === "new" && draggedItem.sectionType) {
                  handleInsertNewSection(draggedItem.sectionType);
                }
              }
              setDraggedItem(null);
              setDropTarget(null);
            }}
            className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-0"
          >
            {template.sections.map((section, idx) => {
              const isSelected = section.id === selectedSectionId;
              const isBeingDragged =
                draggedItem?.type === "existing" && draggedItem.sourceIndex === idx;
              const isDropBefore =
                dropTarget?.zone === "sidebar" &&
                dropTarget.targetIndex === idx &&
                dropTarget.position === "before";
              const isDropAfter =
                dropTarget?.zone === "sidebar" &&
                dropTarget.targetIndex === idx &&
                dropTarget.position === "after";

              return (
                <div key={section.id} className="relative flex flex-col">
                  {/* drop line indicator above */}
                  {isDropBefore && (
                    <div className="h-1 bg-terracotta rounded-full shadow-xs animate-pulse transition-all -my-0.5 z-10" />
                  )}

                  <div
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", section.id);
                      setDraggedItem({
                        type: "existing",
                        sectionId: section.id,
                        sourceIndex: idx,
                      });
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = "move";
                      const rect = e.currentTarget.getBoundingClientRect();
                      const midY = rect.top + rect.height / 2;
                      const position = e.clientY < midY ? "before" : "after";
                      setDropTarget({
                        targetIndex: idx,
                        position,
                        zone: "sidebar",
                      });
                    }}
                    onDragEnd={() => {
                      setDraggedItem(null);
                      setDropTarget(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (!draggedItem || !dropTarget) return;

                      if (draggedItem.type === "existing" && draggedItem.sourceIndex !== undefined) {
                        handleReorder(draggedItem.sourceIndex, dropTarget.targetIndex, dropTarget.position);
                      } else if (draggedItem.type === "new" && draggedItem.sectionType) {
                        handleInsertNewSection(draggedItem.sectionType, dropTarget.targetIndex, dropTarget.position);
                      }

                      setDraggedItem(null);
                      setDropTarget(null);
                    }}
                    onClick={() => {
                      setSelectedSectionId(section.id);
                      setActiveTab("block");
                    }}
                    className={`p-2.5 border rounded-lg cursor-grab active:cursor-grabbing transition-all flex items-center justify-between text-xs select-none ${
                      isBeingDragged
                        ? "opacity-30 border-dashed border-terracotta/70 bg-surface-subtle scale-[0.98]"
                        : isSelected
                        ? "border-terracotta bg-surface-subtle font-semibold text-primary shadow-xs ring-1 ring-terracotta/20"
                        : "border-theme bg-surface hover:border-terracotta/50 text-muted hover:text-primary shadow-xs"
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <GripVertical className="w-3.5 h-3.5 text-muted/50 hover:text-terracotta shrink-0" />
                      <span className="text-[10px] text-muted font-mono">{idx + 1}.</span>
                      <span className="capitalize truncate">
                        {section.type.replace(/_/g, " ")}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 opacity-70 hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => handleMoveSection(idx, "up")}
                        disabled={idx === 0}
                        className="p-1 hover:text-primary disabled:opacity-30 cursor-pointer"
                        title="Move up"
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveSection(idx, "down")}
                        disabled={idx === template.sections.length - 1}
                        className="p-1 hover:text-primary disabled:opacity-30 cursor-pointer"
                        title="Move down"
                      >
                        Down
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSection(section.id)}
                        className="p-1 hover:text-red-500 cursor-pointer ml-1"
                        title="Remove section"
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {/* drop line indicator below */}
                  {isDropAfter && (
                    <div className="h-1 bg-terracotta rounded-full shadow-xs animate-pulse transition-all -my-0.5 z-10" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="p-3 border-t border-theme bg-surface-subtle">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted mb-2">
              Add Section (Click or Drag)
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {[
                { type: "header", label: "+ Header" },
                { type: "metadata_grid", label: "+ Info Grid" },
                { type: "items_table", label: "+ Items Table" },
                { type: "code_verification", label: "+ QR Code" },
                { type: "text_block", label: "+ Notes & Terms" },
                { type: "footer", label: "+ Footer" },
              ].map((item) => (
                <button
                  key={item.type}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "copy";
                    e.dataTransfer.setData("application/docengine-type", item.type);
                    setDraggedItem({
                      type: "new",
                      sectionType: item.type as SectionType,
                    });
                  }}
                  onDragEnd={() => {
                    setDraggedItem(null);
                    setDropTarget(null);
                  }}
                  onClick={() => handleAddSection(item.type as SectionType)}
                  className={`p-1.5 border border-theme bg-surface rounded hover:border-terracotta text-primary text-left cursor-grab active:cursor-grabbing transition-colors flex items-center justify-between text-[11px] group`}
                  title="Click to add or drag into position"
                >
                  <span>{item.label}</span>
                  <GripVertical className="w-3 h-3 text-muted/30 group-hover:text-terracotta transition-colors" />
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* center panel: interactive document canvas with dynamic paper size, orientation, and font */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-10 flex flex-col items-center justify-start bg-page min-h-0">
          <div
            onClick={() => setActiveTab("page")}
            className="w-full bg-white rounded-xl border border-[#DCDCDA] p-8 sm:p-10 shadow-lg flex flex-col justify-between transition-all duration-300 ease-out relative cursor-default"
            style={{
              maxWidth: canvasWidth,
              minHeight: canvasMinHeight,
              fontFamily: activeFontFamily,
              color: primaryColor,
            }}
          >
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (e.target === e.currentTarget && template.sections.length > 0) {
                  setDropTarget({
                    targetIndex: template.sections.length - 1,
                    position: "after",
                    zone: "canvas",
                  });
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedItem) {
                  if (draggedItem.type === "existing" && draggedItem.sourceIndex !== undefined) {
                    handleReorder(draggedItem.sourceIndex, template.sections.length - 1, "after");
                  } else if (draggedItem.type === "new" && draggedItem.sectionType) {
                    handleInsertNewSection(draggedItem.sectionType);
                  }
                }
                setDraggedItem(null);
                setDropTarget(null);
              }}
              className="space-y-6"
            >
              {template.sections.map((section, idx) => {
                const isSelected = section.id === selectedSectionId;
                const isBeingDragged =
                  draggedItem?.type === "existing" && draggedItem.sourceIndex === idx;
                const isDropBefore =
                  dropTarget?.zone === "canvas" &&
                  dropTarget.targetIndex === idx &&
                  dropTarget.position === "before";
                const isDropAfter =
                  dropTarget?.zone === "canvas" &&
                  dropTarget.targetIndex === idx &&
                  dropTarget.position === "after";

                return (
                  <div key={section.id} className="relative flex flex-col">
                    {/* drop indicator line above canvas block */}
                    {isDropBefore && (
                      <div className="h-1 bg-terracotta rounded-full my-2 shadow-md animate-pulse transition-all flex items-center justify-center">
                        <span className="bg-terracotta text-white text-[9px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-sm select-none">
                          Insert Here
                        </span>
                      </div>
                    )}

                    <div
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", section.id);
                        setDraggedItem({
                          type: "existing",
                          sectionId: section.id,
                          sourceIndex: idx,
                        });
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        e.dataTransfer.dropEffect = "move";
                        const rect = e.currentTarget.getBoundingClientRect();
                        const midY = rect.top + rect.height / 2;
                        const position = e.clientY < midY ? "before" : "after";
                        setDropTarget({
                          targetIndex: idx,
                          position,
                          zone: "canvas",
                        });
                      }}
                      onDragEnd={() => {
                        setDraggedItem(null);
                        setDropTarget(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!draggedItem || !dropTarget) return;

                        if (draggedItem.type === "existing" && draggedItem.sourceIndex !== undefined) {
                          handleReorder(draggedItem.sourceIndex, dropTarget.targetIndex, dropTarget.position);
                        } else if (draggedItem.type === "new" && draggedItem.sectionType) {
                          handleInsertNewSection(draggedItem.sectionType, dropTarget.targetIndex, dropTarget.position);
                        }

                        setDraggedItem(null);
                        setDropTarget(null);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedSectionId(section.id);
                        setActiveTab("block");
                      }}
                      className={`cursor-grab active:cursor-grabbing transition-all rounded p-2 relative group ${
                        isBeingDragged
                          ? "opacity-30 scale-[0.99] border-2 border-dashed border-terracotta/70 bg-orange-50/10"
                          : isSelected
                          ? "ring-2 ring-terracotta/80 bg-orange-50/20"
                          : "hover:bg-slate-50/50"
                      }`}
                    >
                      {/* drag handle badge appearing on hover */}
                      <div
                        className="absolute -top-3 left-3 opacity-0 group-hover:opacity-100 transition-opacity bg-white border border-[#DCDCDA] text-slate-500 rounded-md px-2 py-0.5 text-[10px] font-mono flex items-center gap-1 shadow-sm select-none z-10"
                        title="Drag to reorder on canvas"
                      >
                        <GripVertical className="w-3 h-3 text-terracotta" />
                        <span className="capitalize">{section.type.replace(/_/g, " ")}</span>
                      </div>
                    {/* header section preview */}
                    {section.type === "header" && (() => {
                      const cfg = section.config as HeaderConfig;
                      return (
                        <div
                          className="flex justify-between items-start pb-4 border-b-2"
                          style={{ borderColor: primaryColor }}
                        >
                          <div>
                            {safeImageUrl(cfg.logoUrl) && (
                              // eslint-disable-next-line @next/next/no-img-element -- user supplied logo, any host
                              <img src={safeImageUrl(cfg.logoUrl)} alt="" className="max-h-12 max-w-40 mb-2" />
                            )}
                            <div
                              className="text-xl font-bold"
                              style={{ color: primaryColor }}
                            >
                              {interpolateText(cfg.companyName, sampleData)}
                            </div>
                            {cfg.tagline && (
                              <div className="text-xs text-slate-500 mt-1">
                                {interpolateText(cfg.tagline, sampleData)}
                              </div>
                            )}
                          </div>
                          <div
                            className="text-2xl font-black tracking-tight"
                            style={{ color: accentColor }}
                          >
                            {interpolateText(cfg.documentTitle, sampleData)}
                          </div>
                        </div>
                      );
                    })()}

                    {/* metadata grid preview */}
                    {section.type === "metadata_grid" && (() => {
                      const cfg = section.config as MetadataGridConfig;
                      return (
                        <div
                          className="grid gap-2.5"
                          style={{
                            gridTemplateColumns: `repeat(${cfg.columns || 3}, minmax(0, 1fr))`,
                          }}
                        >
                          {(cfg.fields || []).map((f, i) => (
                            <div key={i} className="p-2.5 rounded border border-[#DCDCDA] bg-[#F6F6F4]">
                              <div className="text-[10px] uppercase font-bold text-slate-500">{f.label}</div>
                              <div
                                className="text-xs font-semibold mt-0.5"
                                style={{ color: primaryColor }}
                              >
                                {interpolateText(f.value, sampleData)}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {/* items table preview */}
                    {section.type === "items_table" && (() => {
                      const cfg = section.config as ItemsTableConfig;
                      const rawRows = sampleData[cfg.dataKey];
                      const rows: Record<string, unknown>[] = Array.isArray(rawRows) ? rawRows : [];

                      return (
                        <div className="border border-[#DCDCDA] rounded overflow-hidden bg-white text-xs">
                          <table className="w-full text-left">
                            <thead className="bg-[#F6F6F4] text-[10px] uppercase font-bold text-slate-600">
                              <tr>
                                {(cfg.columns || []).map((c, i) => (
                                  <th
                                    key={i}
                                    className="p-2.5"
                                    style={{ textAlign: c.align || "left", width: c.width || "auto" }}
                                  >
                                    {c.label}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {rows.length > 0 ? (
                                rows.map((row, rIdx) => (
                                  <tr key={rIdx} className="border-t border-[#E8E8E5]">
                                    {(cfg.columns || []).map((c, cIdx) => (
                                      <td
                                        key={cIdx}
                                        className="p-2.5"
                                        style={{ textAlign: c.align || "left" }}
                                      >
                                        {row[c.key] !== undefined ? String(row[c.key]) : "-"}
                                      </td>
                                    ))}
                                  </tr>
                                ))
                              ) : (
                                <tr>
                                  <td colSpan={cfg.columns?.length || 1} className="p-4 text-center text-slate-400 italic">
                                    No items in dataset
                                  </td>
                                </tr>
                              )}
                            </tbody>
                            {cfg.showTotals && cfg.totalValue && (
                              <tfoot
                                className="border-t-2 bg-[#F6F6F4]"
                                style={{ borderColor: primaryColor }}
                              >
                                <tr>
                                  <td colSpan={(cfg.columns?.length || 2) - 1} className="p-2.5 text-right font-bold text-slate-600">
                                    {cfg.totalLabel || "Total"}:
                                  </td>
                                  <td
                                    className="p-2.5 text-right font-bold text-sm"
                                    style={{ color: accentColor }}
                                  >
                                    {interpolateText(cfg.totalValue, sampleData)}
                                  </td>
                                </tr>
                              </tfoot>
                            )}
                          </table>
                        </div>
                      );
                    })()}

                    {/* verification code preview */}
                    {section.type === "code_verification" && (() => {
                      const cfg = section.config as CodeVerificationConfig;
                      const val = interpolateText(cfg.value, sampleData);
                      const isBarcode = cfg.codeType === "barcode";

                      return (
                        <div className="flex items-center gap-4 p-3 border border-dashed border-[#DCDCDA] rounded bg-[#FDFDFD]">
                          {qrPreviews[section.id] ? (
                            // eslint-disable-next-line @next/next/no-img-element -- local data url preview, next/image adds nothing here
                            <img
                              src={qrPreviews[section.id]}
                              alt={isBarcode ? "Barcode" : "QR"}
                              className={isBarcode ? "h-12 max-w-[180px] object-contain rounded border border-[#DCDCDA] bg-white p-1 shrink-0" : "w-16 h-16 rounded border border-[#DCDCDA] shrink-0"}
                            />
                          ) : (
                            <div className={isBarcode ? "h-12 w-32 bg-slate-100 rounded flex items-center justify-center text-[10px] text-slate-400 font-mono shrink-0" : "w-16 h-16 bg-slate-100 rounded flex items-center justify-center text-[10px] text-slate-400 shrink-0"}>
                              {isBarcode ? "BARCODE" : "QR"}
                            </div>
                          )}
                          <div>
                            <div
                              className="text-xs font-bold uppercase tracking-wider"
                              style={{ color: primaryColor }}
                            >
                              {cfg.label || (isBarcode ? "Tracking & Serial Barcode" : "Scan Code")}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {cfg.caption || (isBarcode ? "Code 128 standard machine-scannable barcode." : "Scan to open the linked page.")}
                            </div>
                            <div
                              className="text-[10px] font-mono mt-1 break-all font-semibold"
                              style={{ color: accentColor }}
                            >
                              {val}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* notes text block preview */}
                    {section.type === "text_block" && (() => {
                      const cfg = section.config as TextBlockConfig;
                      return (
                        <div className="p-3 bg-[#F6F6F4] border border-[#DCDCDA] rounded">
                          {cfg.heading && (
                            <div
                              className="text-[11px] font-bold uppercase mb-1"
                              style={{ color: primaryColor }}
                            >
                              {cfg.heading}
                            </div>
                          )}
                          <div className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                            {interpolateText(cfg.content, sampleData)}
                          </div>
                        </div>
                      );
                    })()}

                    {/* footer preview */}
                    {section.type === "footer" && (() => {
                      const cfg = section.config as FooterConfig;
                      return (
                        <div className="pt-3 border-t border-[#DCDCDA] text-[10px] text-slate-500 leading-relaxed">
                          {cfg.notes && <div className="whitespace-pre-wrap">{interpolateText(cfg.notes, sampleData)}</div>}
                          {cfg.terms && <div className="whitespace-pre-wrap mt-1 text-[9px]">{interpolateText(cfg.terms, sampleData)}</div>}
                          {cfg.showPageNumbers && <div className="text-center mt-2 text-[9px]">1 / 1</div>}
                        </div>
                      );
                    })()}
                  </div>

                  {/* drop indicator line below canvas block */}
                  {isDropAfter && (
                    <div className="h-1 bg-terracotta rounded-full my-2 shadow-md animate-pulse transition-all flex items-center justify-center">
                      <span className="bg-terracotta text-white text-[9px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider shadow-sm select-none">
                        Insert Here
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab("page")}
              className="mt-8 pt-4 border-t border-[#E8E8E5] text-[10px] text-slate-400 hover:text-slate-700 flex justify-between select-none w-full cursor-pointer transition-colors"
              title="Click to configure page setup"
            >
              <span>{isA4 ? "A4 Standard (210 × 297 mm)" : "US Letter (8.5 × 11 in)"} / {isLandscape ? "Landscape" : "Portrait"} / {template.fontFamily === "serif" ? "Classic Serif" : template.fontFamily === "mono" ? "Crisp Mono" : "Modern Sans"}</span>
              <span className="font-semibold text-terracotta hover:underline">Page Setup</span>
            </button>
          </div>
        </main>

        {/* right panel: section properties inspector & sample data editor */}
        <aside className="w-80 border-l border-theme bg-surface flex flex-col shrink-0 h-full overflow-hidden">
          <div className="h-10 border-b border-theme flex shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("block")}
              className={`flex-1 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "block"
                  ? "border-terracotta text-primary bg-surface-subtle"
                  : "border-transparent text-muted hover:text-primary"
              }`}
            >
              Block
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("page")}
              className={`flex-1 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "page"
                  ? "border-terracotta text-primary bg-surface-subtle"
                  : "border-transparent text-muted hover:text-primary"
              }`}
            >
              Page Setup
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("data")}
              className={`flex-1 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "data"
                  ? "border-terracotta text-primary bg-surface-subtle"
                  : "border-transparent text-muted hover:text-primary"
              }`}
            >
              Test Data
            </button>
          </div>

          <div className={`flex-1 min-h-0 ${activeTab === "data" ? "flex flex-col p-4 overflow-hidden" : "p-4 overflow-y-auto"}`}>
            {activeTab === "block" && (
              selectedSection ? (
                <div className="space-y-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                      Selected Block
                    </span>
                    <h3 className="text-sm font-bold text-primary capitalize mt-0.5">
                      {selectedSection.type.replace(/_/g, " ")}
                    </h3>
                  </div>

                  {/* header form */}
                  {selectedSection.type === "header" && (() => {
                    const cfg = selectedSection.config as HeaderConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Company Name</label>
                          <input
                            type="text"
                            value={cfg.companyName}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, companyName: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Document Title</label>
                          <input
                            type="text"
                            value={cfg.documentTitle}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, documentTitle: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Tagline</label>
                          <input
                            type="text"
                            value={cfg.tagline || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, tagline: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Logo URL</label>
                          <input
                            type="text"
                            value={cfg.logoUrl || ""}
                            placeholder="https://..."
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, logoUrl: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                          {cfg.logoUrl && !safeImageUrl(cfg.logoUrl) && (
                            <p className="text-[10px] text-red-500 mt-1">Use an https:// link.</p>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* metadata grid form */}
                  {selectedSection.type === "metadata_grid" && (() => {
                    const cfg = selectedSection.config as MetadataGridConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Columns</label>
                          <div className="flex gap-2">
                            {([2, 3, 4] as const).map((num) => (
                              <button
                                key={num}
                                type="button"
                                onClick={() => updateSectionConfig(selectedSection.id, { ...cfg, columns: num })}
                                className={`flex-1 py-1 border rounded text-xs cursor-pointer ${
                                  cfg.columns === num ? "border-terracotta bg-surface-subtle font-bold" : "border-theme"
                                }`}
                              >
                                {num}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1.5">Fields</label>
                          <div className="space-y-2">
                            {(cfg.fields || []).map((f, idx) => (
                              <div key={idx} className="p-2 border border-theme rounded-md bg-surface-subtle space-y-1.5">
                                <div className="flex justify-between items-center">
                                  <span className="text-[10px] text-muted font-bold">Field #{idx + 1}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextFields = cfg.fields.filter((_, i) => i !== idx);
                                      updateSectionConfig(selectedSection.id, { ...cfg, fields: nextFields });
                                    }}
                                    className="text-[10px] text-red-500 hover:underline cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                </div>
                                <input
                                  type="text"
                                  value={f.label}
                                  placeholder="Label"
                                  onChange={(e) => {
                                    const nextFields = [...cfg.fields];
                                    nextFields[idx] = { ...nextFields[idx], label: e.target.value };
                                    updateSectionConfig(selectedSection.id, { ...cfg, fields: nextFields });
                                  }}
                                  className="w-full h-7 px-2 bg-surface border border-theme rounded text-[11px] focus:outline-none focus:border-terracotta"
                                />
                                <input
                                  type="text"
                                  value={f.value}
                                  placeholder="Value e.g. {{variable}}"
                                  onChange={(e) => {
                                    const nextFields = [...cfg.fields];
                                    nextFields[idx] = { ...nextFields[idx], value: e.target.value };
                                    updateSectionConfig(selectedSection.id, { ...cfg, fields: nextFields });
                                  }}
                                  className="w-full h-7 px-2 font-mono bg-surface border border-theme rounded text-[11px] focus:outline-none focus:border-terracotta text-terracotta"
                                />
                              </div>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const nextFields = [...(cfg.fields || []), { label: "New Field", value: "{{custom_key}}" }];
                              updateSectionConfig(selectedSection.id, { ...cfg, fields: nextFields });
                            }}
                            className="mt-2 w-full py-1.5 border border-dashed border-theme hover:border-terracotta rounded text-xs text-primary font-medium cursor-pointer"
                          >
                            + Add Grid Field
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* items table form */}
                  {selectedSection.type === "items_table" && (() => {
                    const cfg = selectedSection.config as ItemsTableConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Data Key in JSON</label>
                          <input
                            type="text"
                            value={cfg.dataKey}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, dataKey: e.target.value })}
                            className="w-full h-8 px-2 font-mono bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Total Value Binding</label>
                          <input
                            type="text"
                            value={cfg.totalValue || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, totalValue: e.target.value })}
                            placeholder="{{grand_total}}"
                            className="w-full h-8 px-2 font-mono bg-surface-subtle border border-theme rounded-md text-terracotta text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* code verification form */}
                  {selectedSection.type === "code_verification" && (() => {
                    const cfg = selectedSection.config as CodeVerificationConfig;
                    const isBarcode = cfg.codeType === "barcode";
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1.5">Code Format</label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateSectionConfig(selectedSection.id, {
                                  ...cfg,
                                  codeType: "qr_code",
                                  label: cfg.label === "Tracking & Serial Barcode" ? "Scan Code" : cfg.label,
                                  caption: cfg.caption === "Code 128 standard machine-scannable barcode." ? "Scan to open the linked page." : cfg.caption,
                                })
                              }
                              className={`py-1.5 px-2 text-[11px] font-semibold border rounded-lg transition-colors cursor-pointer text-center ${
                                !isBarcode
                                  ? "border-terracotta bg-surface-subtle text-primary shadow-xs"
                                  : "border-theme bg-surface text-muted hover:border-terracotta/50"
                              }`}
                            >
                              QR Code (2D)
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateSectionConfig(selectedSection.id, {
                                  ...cfg,
                                  codeType: "barcode",
                                  label: cfg.label === "Scan Code" ? "Tracking & Serial Barcode" : cfg.label,
                                  caption: cfg.caption === "Scan to open the linked page." ? "Code 128 standard machine-scannable barcode." : cfg.caption,
                                })
                              }
                              className={`py-1.5 px-2 text-[11px] font-semibold border rounded-lg transition-colors cursor-pointer text-center ${
                                isBarcode
                                  ? "border-terracotta bg-surface-subtle text-primary shadow-xs"
                                  : "border-theme bg-surface text-muted hover:border-terracotta/50"
                              }`}
                            >
                              Barcode (1D)
                            </button>
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">
                            {isBarcode ? "Barcode Value (Alphanumeric/Variable)" : "QR Value (link or text)"}
                          </label>
                          <input
                            type="text"
                            value={cfg.value}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, value: e.target.value })}
                            placeholder={isBarcode ? "DOC-{{invoice_no}}" : "https://example.com/{{invoice_no}}"}
                            className="w-full h-8 px-2 font-mono text-terracotta bg-surface-subtle border border-theme rounded-md text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Label</label>
                          <input
                            type="text"
                            value={cfg.label || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, label: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Caption</label>
                          <input
                            type="text"
                            value={cfg.caption || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, caption: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* text block form */}
                  {selectedSection.type === "text_block" && (() => {
                    const cfg = selectedSection.config as TextBlockConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Heading</label>
                          <input
                            type="text"
                            value={cfg.heading || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, heading: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Content (Supports variables)</label>
                          <textarea
                            rows={4}
                            value={cfg.content}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, content: e.target.value })}
                            className="w-full p-2 font-mono text-xs bg-surface-subtle border border-theme rounded-md text-primary focus:outline-none focus:border-terracotta"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* footer form */}
                  {selectedSection.type === "footer" && (() => {
                    const cfg = selectedSection.config as FooterConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Notes</label>
                          <textarea
                            rows={2}
                            value={cfg.notes || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, notes: e.target.value })}
                            className="w-full p-2 text-xs bg-surface-subtle border border-theme rounded-md text-primary focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Terms (small print)</label>
                          <textarea
                            rows={2}
                            value={cfg.terms || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, terms: e.target.value })}
                            className="w-full p-2 text-xs bg-surface-subtle border border-theme rounded-md text-primary focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <label className="flex items-center gap-2 text-[11px] text-primary cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(cfg.showPageNumbers)}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, showPageNumbers: e.target.checked })}
                          />
                          Show page numbers on every page
                        </label>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="text-center py-12 px-4 space-y-3">
                  <p className="text-xs text-muted">
                    No block currently selected. Click any block on the canvas or left panel to edit its properties.
                  </p>
                  {template.sections.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedSectionId(template.sections[0].id)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-theme bg-surface-subtle hover:border-terracotta text-primary transition-colors cursor-pointer"
                    >
                      Select First Block
                    </button>
                  )}
                </div>
              )
            )}

            {/* page setup tab */}
            {activeTab === "page" && (
              <div className="space-y-5">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                    Document Settings
                  </span>
                  <h3 className="text-sm font-bold text-primary mt-0.5">
                    Page & Canvas Setup
                  </h3>
                </div>

                {/* paper size */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-primary">Paper Format</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTemplate((prev) => ({ ...prev, pageSize: "A4" }));
                        setHasUnsavedChanges(true);
                      }}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-all text-left flex flex-col cursor-pointer ${
                        template.pageSize === "A4"
                          ? "border-terracotta bg-surface-subtle text-primary ring-1 ring-terracotta/30"
                          : "border-theme bg-surface text-muted hover:text-primary hover:border-theme/80"
                      }`}
                    >
                      <span className="font-bold">A4 Print</span>
                      <span className="text-[10px] text-muted">210 × 297 mm</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTemplate((prev) => ({ ...prev, pageSize: "Letter" }));
                        setHasUnsavedChanges(true);
                      }}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-all text-left flex flex-col cursor-pointer ${
                        template.pageSize === "Letter"
                          ? "border-terracotta bg-surface-subtle text-primary ring-1 ring-terracotta/30"
                          : "border-theme bg-surface text-muted hover:text-primary hover:border-theme/80"
                      }`}
                    >
                      <span className="font-bold">US Letter</span>
                      <span className="text-[10px] text-muted">8.5 × 11 in</span>
                    </button>
                  </div>
                </div>

                {/* orientation */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-primary">Orientation</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTemplate((prev) => ({ ...prev, orientation: "portrait" }));
                        setHasUnsavedChanges(true);
                      }}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-all text-center cursor-pointer ${
                        (template.orientation || "portrait") === "portrait"
                          ? "border-terracotta bg-surface-subtle text-primary ring-1 ring-terracotta/30"
                          : "border-theme bg-surface text-muted hover:text-primary hover:border-theme/80"
                      }`}
                    >
                      Portrait
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTemplate((prev) => ({ ...prev, orientation: "landscape" }));
                        setHasUnsavedChanges(true);
                      }}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-all text-center cursor-pointer ${
                        template.orientation === "landscape"
                          ? "border-terracotta bg-surface-subtle text-primary ring-1 ring-terracotta/30"
                          : "border-theme bg-surface text-muted hover:text-primary hover:border-theme/80"
                      }`}
                    >
                      Landscape
                    </button>
                  </div>
                </div>

                {/* typography */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-primary">Font Family</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { key: "sans", label: "Modern Sans" },
                      { key: "serif", label: "Classic Serif" },
                      { key: "mono", label: "Crisp Mono" },
                    ].map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => {
                          setTemplate((prev) => ({ ...prev, fontFamily: f.key as TemplateModel["fontFamily"] }));
                          setHasUnsavedChanges(true);
                        }}
                        className={`px-2 py-2 text-xs font-semibold rounded-lg border transition-all text-center cursor-pointer ${
                          (template.fontFamily || "sans") === f.key
                            ? "border-terracotta bg-surface-subtle text-primary ring-1 ring-terracotta/30"
                            : "border-theme bg-surface text-muted hover:text-primary hover:border-theme/80"
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* theme color palette */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-primary">Theme Palette</label>
                  <div className="space-y-1.5">
                    {[
                      { name: "Indigo & Terracotta", primary: "#2A3B5F", accent: "#D98F56" },
                      { name: "Slate & Royal Blue", primary: "#1E293B", accent: "#2563EB" },
                      { name: "Charcoal & Emerald", primary: "#18181B", accent: "#059669" },
                      { name: "Navy & Amber", primary: "#0F172A", accent: "#D97706" },
                      { name: "Graphite & Crimson", primary: "#262626", accent: "#DC2626" },
                    ].map((themeItem) => {
                      const isSelected =
                        template.primaryColor === themeItem.primary &&
                        template.accentColor === themeItem.accent;
                      return (
                        <button
                          key={themeItem.name}
                          type="button"
                          onClick={() => {
                            setTemplate((prev) => ({
                              ...prev,
                              primaryColor: themeItem.primary,
                              accentColor: themeItem.accent,
                            }));
                            setHasUnsavedChanges(true);
                          }}
                          className={`w-full px-3 py-2 rounded-lg border transition-all flex items-center justify-between text-left cursor-pointer ${
                            isSelected
                              ? "border-terracotta bg-surface-subtle ring-1 ring-terracotta/30"
                              : "border-theme bg-surface hover:border-theme/80"
                          }`}
                        >
                          <span className="text-xs font-semibold text-primary">{themeItem.name}</span>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-black/10"
                              style={{ backgroundColor: themeItem.primary }}
                            />
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-black/10"
                              style={{ backgroundColor: themeItem.accent }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* template description */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-primary">
                    Template Description
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      setHasUnsavedChanges(true);
                    }}
                    rows={3}
                    placeholder="Describe the purpose of this template (e.g. Commercial invoice with tax breakdown)..."
                    className="w-full px-3 py-2 bg-surface-subtle border border-theme rounded-lg text-primary text-xs focus:outline-none focus:border-terracotta resize-none placeholder:text-muted/60"
                  />
                </div>

                {/* template id for api */}
                <div className="space-y-1.5 pt-2 border-t border-theme">
                  <label className="block text-[11px] font-semibold text-primary">
                    Template API ID
                  </label>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 px-2.5 py-1.5 bg-surface-subtle border border-theme rounded-lg text-[11px] font-mono text-muted truncate select-all">
                      {template.id}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyTemplateId}
                      className="px-2.5 py-1.5 bg-surface-subtle hover:bg-surface border border-theme rounded-lg text-xs font-medium text-primary transition-colors cursor-pointer shrink-0"
                    >
                      {copiedId ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="text-[10px] text-muted leading-relaxed">
                    Pass this ID in POST /generate-pdf requests to render documents dynamically.
                  </p>
                </div>
              </div>
            )}

            {/* sample data tab */}
            {activeTab === "data" && (
              <div className="h-full flex flex-col gap-2 min-h-0">
                <div className="flex items-center justify-between shrink-0">
                  <span className="text-[11px] text-muted">
                    Test Variables (JSON):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        const parsed = JSON.parse(sampleDataRaw);
                        setSampleDataRaw(JSON.stringify(parsed, null, 2));
                        setJsonError(null);
                      } catch {
                        setJsonError("Cannot format invalid JSON");
                      }
                    }}
                    className="text-[10px] text-muted hover:text-primary font-medium px-2 py-0.5 rounded border border-theme bg-surface-subtle transition-colors cursor-pointer"
                  >
                    Format JSON
                  </button>
                </div>

                <textarea
                  value={sampleDataRaw}
                  onChange={(e) => handleJsonChange(e.target.value)}
                  spellCheck={false}
                  className={`flex-1 w-full p-3 font-mono text-xs leading-relaxed bg-surface-subtle border rounded-lg text-primary focus:outline-none resize-none transition-colors ${
                    jsonError ? "border-red-500" : "border-theme focus:border-terracotta"
                  }`}
                />

                {jsonError ? (
                  <p className="text-[11px] text-red-500 font-medium shrink-0">{jsonError}</p>
                ) : (
                  <p className="text-[10px] text-muted shrink-0">
                    Values update live on the canvas and persist when saving.
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
