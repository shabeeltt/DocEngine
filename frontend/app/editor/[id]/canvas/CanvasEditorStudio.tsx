"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Barcode,
  Circle,
  Download,
  ImageIcon,
  Loader2,
  Minus,
  Plus,
  QrCode,
  Square,
  Type,
  type LucideIcon,
} from "lucide-react";
import CanvasStage from "./CanvasStage";
import CanvasLayerList from "./CanvasLayerList";
import CanvasPropertiesPanel, { type LayerMove } from "./CanvasPropertiesPanel";
import CanvasTestDataPanel from "./CanvasTestDataPanel";
import { ColorField, panelLabel } from "./CanvasFields";
import SelectMenu from "../../../components/SelectMenu";
import ShortcutHelp from "../../../components/ShortcutHelp";
import { showToast } from "../../../components/Toaster";
import { createClient } from "../../../utils/supabase/client";
import { getErrorMessage } from "../../../utils/errorHelpers";
import { useLeaveConfirm } from "../../../utils/useLeaveConfirm";
import { useUndoHistory } from "../../../utils/undoHistory";
import { isModifier, isTyping } from "../../../utils/keyboard";
import { templateModelToSchemaJson } from "../../../utils/templateRecord";
import type { TemplateData, TemplateModel } from "../../../utils/templateTypes";
import { extractCanvasVariables, isElementShown } from "../../../utils/canvasCompiler";
import {
  CANVAS_ELEMENT_LABELS,
  CANVAS_ELEMENT_TYPES,
  CANVAS_LIMITS,
  canvasPageSize,
  createCanvasElement,
  type CanvasElement,
  type CanvasElementType,
} from "../../../utils/canvasTypes";
import {
  PIXELS_PER_MM,
  alignmentOffsets,
  clampRect,
  clampZoom,
  fitZoom,
  layerMoveTarget,
  rotatedBounds,
  roundMm,
  type AlignMode,
  type Rect,
} from "../../../utils/canvasGeometry";
import CanvasSelectionPanel from "./CanvasSelectionPanel";

const CANVAS_SHORTCUTS = [
  { keys: "Ctrl S", action: "Save" },
  { keys: "Ctrl Z", action: "Undo" },
  { keys: "Ctrl Shift Z", action: "Redo" },
  { keys: "Ctrl Enter", action: "Download PDF" },
  { keys: "Ctrl D", action: "Duplicate" },
  { keys: "Ctrl C / V", action: "Copy and paste" },
  { keys: "Ctrl A", action: "Select everything" },
  { keys: "Shift or Ctrl click", action: "Add to or remove from the selection" },
  { keys: "Drag on empty space", action: "Select with a box" },
  { keys: "Ctrl ] / [", action: "Bring forward, send backward" },
  { keys: "Ctrl Shift ] / [", action: "Bring to front, send to back" },
  { keys: "Double-click text", action: "Edit the text" },
  { keys: "Arrows", action: "Move 1 mm (Shift: 10 mm)" },
  { keys: "Delete", action: "Remove" },
  { keys: "Esc", action: "Deselect, or cancel a drag" },
  { keys: "Shift drag", action: "Move straight, or keep the ratio" },
  { keys: "Alt drag", action: "Resize from the centre" },
  { keys: "Ctrl drag", action: "Move without snapping" },
  { keys: "Ctrl scroll", action: "Zoom" },
  { keys: "Space drag", action: "Move around the page" },
  { keys: "+  -  0", action: "Zoom in, out, fit" },
  { keys: "?", action: "Show shortcuts" },
];

const ELEMENT_ICONS: Record<CanvasElementType, LucideIcon> = {
  text: Type,
  image: ImageIcon,
  rectangle: Square,
  ellipse: Circle,
  line: Minus,
  qr_code: QrCode,
  barcode: Barcode,
};

const ZOOM_STEP = 1.25;
// same as the pdf route's request limit
const MAX_REQUEST_CHARACTERS = 500_000;

interface CanvasEditorStudioProps {
  initialTemplate: TemplateModel & { id: string };
}

// text elements keep their default name until renamed, so the list shows what they say instead
function elementLabel(element: CanvasElement): string {
  if (element.type === "text" && element.name === CANVAS_ELEMENT_LABELS.text) {
    const words = element.content.replace(/\s+/g, " ").trim();
    return words || "Empty text";
  }
  return element.name.trim() || CANVAS_ELEMENT_LABELS[element.type];
}

// several unrenamed shapes of one kind get a number, counted from the back,
// so two rectangles read as "Rectangle 1" and "Rectangle 2" in the list
function numberedLabels(elements: CanvasElement[]): Map<string, string> {
  const labels = new Map<string, string>();
  const unnamed = (el: CanvasElement) => el.type !== "text" && (el.name.trim() === "" || el.name === CANVAS_ELEMENT_LABELS[el.type]);
  const totals = new Map<CanvasElementType, number>();
  elements.forEach((el) => unnamed(el) && totals.set(el.type, (totals.get(el.type) ?? 0) + 1));
  const seen = new Map<CanvasElementType, number>();
  elements.forEach((el) => {
    if (!unnamed(el) || (totals.get(el.type) ?? 0) < 2) return;
    const count = (seen.get(el.type) ?? 0) + 1;
    seen.set(el.type, count);
    labels.set(el.id, `${CANVAS_ELEMENT_LABELS[el.type]} ${count}`);
  });
  return labels;
}

// position and size kept inside the limits the server enforces, so saving never moves anything
function keepInLimits<T extends CanvasElement>(element: T): T {
  return { ...element, ...clampRect(element) };
}

function newElementId(): string {
  return `el_${crypto.randomUUID().slice(0, 8)}`;
}

export default function CanvasEditorStudio({ initialTemplate }: CanvasEditorStudioProps) {
  const history = useUndoHistory<TemplateModel & { id: string }>(initialTemplate);
  const template = history.value;
  const setTemplate = history.set;
  const elements = template.elements || [];
  // selected elements, in the order they were picked. one element shows its styling panel.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // the row under the mouse in the element list, outlined on the page so it is easy to find
  const [listHoveredId, setListHoveredId] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [sampleData, setSampleData] = useState<TemplateData>(initialTemplate.sampleData || {});
  const [panel, setPanel] = useState<"design" | "data">("design");
  // copied element for ctrl + v, kept only while the editor is open
  const clipboard = useRef<CanvasElement[]>([]);
  const { confirmLeave, leaveDialog } = useLeaveConfirm(hasUnsavedChanges, "Your changes to this design have not been saved.");

  // the editor fills the window: lock page scrolling while it is open (see globals.css)
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("full-screen-tool");
    return () => root.classList.remove("full-screen-tool");
  }, []);

  const page = canvasPageSize(template.pageSize, template.orientation);
  const background = template.background || "#FFFFFF";
  const selected = selectedIds.length === 1 ? elements.find((el) => el.id === selectedIds[0]) : undefined;
  // several selected elements, in stacking order
  const selectedElements = elements.filter((el) => selectedIds.includes(el.id));

  // zoom: null follows the window size (fit), a number is a fixed zoom the user picked
  const areaRef = useRef<HTMLElement>(null);
  const stageWrapRef = useRef<HTMLDivElement>(null);
  const [areaSize, setAreaSize] = useState({ width: 0, height: 0 });
  const [zoomSetting, setZoomSetting] = useState<number | null>(null);
  const zoom = zoomSetting ?? fitZoom(page, areaSize.width, areaSize.height);
  // a point on the page that should stay under the mouse after a ctrl + scroll zoom
  const zoomAnchor = useRef<{ mmX: number; mmY: number; clientX: number; clientY: number } | null>(null);

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const observer = new ResizeObserver(([entry]) =>
      setAreaSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    );
    observer.observe(area);
    return () => observer.disconnect();
  }, []);

  // after a zoom around the mouse, scroll so the same point of the page is under it again
  useLayoutEffect(() => {
    const anchor = zoomAnchor.current;
    const area = areaRef.current;
    const stage = stageWrapRef.current;
    if (!anchor || !area || !stage) return;
    zoomAnchor.current = null;
    const box = stage.getBoundingClientRect();
    area.scrollLeft += box.left + anchor.mmX * PIXELS_PER_MM * zoom - anchor.clientX;
    area.scrollTop += box.top + anchor.mmY * PIXELS_PER_MM * zoom - anchor.clientY;
  }, [zoom]);

  // ctrl or cmd + scroll zooms around the mouse. needs a non passive listener to stop the browser zooming the page.
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const stage = stageWrapRef.current;
      if (!stage) return;
      const box = stage.getBoundingClientRect();
      setZoomSetting((current) => {
        const from = current ?? zoom;
        const next = clampZoom(from * Math.exp(-e.deltaY * 0.0015));
        zoomAnchor.current = {
          mmX: (e.clientX - box.left) / (PIXELS_PER_MM * from),
          mmY: (e.clientY - box.top) / (PIXELS_PER_MM * from),
          clientX: e.clientX,
          clientY: e.clientY,
        };
        return next;
      });
    };
    area.addEventListener("wheel", handleWheel, { passive: false });
    return () => area.removeEventListener("wheel", handleWheel);
  }, [zoom]);

  // hold space and drag to move around a zoomed page
  const [spaceHeld, setSpaceHeld] = useState(false);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space" && !isTyping(e)) {
        e.preventDefault();
        setSpaceHeld(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceHeld(false);
    };
    const reset = () => setSpaceHeld(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
    };
  }, []);

  const handlePanStart = (event: React.PointerEvent) => {
    // space + left button, or the middle button
    if (!(spaceHeld && event.button === 0) && event.button !== 1) return;
    const area = areaRef.current;
    if (!area) return;
    event.preventDefault();
    event.stopPropagation();
    const start = { x: event.clientX, y: event.clientY, left: area.scrollLeft, top: area.scrollTop };
    const move = (e: PointerEvent) => {
      area.scrollLeft = start.left - (e.clientX - start.x);
      area.scrollTop = start.top - (e.clientY - start.y);
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  const zoomBy = (factor: number) => setZoomSetting(clampZoom(zoom * factor));

  // every change goes through the undo history. changes with the same group join into one step.
  const changeTemplate = (update: (previous: TemplateModel & { id: string }) => TemplateModel & { id: string }, group = "") => {
    setTemplate(update, group);
    setHasUnsavedChanges(true);
  };

  const setElements = (update: (previous: CanvasElement[]) => CanvasElement[], group = "") =>
    changeTemplate((prev) => ({ ...prev, elements: update(prev.elements || []) }), group);

  const updateElement = (id: string, patch: Partial<CanvasElement>, group = "") =>
    setElements((list) => list.map((el) => (el.id === id ? keepInLimits({ ...el, ...patch } as CanvasElement) : el)), group);

  const handleRectChange = (id: string, rect: Rect) => updateElement(id, rect);

  // new elements go in the middle of the page, stepped down a little if something already sits there
  const handleAddElement = (type: CanvasElementType) => {
    if (elements.length >= CANVAS_LIMITS.maxElements) {
      showToast(`A design can have up to ${CANVAS_LIMITS.maxElements} elements.`, { tone: "error" });
      return;
    }
    const element = createCanvasElement(type, newElementId());
    let x = roundMm((page.width - element.width) / 2);
    let y = roundMm((page.height - element.height) / 2);
    while (elements.some((el) => el.x === x && el.y === y)) {
      x += 5;
      y += 5;
    }
    setElements((list) => [...list, { ...element, x, y }]);
    setSelectedIds([element.id]);
  };

  // remove one or more elements, with an undo button in a toast instead of a confirm dialog
  const handleRemoveElements = (ids: string[]) => {
    const removed = elements.map((element, index) => ({ element, index })).filter(({ element }) => ids.includes(element.id));
    if (removed.length === 0) return;
    setElements((list) => list.filter((el) => !ids.includes(el.id)));
    setSelectedIds([]);
    const label = removed.length === 1 ? elementLabel(removed[0].element) : `${removed.length} elements`;
    showToast(`${label} removed`, {
      action: {
        label: "Undo",
        onClick: () => {
          setElements((list) => {
            const next = [...list];
            for (const { element, index } of removed) next.splice(Math.min(index, next.length), 0, element);
            return next;
          });
          setSelectedIds(removed.map(({ element }) => element.id));
        },
      },
    });
  };

  // copies sit on top of everything, a little down and right of the originals
  const copiesOf = (originals: CanvasElement[]) =>
    originals.map((original) =>
      keepInLimits({ ...structuredClone(original), id: newElementId(), x: roundMm(original.x + 5), y: roundMm(original.y + 5) })
    );

  const handleDuplicateElements = (ids: string[]) => {
    const originals = elements.filter((el) => ids.includes(el.id));
    if (originals.length === 0) return;
    if (elements.length + originals.length > CANVAS_LIMITS.maxElements) {
      showToast(`A design can have up to ${CANVAS_LIMITS.maxElements} elements.`, { tone: "error" });
      return;
    }
    const copies = copiesOf(originals);
    setElements((list) => [...list, ...copies]);
    setSelectedIds(copies.map((el) => el.id));
  };

  // move several elements by the same amount, as one undo step
  const handleMoveElements = (ids: string[], dx: number, dy: number, group = "") =>
    setElements(
      (list) => list.map((el) => (ids.includes(el.id) && !el.locked ? keepInLimits({ ...el, x: roundMm(el.x + dx), y: roundMm(el.y + dy) }) : el)),
      group
    );

  // line up the selected elements on their shared edge or centre
  const handleAlign = (mode: AlignMode) => {
    const movable = selectedElements.filter((el) => !el.locked);
    const offsets = alignmentOffsets(movable.map((el) => rotatedBounds(el, el.rotation)), mode);
    const byId = new Map(movable.map((el, i) => [el.id, offsets[i]]));
    setElements((list) =>
      list.map((el) => {
        const offset = byId.get(el.id);
        return offset ? keepInLimits({ ...el, x: roundMm(el.x + offset.dx), y: roundMm(el.y + offset.dy) }) : el;
      })
    );
  };

  // move the selected element up or down the stack. the end of the list is on top.
  const handleLayerMove = (id: string, move: LayerMove) => {
    setElements((list) => {
      const index = list.findIndex((el) => el.id === id);
      if (index === -1) return list;
      const target = layerMoveTarget(list, index, move);
      if (target === null || target === index) return list;
      const next = [...list];
      const [element] = next.splice(index, 1);
      next.splice(target, 0, element);
      return next;
    });
  };

  // bring an element that ended up off the page back to its centre
  const handleMoveOntoPage = (id: string) => {
    const element = elements.find((el) => el.id === id);
    if (!element) return;
    const bounds = rotatedBounds(element, element.rotation);
    updateElement(id, {
      x: roundMm(element.x + (page.width - bounds.width) / 2 - bounds.x),
      y: roundMm(element.y + (page.height - bounds.height) / 2 - bounds.y),
    });
  };

  const handleCopy = (ids: string[]) => {
    const copied = elements.filter((el) => ids.includes(el.id));
    if (copied.length > 0) clipboard.current = structuredClone(copied);
  };

  // paste on top of everything, a little down and right of what was copied
  const handlePaste = () => {
    const copied = clipboard.current;
    if (copied.length === 0) return;
    if (elements.length + copied.length > CANVAS_LIMITS.maxElements) {
      showToast(`A design can have up to ${CANVAS_LIMITS.maxElements} elements.`, { tone: "error" });
      return;
    }
    const pasted = copiesOf(copied);
    // pasting again steps further down and right
    clipboard.current = pasted;
    setElements((list) => [...list, ...pasted]);
    setSelectedIds(pasted.map((el) => el.id));
  };

  // double-click a text on the page: select it and put the cursor in its text field
  const handleEditText = (id: string) => {
    setSelectedIds([id]);
    setPanel("design");
    requestAnimationFrame(() => {
      const field = document.querySelector<HTMLTextAreaElement>("[data-text-content] textarea");
      if (!field) return;
      field.focus();
      field.setSelectionRange(field.value.length, field.value.length);
    });
  };

  const handleTestDataChange = (data: TemplateData) => {
    setSampleData(data);
    setHasUnsavedChanges(true);
  };

  const handleUndo = () => {
    if (!history.canUndo) return;
    history.undo();
    setHasUnsavedChanges(true);
  };

  const handleRedo = () => {
    if (!history.canRedo) return;
    history.redo();
    setHasUnsavedChanges(true);
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("templates")
        .update({
          name: template.name.trim() || "Untitled design",
          page_size: template.pageSize,
          orientation: template.orientation,
          schema_json: templateModelToSchemaJson(template),
          sample_data: sampleData,
          updated_at: new Date().toISOString(),
        })
        .eq("id", template.id)
        .select("id");
      if (error) throw error;
      if (!data || data.length === 0) throw new Error("not saved, try signing in again");
      setHasUnsavedChanges(false);
      showToast("Saved");
    } catch (err) {
      showToast(`Save failed: ${getErrorMessage(err, "Something went wrong.")}`, { tone: "error" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      const body = JSON.stringify({ template: { ...template, sampleData }, data: sampleData });
      // the server refuses bigger requests, say why before sending
      if (body.length > MAX_REQUEST_CHARACTERS) {
        throw new Error("This design is too large to print. Remove an uploaded image, or use an https link for it.");
      }
      const response = await fetch("/api/generate-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      if (!response.ok) {
        const errorJson = await response.json().catch(() => ({}));
        throw new Error(errorJson.details || errorJson.error || "Failed to generate PDF");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${template.name.toLowerCase().replace(/\s+/g, "-") || "design"}.pdf`;
      document.body.appendChild(link);
      link.click();
      URL.revokeObjectURL(url);
      document.body.removeChild(link);
    } catch (err) {
      showToast(getErrorMessage(err, "Could not render the PDF."), { tone: "error" });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // keyboard shortcuts. re-added on every render so they always see the latest state.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (isModifier(e) && key === "s") {
        e.preventDefault();
        handleSave();
        return;
      }
      if (isModifier(e) && key === "enter") {
        e.preventDefault();
        handleDownloadPdf();
        return;
      }
      // undo and redo always work on the design, also while a field has focus. the browser's own
      // undo inside a field does not know about the design. the field is left first, so it shows the restored value.
      if (isModifier(e) && (key === "z" || key === "y")) {
        e.preventDefault();
        if (isTyping(e)) (document.activeElement as HTMLElement | null)?.blur();
        if (key === "y" || e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (isTyping(e)) return;

      const hasSelection = selectedIds.length > 0;
      if (isModifier(e) && key === "a") {
        e.preventDefault();
        setSelectedIds(elements.map((el) => el.id));
      } else if (isModifier(e) && key === "d" && hasSelection) {
        e.preventDefault();
        handleDuplicateElements(selectedIds);
      } else if (isModifier(e) && key === "c" && hasSelection) {
        handleCopy(selectedIds);
      } else if (isModifier(e) && key === "v") {
        e.preventDefault();
        handlePaste();
      } else if (isModifier(e) && (e.code === "BracketRight" || e.code === "BracketLeft") && selected) {
        e.preventDefault();
        const up = e.code === "BracketRight";
        handleLayerMove(selected.id, e.shiftKey ? (up ? "front" : "back") : up ? "forward" : "backward");
      } else if ((key === "delete" || key === "backspace") && hasSelection) {
        e.preventDefault();
        handleRemoveElements(selectedIds);
      } else if (key === "escape") {
        setSelectedIds([]);
      } else if (key.startsWith("arrow") && hasSelection) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = key === "arrowleft" ? -step : key === "arrowright" ? step : 0;
        const dy = key === "arrowup" ? -step : key === "arrowdown" ? step : 0;
        // a burst of key presses is one undo step
        handleMoveElements(selectedIds, dx, dy, `nudge:${selectedIds.join(",")}`);
      } else if (!isModifier(e) && (key === "+" || key === "=")) {
        zoomBy(ZOOM_STEP);
      } else if (!isModifier(e) && key === "-") {
        zoomBy(1 / ZOOM_STEP);
      } else if (!isModifier(e) && key === "0") {
        setZoomSetting(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  // variables the design reads, plus any test value names, for {{ suggestions and "show only when"
  const designVariables = extractCanvasVariables(elements);
  const variableNames = Array.from(new Set([...designVariables, ...Object.keys(sampleData)]));
  const selectedIndex = selected ? elements.findIndex((el) => el.id === selected.id) : -1;
  const listLabels = numberedLabels(elements);
  const listLabel = (element: CanvasElement) => listLabels.get(element.id) ?? elementLabel(element);
  const panelTab = (active: boolean) =>
    `flex-1 text-xs font-medium border-b-2 -mb-px transition-colors cursor-pointer ${
      active ? "border-terracotta text-primary" : "border-transparent text-muted hover:text-primary"
    }`;

  const secondaryButton =
    "h-8 px-3 inline-flex items-center gap-1.5 border border-theme bg-surface hover:bg-surface-subtle text-primary text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50";
  const primaryButton =
    "h-8 px-3 inline-flex items-center gap-1.5 bg-nav-btn text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50";
  const iconButton =
    "w-7 h-7 inline-flex items-center justify-center rounded-md text-muted hover:text-primary hover:bg-surface-subtle transition-colors cursor-pointer disabled:opacity-40";
  const optionButton = (active: boolean) =>
    `flex-1 h-7 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
      active ? "border-muted bg-surface-subtle text-primary" : "border-theme bg-surface text-muted hover:text-primary"
    }`;
  const panelHeading = "h-10 px-3 border-b border-theme flex items-center shrink-0 text-xs font-medium text-primary";

  return (
    <div className="h-dvh w-full overflow-hidden bg-page flex flex-col select-none">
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
            onChange={(e) => changeTemplate((prev) => ({ ...prev, name: e.target.value }), "name")}
            placeholder="Untitled design"
            maxLength={120}
            className="h-8 px-2 -ml-2 text-sm font-semibold text-primary bg-transparent border border-transparent hover:border-theme focus:border-muted rounded-md outline-none w-40 sm:w-64 min-w-0"
            title="Rename design"
          />
          <span className="hidden md:inline text-xs text-muted whitespace-nowrap">
            {template.pageSize === "Letter" ? "Letter" : "A4"}, {template.orientation}
          </span>
          <div className="hidden md:flex items-center">
            <button type="button" onClick={() => zoomBy(1 / ZOOM_STEP)} className={iconButton} title="Zoom out (-)">
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoomSetting(zoomSetting === null ? 1 : null)}
              className="w-12 text-xs text-muted hover:text-primary cursor-pointer tabular-nums"
              title={zoomSetting === null ? "Show at 100%" : "Fit to screen (0)"}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" onClick={() => zoomBy(ZOOM_STEP)} className={iconButton} title="Zoom in (+)">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hasUnsavedChanges && <span className="hidden sm:inline text-xs text-muted">Unsaved changes</span>}
          <ShortcutHelp shortcuts={CANVAS_SHORTCUTS} />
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

      <p className="md:hidden px-4 py-2 text-xs text-muted border-b border-theme bg-surface">
        Open on a larger screen to edit this design. This is a read-only preview.
      </p>

      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* left panel: add elements, and the list of elements from top to bottom */}
        <aside className="hidden md:flex w-52 lg:w-60 border-r border-theme bg-surface flex-col shrink-0 h-full overflow-hidden">
          <div className={panelHeading}>Add</div>
          <div className="p-2 grid grid-cols-2 gap-1 border-b border-theme">
            {CANVAS_ELEMENT_TYPES.map((type) => {
              const Icon = ELEMENT_ICONS[type];
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleAddElement(type)}
                  className="h-7 px-2 flex items-center gap-1.5 border border-theme bg-surface hover:bg-surface-subtle rounded-md text-primary text-[11px] cursor-pointer transition-colors"
                >
                  <Icon className="w-3.5 h-3.5 text-muted shrink-0" />
                  <span className="truncate">{CANVAS_ELEMENT_LABELS[type]}</span>
                </button>
              );
            })}
          </div>
          <div className={panelHeading}>
            Elements <span className="ml-1.5 text-muted">{elements.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto px-2 min-h-0">
            {elements.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted">Add an element to start.</p>
            ) : (
              <CanvasLayerList
                elements={elements}
                selectedIds={selectedIds}
                onSelect={(id, additive) =>
                  setSelectedIds((current) =>
                    additive ? (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]) : [id]
                  )
                }
                labelOf={listLabel}
                onHover={setListHoveredId}
                iconOf={ELEMENT_ICONS}
                isHidden={(element) => !isElementShown(element, sampleData)}
              />
            )}
          </div>
        </aside>

        {/* the page. space + drag or the middle button moves around it */}
        <main
          ref={areaRef}
          onPointerDownCapture={handlePanStart}
          className={`flex-1 overflow-auto bg-page min-h-0 ${spaceHeld ? "cursor-grab active:cursor-grabbing" : ""}`}
        >
          <div className="min-w-full min-h-full w-max h-max flex items-center justify-center p-12">
            <div ref={stageWrapRef} className={spaceHeld ? "pointer-events-none" : ""}>
              <CanvasStage
                elements={elements}
                page={page}
                background={background}
                zoom={zoom}
                data={sampleData}
                selectedIds={selectedIds}
                outlinedId={listHoveredId}
                onSelect={setSelectedIds}
                onRectChange={handleRectChange}
                onMove={handleMoveElements}
                surfaceRef={areaRef}
                onEditText={handleEditText}
              />
            </div>
          </div>
        </main>

        {/* right panel: design (the selected element, or the page when nothing is selected) and test data */}
        <aside className="hidden md:flex w-60 lg:w-64 border-l border-theme bg-surface flex-col shrink-0 h-full overflow-hidden min-w-0">
          <div className="h-10 px-3 border-b border-theme flex items-stretch shrink-0">
            <button type="button" onClick={() => setPanel("design")} className={panelTab(panel === "design")}>
              Design
            </button>
            <button type="button" onClick={() => setPanel("data")} className={panelTab(panel === "data")}>
              Test data{designVariables.length > 0 && <span className="ml-1 text-muted">{designVariables.length}</span>}
            </button>
          </div>
          <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0">
            {panel === "data" ? (
              <CanvasTestDataPanel variables={designVariables} data={sampleData} onChange={handleTestDataChange} />
            ) : selectedIds.length > 1 ? (
              <CanvasSelectionPanel
                count={selectedElements.length}
                lockedCount={selectedElements.filter((el) => el.locked).length}
                onAlign={handleAlign}
                onDuplicate={() => handleDuplicateElements(selectedIds)}
                onRemove={() => handleRemoveElements(selectedIds)}
              />
            ) : selected ? (
              <CanvasPropertiesPanel
                key={selected.id}
                element={selected}
                onChange={(patch, group) => updateElement(selected.id, patch, group)}
                onLayerMove={(move) => handleLayerMove(selected.id, move)}
                canMove={{
                  up: layerMoveTarget(elements, selectedIndex, "forward") !== null,
                  down: layerMoveTarget(elements, selectedIndex, "backward") !== null,
                }}
                variables={variableNames}
                page={page}
                onMoveOntoPage={() => handleMoveOntoPage(selected.id)}
                uploadedImageSize={elements
                  .filter((el) => el.id !== selected.id && el.type === "image" && el.src.startsWith("data:"))
                  .reduce((total, el) => total + (el.type === "image" ? el.src.length : 0), 0)}
              />
            ) : (
              <div className="p-3 space-y-3">
                <div className="space-y-1.5">
                  <div className={panelLabel}>Page size</div>
                  <SelectMenu
                    label="Page size"
                    size="small"
                    value={template.pageSize}
                    onChange={(value) => changeTemplate((prev) => ({ ...prev, pageSize: value === "Letter" ? "Letter" : "A4" }))}
                    options={[
                      { value: "A4", label: "A4 (210 × 297 mm)" },
                      { value: "Letter", label: "Letter (216 × 279 mm)" },
                    ]}
                    className="w-full"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className={panelLabel}>Orientation</div>
                  <div className="flex gap-1.5">
                    {(["portrait", "landscape"] as const).map((orientation) => (
                      <button
                        key={orientation}
                        type="button"
                        onClick={() => changeTemplate((prev) => ({ ...prev, orientation }))}
                        className={optionButton(template.orientation === orientation)}
                      >
                        {orientation === "portrait" ? "Portrait" : "Landscape"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className={panelLabel}>Background</div>
                  <ColorField
                    label="Page background"
                    value={background}
                    onChange={(value) => changeTemplate((prev) => ({ ...prev, background: value }), "background")}
                  />
                </div>
                <p className="text-[11px] text-muted leading-relaxed">
                  Click an element to style it. Drag to move, use the handles to resize, double-click text to edit it.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
      {leaveDialog}
    </div>
  );
}
