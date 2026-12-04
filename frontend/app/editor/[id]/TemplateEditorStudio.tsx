"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Reorder, motion } from "motion/react";
import { ArrowLeft, ChevronDown, ChevronUp, CopyPlus, Download, GripVertical, Loader2, Plus, X } from "lucide-react";
import SectionPreview from "../../components/SectionPreview";
import SectionSettingsForm from "./SectionSettingsForm";
import SelectMenu from "../../components/SelectMenu";
import QRCode from "qrcode";
import { generateBarcodeDataUrl } from "../../utils/barcodeGenerator";
import { createClient } from "../../utils/supabase/client";
import {
  TemplateModel,
  TemplateSection,
  SectionType,
  CodeVerificationConfig,
  SectionConfig,
  SECTION_LABELS,
  createSectionConfig,
} from "../../utils/templateTypes";
import { interpolateRawText, extractTemplateVariables, isSectionShown } from "../../utils/templateCompiler";
import { getErrorMessage } from "../../utils/errorHelpers";
import { useUrlParam } from "../../utils/urlState";
import { tapFeedback } from "../../utils/tapFeedback";
import { useLeaveConfirm } from "../../utils/useLeaveConfirm";
import { useUndoHistory } from "../../utils/undoHistory";
import { isModifier, isTyping } from "../../utils/keyboard";
import { compareVariables } from "../../utils/templateVariables";
import { showToast } from "../../components/Toaster";
import ShortcutHelp from "../../components/ShortcutHelp";

// reorder animation: quick and settles without bouncing
const REORDER_TRANSITION = { duration: 0.16, ease: [0.2, 0, 0, 1] as const };
// a dropped section springs into its slot fast instead of drifting back
const DROP_TRANSITION = { bounceStiffness: 900, bounceDamping: 60 };

const EDITOR_SHORTCUTS = [
  { keys: "Ctrl S", action: "Save" },
  { keys: "Ctrl Z", action: "Undo" },
  { keys: "Ctrl Shift Z", action: "Redo" },
  { keys: "Ctrl Enter", action: "Download PDF" },
  { keys: "Ctrl D", action: "Duplicate section" },
  { keys: "Alt Up / Down", action: "Move section" },
  { keys: "Delete", action: "Remove section" },
  { keys: "1  2  3", action: "Section, Page, Test data" },
  { keys: "?", action: "Show shortcuts" },
];

interface TemplateEditorStudioProps {
  initialTemplate: TemplateModel & { id: string };
}

export default function TemplateEditorStudio({
  initialTemplate,
}: TemplateEditorStudioProps) {
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  // every change to the template goes through the undo history
  const templateHistory = useUndoHistory<TemplateModel & { id: string }>(initialTemplate);
  const template = templateHistory.value;
  const setTemplate = templateHistory.set;
  const [description, setDescription] = useState(initialTemplate.description || "");
  // our own dialog for links, the browser prompt for refresh and closing the tab
  const { confirmLeave, leaveDialog } = useLeaveConfirm(
    hasUnsavedChanges,
    "Your changes to this template have not been saved."
  );

  // if the mouse is released where the page cannot see it (another window, a screenshot tool),
  // end the drag so the section does not stay stuck to the cursor
  const [isDragging, setIsDragging] = useState(false);
  useEffect(() => {
    if (!isDragging) return;
    const endDrag = () =>
      window.dispatchEvent(new PointerEvent("pointercancel", { isPrimary: true, pointerType: "mouse" }));
    const handleMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.buttons === 0) endDrag();
    };
    window.addEventListener("blur", endDrag);
    window.addEventListener("pointermove", handleMove);
    return () => {
      window.removeEventListener("blur", endDrag);
      window.removeEventListener("pointermove", handleMove);
    };
  }, [isDragging]);

  const handleDragStart = () => {
    tapFeedback();
    setIsDragging(true);
  };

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
  // the right panel tab lives in the url, so a refresh opens the same panel
  const [panelParam, setPanelParam] = useUrlParam("panel");
  const activeTab = panelParam === "page" || panelParam === "data" ? panelParam : "block";
  const setActiveTab = (tab: "block" | "page" | "data") => setPanelParam(tab === "block" ? null : tab);

  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [sampleDataRaw, setSampleDataRaw] = useState(JSON.stringify(sampleData, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState(false);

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
    if (isSaving) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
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
        .eq("id", template.id)
        .select("id");

      if (error) throw error;
      // no row came back: the session ended or the template is gone, so nothing was saved
      if (!data || data.length === 0) throw new Error("not saved, try signing in again");
      setHasUnsavedChanges(false);
      showToast("Saved");
    } catch (err) {
      showToast(`Save failed: ${getErrorMessage(err, "Something went wrong.")}`, { tone: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  // trigger pdf generation via worker
  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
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
      showToast(getErrorMessage(err, "Could not render the PDF."), { tone: "error" });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // update section config
  const updateSectionConfig = (sectionId: string, newConfig: SectionConfig) => {
    setHasUnsavedChanges(true);
    // typing in one section joins into a single undo step
    setTemplate(
      (prev) => ({
        ...prev,
        sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, config: newConfig } : s)),
      }),
      `config:${sectionId}`
    );
  };

  // pick the variable a section depends on, empty means always shown
  const updateSectionShowWhen = (sectionId: string, name: string) => {
    setHasUnsavedChanges(true);
    setTemplate((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, showWhen: name || undefined } : s)),
    }));
  };

  // set a new section order, used by drag and drop and the arrow buttons
  const setSections = (sections: TemplateSection[]) => {
    setHasUnsavedChanges(true);
    setTemplate((prev) => ({ ...prev, sections }));
  };

  // a drag passed another section: small tap on phones, then save the new order
  const handleDragReorder = (sections: TemplateSection[]) => {
    tapFeedback();
    setSections(sections);
  };

  // add a section below the selected one, or at the end
  const handleAddSection = (type: SectionType) => {
    const section: TemplateSection = {
      id: `sec_${crypto.randomUUID().slice(0, 8)}`,
      type,
      config: createSectionConfig(type),
    };
    const selectedIndex = template.sections.findIndex((s) => s.id === selectedSectionId);
    const next = [...template.sections];
    next.splice(selectedIndex === -1 ? next.length : selectedIndex + 1, 0, section);
    setSections(next);
    setSelectedSectionId(section.id);
    setActiveTab("block");
  };

  // remove a section, with an undo button in a toast instead of a confirm dialog
  const handleRemoveSection = (sectionId: string) => {
    const index = template.sections.findIndex((s) => s.id === sectionId);
    const removed = template.sections[index];
    if (!removed) return;
    setSections(template.sections.filter((s) => s.id !== sectionId));
    if (selectedSectionId === sectionId) {
      const neighbour = template.sections[index + 1] || template.sections[index - 1];
      setSelectedSectionId(neighbour?.id || null);
    }
    showToast(`${SECTION_LABELS[removed.type]} removed`, {
      action: {
        label: "Undo",
        onClick: () => {
          setTemplate((prev) => {
            const next = [...prev.sections];
            next.splice(Math.min(index, next.length), 0, removed);
            return { ...prev, sections: next };
          });
          setSelectedSectionId(removed.id);
        },
      },
    });
  };

  // copy a section and place the copy right below it
  const handleDuplicateSection = (sectionId: string) => {
    const index = template.sections.findIndex((s) => s.id === sectionId);
    if (index === -1) return;
    const copy: TemplateSection = {
      ...template.sections[index],
      id: `sec_${crypto.randomUUID().slice(0, 8)}`,
      config: structuredClone(template.sections[index].config),
    };
    const next = [...template.sections];
    next.splice(index + 1, 0, copy);
    setSections(next);
    setSelectedSectionId(copy.id);
  };

  const handleUndo = () => {
    if (!templateHistory.canUndo) return;
    templateHistory.undo();
    setHasUnsavedChanges(true);
  };

  const handleRedo = () => {
    if (!templateHistory.canRedo) return;
    templateHistory.redo();
    setHasUnsavedChanges(true);
  };

  // move a section one place up or down
  const handleMoveSection = (index: number, direction: "up" | "down") => {
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= template.sections.length) return;
    const next = [...template.sections];
    [next[index], next[target]] = [next[target], next[index]];
    tapFeedback();
    setSections(next);
  };

  // handle sample json update
  const handleJsonChange = (val: string) => {
    setSampleDataRaw(val);
    setHasUnsavedChanges(true);
    try {
      const parsed = JSON.parse(val);
      setSampleData(parsed);
      setJsonError(null);
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : "Invalid JSON");
    }
  };

  // keyboard shortcuts. re-added on every render so the handlers always see the latest state.
  // single keys are ignored while typing in a field.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const typing = isTyping(e);
      const key = e.key.toLowerCase();
      const selectedIndex = template.sections.findIndex((s) => s.id === selectedSectionId);

      if (isModifier(e) && key === "s") {
        e.preventDefault();
        handleSave();
      } else if (isModifier(e) && key === "enter") {
        e.preventDefault();
        handleDownloadPdf();
      } else if (typing) {
        return;
      } else if (isModifier(e) && (key === "y" || (key === "z" && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if (isModifier(e) && key === "z") {
        e.preventDefault();
        handleUndo();
      } else if (isModifier(e) && key === "d" && selectedSectionId) {
        e.preventDefault();
        handleDuplicateSection(selectedSectionId);
      } else if (e.altKey && (key === "arrowup" || key === "arrowdown") && selectedIndex !== -1) {
        e.preventDefault();
        handleMoveSection(selectedIndex, key === "arrowup" ? "up" : "down");
      } else if ((key === "delete" || key === "backspace") && selectedSectionId) {
        e.preventDefault();
        handleRemoveSection(selectedSectionId);
      } else if (!isModifier(e) && !e.altKey && ["1", "2", "3"].includes(key)) {
        setActiveTab(key === "1" ? "block" : key === "2" ? "page" : "data");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const selectedSection = template.sections.find((s) => s.id === selectedSectionId);

  // names offered after typing "{{": test data keys plus variables already in the template
  const variableNames = Array.from(
    new Set([
      ...Object.keys(sampleData).filter((key) => !Array.isArray(sampleData[key])),
      ...extractTemplateVariables(template.sections),
    ])
  );
  const variableCheck = compareVariables(template.sections, sampleData);

  // add every missing variable to the test data with an empty value
  const handleAddMissingVariables = () => {
    const next = { ...sampleData };
    variableCheck.missing.forEach((key) => {
      next[key] = "";
    });
    setSampleData(next);
    setSampleDataRaw(JSON.stringify(next, null, 2));
    setJsonError(null);
    setHasUnsavedChanges(true);
  };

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

  // fit the page to the space between the panels, or show it at its real size
  const canvasRef = useRef<HTMLElement>(null);
  const [canvasAreaWidth, setCanvasAreaWidth] = useState(0);
  const [fitToScreen, setFitToScreen] = useState(true);
  useEffect(() => {
    const area = canvasRef.current;
    if (!area) return;
    const observer = new ResizeObserver(([entry]) => setCanvasAreaWidth(entry.contentRect.width));
    observer.observe(area);
    return () => observer.disconnect();
  }, []);
  const pageWidth = parseInt(canvasWidth, 10);
  const pageScale = fitToScreen && canvasAreaWidth > 0 ? Math.min(1, canvasAreaWidth / pageWidth) : 1;
  // dragging on a scaled page would not follow the mouse exactly, so it only drags at full size
  const canDragOnPage = pageScale === 1;

  const primaryColor = template.primaryColor || "#2A3B5F";
  const accentColor = template.accentColor || "#D98F56";

  // shared button and option styles
  const secondaryButton =
    "h-8 px-3 inline-flex items-center gap-1.5 border border-theme bg-surface hover:bg-surface-subtle text-primary text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50";
  const primaryButton =
    "h-8 px-3 inline-flex items-center gap-1.5 bg-nav-btn text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50";
  const optionButton = (active: boolean) =>
    `px-2 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
      active ? "border-muted bg-surface-subtle text-primary" : "border-theme bg-surface text-muted hover:text-primary"
    }`;
  // small icon buttons in the section list: soft highlight on hover, tiny press on click
  const iconButton =
    "p-1 rounded text-muted hover:bg-black/5 dark:hover:bg-white/10 transition-[color,background-color,transform] duration-150 active:scale-90 disabled:opacity-30 disabled:pointer-events-none cursor-pointer";
  const panelTab = (active: boolean) =>
    `flex-1 text-xs font-medium border-b-2 -mb-px transition-colors cursor-pointer ${
      active ? "border-terracotta text-primary" : "border-transparent text-muted hover:text-primary"
    }`;

  return (
    <div className="h-screen max-h-screen overflow-hidden bg-page flex flex-col select-none">
      {/* top studio toolbar */}
      <header className="h-12 shrink-0 border-b border-theme bg-surface px-4 flex items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/console?tab=templates"
            onClick={confirmLeave}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-muted transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </Link>
          <div className="h-4 w-px bg-theme shrink-0" />
          <input
            type="text"
            value={template.name}
            onChange={(e) => {
              setTemplate((prev) => ({ ...prev, name: e.target.value }), "name");
              setHasUnsavedChanges(true);
            }}
            placeholder="Untitled template"
            className="h-8 px-2 -ml-2 text-sm font-semibold text-primary bg-transparent border border-transparent hover:border-theme focus:border-muted rounded-md outline-none w-40 sm:w-64 min-w-0"
            title="Rename template"
          />
          <button
            type="button"
            onClick={() => setActiveTab("page")}
            className="hidden md:inline text-xs text-muted hover:text-primary cursor-pointer whitespace-nowrap"
            title="Page settings"
          >
            {isA4 ? "A4" : "Letter"}, {isLandscape ? "landscape" : "portrait"}
          </button>
          <button
            type="button"
            onClick={() => setFitToScreen(!fitToScreen)}
            className="hidden md:inline text-xs text-muted hover:text-primary cursor-pointer tabular-nums"
            title={fitToScreen ? "Show at real size" : "Fit to screen"}
          >
            {Math.round(pageScale * 100)}%
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasUnsavedChanges && <span className="hidden sm:inline text-xs text-muted">Unsaved changes</span>}
          <ShortcutHelp shortcuts={EDITOR_SHORTCUTS} />
          <Link href={`/batch/${template.id}`} onClick={confirmLeave} className={`${secondaryButton} hidden sm:inline-flex`}>
            Run batch
          </Link>
          <button type="button" onClick={handleSave} disabled={isSaving} className={secondaryButton}>
            {isSaving ? "Saving..." : "Save"}
          </button>
          <button type="button" onClick={handleDownloadPdf} disabled={isGeneratingPdf} className={primaryButton}>
            {!isGeneratingPdf && <Download className="w-3.5 h-3.5" />}
            <span>{isGeneratingPdf ? "Rendering" : "Download PDF"}</span>
            {isGeneratingPdf && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          </button>
        </div>
      </header>

      {/* the editor needs room for three panels, so small screens get a preview only */}
      <p className="md:hidden px-4 py-2 text-xs text-muted border-b border-theme bg-surface">
        Open on a larger screen to edit sections. This is a read-only preview.
      </p>

      {/* 3-panel workspace */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* left panel: block hierarchy and section inserter */}
        <aside className="hidden md:flex w-52 lg:w-60 border-r border-theme bg-surface flex-col shrink-0 h-full overflow-hidden">
          <div className="h-10 px-3 border-b border-theme flex items-center shrink-0 text-xs font-medium text-primary">
            Sections <span className="ml-1.5 text-muted">{template.sections.length}</span>
          </div>

          {/* section list: drag a row or use the arrows, both animate into place */}
          <Reorder.Group
            axis="y"
            values={template.sections}
            onReorder={handleDragReorder}
            layoutScroll
            className="flex-1 overflow-y-auto p-2 space-y-0.5 min-h-0"
          >
            {template.sections.map((section, idx) => {
              const isSelected = section.id === selectedSectionId;
              return (
                <Reorder.Item
                  key={section.id}
                  value={section}
                  onClick={() => {
                    setSelectedSectionId(section.id);
                    setActiveTab("block");
                  }}
                  onDragStart={handleDragStart}
                  onDragEnd={() => setIsDragging(false)}
                  dragTransition={DROP_TRANSITION}
                  layout="position"
                  transition={REORDER_TRANSITION}
                  whileDrag={{ scale: 1.02, zIndex: 10, boxShadow: "0 8px 20px rgba(0, 0, 0, 0.15)" }}
                  className={`group relative h-8 pl-1.5 pr-1 rounded-md flex items-center justify-between text-xs cursor-grab active:cursor-grabbing ${
                    isSelected ? "bg-surface-subtle text-primary font-medium" : "bg-surface text-muted hover:text-primary"
                  }`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <GripVertical className="w-3.5 h-3.5 text-muted/50 shrink-0" />
                    <span className="truncate">{SECTION_LABELS[section.type]}</span>
                  </span>

                  {/* stop pointer down here so pressing a button does not start a drag */}
                  <span
                    className={`flex items-center transition-opacity duration-150 group-hover:opacity-100 focus-within:opacity-100 ${
                      isSelected ? "opacity-100" : "opacity-0"
                    }`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleMoveSection(idx, "up")}
                      disabled={idx === 0}
                      className={`${iconButton} hover:text-primary hover:-translate-y-px`}
                      title="Move up"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveSection(idx, "down")}
                      disabled={idx === template.sections.length - 1}
                      className={`${iconButton} hover:text-primary hover:translate-y-px`}
                      title="Move down"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateSection(section.id)}
                      className={`${iconButton} hover:text-primary`}
                      title="Duplicate section"
                    >
                      <CopyPlus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveSection(section.id)}
                      className={`${iconButton} hover:text-red-600`}
                      title="Remove section"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                </Reorder.Item>
              );
            })}
          </Reorder.Group>

          <div className="p-3 border-t border-theme">
            <div className="text-xs font-medium text-primary mb-2">Add section</div>
            <div className="grid grid-cols-2 gap-1">
              {(Object.keys(SECTION_LABELS) as SectionType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleAddSection(type)}
                  className="h-7 px-2 flex items-center gap-1.5 border border-theme bg-surface hover:bg-surface-subtle rounded-md text-primary text-[11px] cursor-pointer transition-colors"
                  title="Adds below the selected section"
                >
                  <Plus className="w-3 h-3 text-muted shrink-0" />
                  <span className="truncate">{SECTION_LABELS[type]}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* center panel: interactive document canvas with dynamic paper size, orientation, and font */}
        <motion.main ref={canvasRef} layoutScroll className="flex-1 overflow-auto p-4 sm:p-6 lg:p-10 flex flex-col items-center justify-start bg-page min-h-0">
          <div
            onClick={() => setActiveTab("page")}
            className="shrink-0 bg-white rounded-md border border-[#DCDCDA] p-10 shadow-md flex flex-col justify-between relative cursor-default"
            style={{
              width: canvasWidth,
              minHeight: canvasMinHeight,
              zoom: pageScale,
              fontFamily: activeFontFamily,
              color: primaryColor,
            }}
          >
            <Reorder.Group axis="y" values={template.sections} onReorder={handleDragReorder} className="space-y-6">
              {template.sections.map((section) => (
                <Reorder.Item
                  key={section.id}
                  value={section}
                  drag={canDragOnPage ? "y" : false}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSectionId(section.id);
                    setActiveTab("block");
                  }}
                  onDragStart={handleDragStart}
                  onDragEnd={() => setIsDragging(false)}
                  dragTransition={DROP_TRANSITION}
                  layout="position"
                  transition={REORDER_TRANSITION}
                  whileDrag={{ scale: 1.01, zIndex: 10, boxShadow: "0 16px 40px rgba(0, 0, 0, 0.12)" }}
                  className={`group relative rounded p-2 bg-white [&_img]:pointer-events-none ${canDragOnPage ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} ${
                    section.id === selectedSectionId ? "ring-1 ring-[#D98F56]" : "hover:ring-1 hover:ring-[#E5E5E2]"
                  }`}
                >
                  <span className="absolute -top-2.5 left-2 opacity-0 group-hover:opacity-100 transition-opacity bg-white border border-[#E5E5E2] text-slate-500 rounded px-1.5 text-[10px] flex items-center gap-1 z-10">
                    <GripVertical className="w-3 h-3" />
                    {SECTION_LABELS[section.type]}
                  </span>
                  {/* a hidden section stays editable here, faded, but is left out of the pdf */}
                  <div className={isSectionShown(section, sampleData) ? "" : "opacity-35"}>
                    <SectionPreview
                      section={section}
                      data={sampleData}
                      codeImage={qrPreviews[section.id]}
                      primaryColor={primaryColor}
                      accentColor={accentColor}
                    />
                  </div>
                  {!isSectionShown(section, sampleData) && (
                    <span className="absolute top-1.5 right-2 bg-white border border-[#E5E5E2] text-slate-500 rounded px-1.5 text-[10px]">
                      Hidden, {section.showWhen} is empty
                    </span>
                  )}
                </Reorder.Item>
              ))}
            </Reorder.Group>

            <button
              type="button"
              onClick={() => setActiveTab("page")}
              className="mt-8 pt-3 border-t border-[#EEEEEB] text-[10px] text-slate-400 hover:text-slate-600 text-left w-full cursor-pointer transition-colors"
              title="Page settings"
            >
              {isA4 ? "A4, 210 x 297 mm" : "US Letter, 8.5 x 11 in"}, {isLandscape ? "landscape" : "portrait"}
            </button>
          </div>
        </motion.main>

        {/* right panel: section properties inspector & sample data editor */}
        <aside className="hidden md:flex w-72 lg:w-80 border-l border-theme bg-surface flex-col shrink-0 h-full overflow-hidden">
          <div className="h-10 border-b border-theme flex shrink-0">
            <button type="button" onClick={() => setActiveTab("block")} className={panelTab(activeTab === "block")}>
              Section
            </button>
            <button type="button" onClick={() => setActiveTab("page")} className={panelTab(activeTab === "page")}>
              Page
            </button>
            <button type="button" onClick={() => setActiveTab("data")} className={panelTab(activeTab === "data")}>
              Test data
            </button>
          </div>

          <div className={`flex-1 min-h-0 ${activeTab === "data" ? "flex flex-col p-4 overflow-hidden" : "p-4 overflow-y-auto"}`}>
            {activeTab === "block" && (
              selectedSection ? (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-primary">{SECTION_LABELS[selectedSection.type]}</h3>

                  <SectionSettingsForm
                    section={selectedSection}
                    onChange={(config) => updateSectionConfig(selectedSection.id, config)}
                    variables={variableNames}
                  />

                  <div className="pt-3 border-t border-theme">
                    <label className="block text-[11px] font-medium text-muted mb-1">Show only when</label>
                    <SelectMenu
                      label="Show only when"
                      value={selectedSection.showWhen || ""}
                      onChange={(value) => updateSectionShowWhen(selectedSection.id, value)}
                      className="w-full"
                      options={[
                        { value: "", label: "Always" },
                        ...variableNames.map((name) => ({ value: name, label: `${name} has a value` })),
                      ]}
                    />
                  </div>
                </div>
              ) : (
                <div className="text-center py-12 px-4 space-y-3">
                  <p className="text-xs text-muted">
                    Select a section on the page or in the list to edit it.
                  </p>
                  {template.sections.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedSectionId(template.sections[0].id)}
                      className={secondaryButton}
                    >
                      Select the first section
                    </button>
                  )}
                </div>
              )
            )}

            {/* page setup tab */}
            {activeTab === "page" && (
              <div className="space-y-5">
                <h3 className="text-sm font-semibold text-primary">Page</h3>

                {/* paper size */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-muted">Paper size</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTemplate((prev) => ({ ...prev, pageSize: "A4" }));
                        setHasUnsavedChanges(true);
                      }}
                      className={`${optionButton(template.pageSize === "A4")} flex flex-col items-center gap-0.5`}
                    >
                      <span>A4</span>
                      <span className="text-[10px] text-muted">210 × 297 mm</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTemplate((prev) => ({ ...prev, pageSize: "Letter" }));
                        setHasUnsavedChanges(true);
                      }}
                      className={`${optionButton(template.pageSize === "Letter")} flex flex-col items-center gap-0.5`}
                    >
                      <span>US Letter</span>
                      <span className="text-[10px] text-muted">8.5 × 11 in</span>
                    </button>
                  </div>
                </div>

                {/* orientation */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-muted">Orientation</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTemplate((prev) => ({ ...prev, orientation: "portrait" }));
                        setHasUnsavedChanges(true);
                      }}
                      className={optionButton((template.orientation || "portrait") === "portrait")}
                    >
                      Portrait
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTemplate((prev) => ({ ...prev, orientation: "landscape" }));
                        setHasUnsavedChanges(true);
                      }}
                      className={optionButton(template.orientation === "landscape")}
                    >
                      Landscape
                    </button>
                  </div>
                </div>

                {/* typography */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-muted">Font</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { key: "sans", label: "Sans" },
                      { key: "serif", label: "Serif" },
                      { key: "mono", label: "Mono" },
                    ].map((f) => (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => {
                          setTemplate((prev) => ({ ...prev, fontFamily: f.key as TemplateModel["fontFamily"] }));
                          setHasUnsavedChanges(true);
                        }}
                        className={optionButton((template.fontFamily || "sans") === f.key)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* theme color palette */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-medium text-muted">Colors</label>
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
                          className={`w-full flex items-center justify-between text-left ${optionButton(isSelected)}`}
                        >
                          <span>{themeItem.name}</span>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-3 h-3 rounded-full border border-black/10"
                              style={{ backgroundColor: themeItem.primary }}
                            />
                            <span
                              className="w-3 h-3 rounded-full border border-black/10"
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
                  <label className="block text-[11px] font-medium text-muted">
                    Description
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      setHasUnsavedChanges(true);
                    }}
                    rows={3}
                    placeholder="What this template is for"
                    className="w-full px-3 py-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted resize-none placeholder:text-muted/60"
                  />
                </div>

                {/* template id for api */}
                <div className="space-y-1.5 pt-2 border-t border-theme">
                  <label className="block text-[11px] font-medium text-muted">
                    Template id
                  </label>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 px-2.5 py-1.5 bg-surface-subtle border border-theme rounded-md text-[11px] font-mono text-muted truncate select-all">
                      {template.id}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyTemplateId}
                      className="px-2.5 py-1.5 bg-surface-subtle hover:bg-surface border border-theme rounded-md text-xs font-medium text-primary transition-colors cursor-pointer shrink-0"
                    >
                      {copiedId ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="text-[10px] text-muted leading-relaxed">
                    Send this id to POST /api/generate-pdf.
                  </p>
                </div>
              </div>
            )}

            {/* sample data tab */}
            {activeTab === "data" && (
              <div className="h-full flex flex-col gap-2 min-h-0">
                <div className="flex items-center justify-between shrink-0">
                  <span className="text-[11px] text-muted">
                    Test data as JSON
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
                    Format
                  </button>
                </div>

                <textarea
                  value={sampleDataRaw}
                  onChange={(e) => handleJsonChange(e.target.value)}
                  spellCheck={false}
                  className={`flex-1 w-full p-3 font-mono text-xs leading-relaxed bg-surface-subtle border rounded-md text-primary focus:outline-none resize-none transition-colors ${
                    jsonError ? "border-red-500" : "border-theme focus:border-muted"
                  }`}
                />

                {jsonError ? (
                  <p className="text-[11px] text-red-600 shrink-0 break-words">{jsonError}</p>
                ) : (
                  <div className="shrink-0 space-y-1 text-[11px]">
                    {variableCheck.missing.length > 0 && (
                      <p className="text-muted">
                        Missing:{" "}
                        <span className="font-mono text-terracotta">{variableCheck.missing.join(", ")}</span>{" "}
                        <button
                          type="button"
                          onClick={handleAddMissingVariables}
                          className="text-primary underline underline-offset-2 cursor-pointer"
                        >
                          Add
                        </button>
                      </p>
                    )}
                    {variableCheck.unused.length > 0 && (
                      <p className="text-muted">
                        Not used: <span className="font-mono">{variableCheck.unused.join(", ")}</span>
                      </p>
                    )}
                    {variableCheck.missing.length === 0 && variableCheck.unused.length === 0 && (
                      <p className="text-muted">Every variable has a value.</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {leaveDialog}
    </div>
  );
}
