"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import CanvasElementView from "../../../components/CanvasElementView";
import type { CanvasElement } from "../../../utils/canvasTypes";
import type { TemplateData } from "../../../utils/templateTypes";
import {
  PIXELS_PER_MM,
  RESIZE_HANDLES,
  backgroundIds,
  collectSnapLines,
  rectFromPoints,
  rectHolds,
  rectsTouch,
  resizeRect,
  rotatedBounds,
  roundRect,
  snapMove,
  snapResize,
  unionRect,
  type Guide,
  type Rect,
  type ResizeHandle,
  type SnapLines,
} from "../../../utils/canvasGeometry";

interface CanvasStageProps {
  elements: CanvasElement[];
  page: { width: number; height: number };
  background: string;
  zoom: number;
  data: TemplateData;
  selectedIds: string[];
  // an element pointed at in the element list, shown with a tinted box even when selected
  outlinedId?: string | null;
  onSelect: (ids: string[]) => void;
  // called once when a resize ends (one element)
  onRectChange: (id: string, rect: Rect) => void;
  // called once when a move ends, for one or more elements
  onMove: (ids: string[], dx: number, dy: number) => void;
  // double-click on a text element
  onEditText: (id: string) => void;
  // the grey area around the page: a drag that starts there draws a selection box too
  surfaceRef: React.RefObject<HTMLElement | null>;
}

type Interaction =
  | {
      kind: "move";
      ids: string[];
      pointerX: number;
      pointerY: number;
      // the box around everything being moved, used for snapping
      startBounds: Rect;
      lines: SnapLines;
      // a press only becomes a move after the mouse travels a few pixels, so a click just selects
      started: boolean;
      // what a click without a drag selects, when it differs from what would be moved.
      // this keeps a text on top of a selected background box clickable.
      clickSelects?: string[];
    }
  | {
      kind: "resize";
      id: string;
      handle: ResizeHandle;
      pointerX: number;
      pointerY: number;
      startRect: Rect;
      rotation: number;
      lines: SnapLines;
      started: boolean;
    }
  | {
      kind: "marquee";
      // page millimetres where the drag started
      startX: number;
      startY: number;
      pointerX: number;
      pointerY: number;
      // shift or ctrl adds to the current selection instead of replacing it
      baseIds: string[];
      started: boolean;
      // what a click without a drag selects, when the press was on a background shape
      clickSelects?: string[];
    };

type Draft =
  | { kind: "move"; ids: string[]; dx: number; dy: number }
  | { kind: "resize"; id: string; rect: Rect }
  | { kind: "marquee"; rect: Rect; ids: string[] };

// snap when an edge comes within this many screen pixels of a line
const SNAP_PIXELS = 6;
const DRAG_START_PIXELS = 3;
const ACCENT = "#D98F56";

const HANDLE_POSITION: Record<ResizeHandle, { left: string; top: string; cursor: string }> = {
  nw: { left: "0%", top: "0%", cursor: "nwse-resize" },
  n: { left: "50%", top: "0%", cursor: "ns-resize" },
  ne: { left: "100%", top: "0%", cursor: "nesw-resize" },
  e: { left: "100%", top: "50%", cursor: "ew-resize" },
  se: { left: "100%", top: "100%", cursor: "nwse-resize" },
  s: { left: "50%", top: "100%", cursor: "ns-resize" },
  sw: { left: "0%", top: "100%", cursor: "nesw-resize" },
  w: { left: "0%", top: "50%", cursor: "ew-resize" },
};

function sameGuides(a: Guide[], b: Guide[]): boolean {
  return a.length === b.length && a.every((g, i) => g.orientation === b[i].orientation && g.position === b[i].position);
}

function formatMm(value: number): string {
  return String(Math.round(value * 10) / 10);
}

const boundsOf = (element: CanvasElement) => rotatedBounds(element, element.rotation);

// the page with its elements, plus a screen-sized layer on top for selection boxes, handles and guides
export default function CanvasStage({
  elements,
  page,
  background,
  zoom,
  data,
  selectedIds,
  outlinedId,
  onSelect,
  onRectChange,
  onMove,
  onEditText,
  surfaceRef,
}: CanvasStageProps) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const interaction = useRef<Interaction | null>(null);
  const stopInteraction = useRef<(() => void) | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  // the last press, to spot a double-click. the browser's dblclick misses it when the
  // selection box appears under the mouse between the two clicks.
  const lastPress = useRef({ id: "", time: 0, x: 0, y: 0 });

  const scale = PIXELS_PER_MM * zoom;
  const toPixels = (mm: number) => mm * scale;
  const byId = new Map(elements.map((el) => [el.id, el]));
  const selected = selectedIds.map((id) => byId.get(id)).filter((el): el is CanvasElement => Boolean(el));
  const backgrounds = useMemo(() => backgroundIds(elements), [elements]);

  // drop the drag listeners if the stage goes away mid drag
  useEffect(() => () => stopInteraction.current?.(), []);

  // screen point to page millimetres
  const toPage = (clientX: number, clientY: number) => {
    const box = pageRef.current?.getBoundingClientRect();
    return box ? { x: (clientX - box.left) / scale, y: (clientY - box.top) / scale } : { x: 0, y: 0 };
  };

  const snapLinesExcept = (ids: string[]) =>
    collectSnapLines(page, elements.filter((el) => !ids.includes(el.id)).map(boundsOf));

  const startInteraction = (start: { clientX: number; clientY: number }, next: Interaction) => {
    interaction.current = next;
    let latest = { x: start.clientX, y: start.clientY, shift: false, alt: false, noSnap: false };
    let frame = 0;
    let current: Draft | null = null;

    // work out the new state for the latest mouse position, at most once per screen frame
    const apply = () => {
      frame = 0;
      const active = interaction.current;
      if (!active) return;
      const dxPixels = latest.x - active.pointerX;
      const dyPixels = latest.y - active.pointerY;
      if (!active.started) {
        if (Math.hypot(dxPixels, dyPixels) < DRAG_START_PIXELS) return;
        active.started = true;
      }
      const threshold = SNAP_PIXELS / scale;
      let dx = dxPixels / scale;
      let dy = dyPixels / scale;
      let nextGuides: Guide[] = [];

      if (active.kind === "move") {
        // shift keeps the move straight across or straight down, and only snaps along that line
        let lockedAxis: "x" | "y" | null = null;
        if (latest.shift) {
          if (Math.abs(dx) > Math.abs(dy)) {
            dy = 0;
            lockedAxis = "y";
          } else {
            dx = 0;
            lockedAxis = "x";
          }
        }
        if (!latest.noSnap) {
          const moved = { ...active.startBounds, x: active.startBounds.x + dx, y: active.startBounds.y + dy };
          const snapped = snapMove(moved, active.lines, threshold);
          if (lockedAxis !== "x") dx += snapped.x - moved.x;
          if (lockedAxis !== "y") dy += snapped.y - moved.y;
          nextGuides = snapped.guides.filter(
            (g) => !(lockedAxis === "x" && g.orientation === "vertical") && !(lockedAxis === "y" && g.orientation === "horizontal")
          );
        }
        current = { kind: "move", ids: active.ids, dx, dy };
      } else if (active.kind === "resize") {
        let rect = resizeRect(active.startRect, active.rotation, active.handle, dx, dy, {
          keepRatio: latest.shift,
          fromCenter: latest.alt,
        });
        if (!latest.noSnap && !latest.shift && !latest.alt && active.rotation === 0) {
          const snapped = snapResize(rect, active.handle, active.lines, threshold);
          rect = snapped.rect;
          nextGuides = snapped.guides;
        }
        current = { kind: "resize", id: active.id, rect };
      } else {
        const point = toPage(latest.x, latest.y);
        const rect = rectFromPoints(active.startX, active.startY, point.x, point.y);
        // background shapes (a frame, a card) are only picked when the box covers them fully,
        // so a box drawn on top of a frame selects what is on the frame
        const touched = elements
          .filter((el) => !el.locked && (backgrounds.has(el.id) ? rectHolds(rect, boundsOf(el), 0) : rectsTouch(rect, boundsOf(el))))
          .map((el) => el.id);
        current = { kind: "marquee", rect, ids: Array.from(new Set([...active.baseIds, ...touched])) };
      }

      setDraft(current);
      setGuides((previous) => (sameGuides(previous, nextGuides) ? previous : nextGuides));
    };

    const handleMove = (e: PointerEvent) => {
      latest = { x: e.clientX, y: e.clientY, shift: e.shiftKey, alt: e.altKey, noSnap: e.ctrlKey || e.metaKey };
      if (!frame) frame = requestAnimationFrame(apply);
    };

    const finish = (commit: boolean) => {
      if (frame) cancelAnimationFrame(frame);
      const active = interaction.current;
      if (commit && active?.started) {
        apply();
        if (current?.kind === "move" && (current.dx !== 0 || current.dy !== 0)) onMove(current.ids, current.dx, current.dy);
        if (current?.kind === "resize") onRectChange(current.id, roundRect(current.rect));
        if (current?.kind === "marquee") onSelect(current.ids);
      } else if (commit && active?.kind === "move" && active.clickSelects) {
        onSelect(active.clickSelects);
      } else if (commit && active?.kind === "marquee" && !active.started) {
        // a plain click on an empty spot clears the selection, unless shift or ctrl was held.
        // a click on a background shape selects it.
        onSelect(active.clickSelects ?? active.baseIds);
      }
      interaction.current = null;
      setDraft(null);
      setGuides([]);
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      window.removeEventListener("keydown", handleKey, true);
      window.removeEventListener("blur", handleCancel);
      stopInteraction.current = null;
    };
    const handleUp = () => finish(true);
    const handleCancel = () => finish(false);
    // escape puts everything back where it was
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        finish(false);
      }
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("keydown", handleKey, true);
    window.addEventListener("blur", handleCancel);
    stopInteraction.current = () => finish(false);
  };

  // the topmost element under the mouse, looking through the selection boxes.
  // locked elements ignore the mouse (pointer-events none), so they are skipped here too.
  const elementUnder = (clientX: number, clientY: number): string | null => {
    const pageElement = pageRef.current;
    if (!pageElement) return null;
    for (const node of document.elementsFromPoint(clientX, clientY)) {
      const hit = (node as HTMLElement).closest<HTMLElement>("[data-element-id]");
      if (hit && pageElement.contains(hit)) return hit.dataset.elementId || null;
    }
    return null;
  };

  const startMove = (start: { clientX: number; clientY: number }, ids: string[], clickSelects?: string[]) => {
    const movable = ids.filter((id) => !byId.get(id)?.locked);
    const bounds = unionRect(movable.map((id) => boundsOf(byId.get(id) as CanvasElement)));
    if (!bounds) {
      if (clickSelects) onSelect(clickSelects);
      return;
    }
    startInteraction(start, {
      kind: "move",
      ids: movable,
      pointerX: start.clientX,
      pointerY: start.clientY,
      startBounds: bounds,
      lines: snapLinesExcept(movable),
      started: false,
      clickSelects,
    });
  };

  const startMarquee = (start: { clientX: number; clientY: number }, additive: boolean, clickSelects?: string[]) => {
    const point = toPage(start.clientX, start.clientY);
    startInteraction(start, {
      kind: "marquee",
      startX: point.x,
      startY: point.y,
      pointerX: start.clientX,
      pointerY: start.clientY,
      baseIds: additive ? selectedIds : [],
      started: false,
      clickSelects,
    });
  };

  const handlePointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0 || interaction.current) return;
    const target = event.target as HTMLElement;
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;

    // resize handles only show for one selected element
    const handleTarget = target.closest<HTMLElement>("[data-resize-handle]");
    if (handleTarget && selected.length === 1) {
      const element = selected[0];
      event.preventDefault();
      startInteraction(event, {
        kind: "resize",
        id: element.id,
        handle: handleTarget.dataset.resizeHandle as ResizeHandle,
        pointerX: event.clientX,
        pointerY: event.clientY,
        startRect: { x: element.x, y: element.y, width: element.width, height: element.height },
        rotation: element.rotation,
        lines: snapLinesExcept([element.id]),
        started: false,
      });
      return;
    }

    const underId = elementUnder(event.clientX, event.clientY);
    event.preventDefault();

    // shift or ctrl + click adds or removes one element, then a drag moves the whole selection
    if (additive) {
      if (!underId) {
        startMarquee(event, true);
        return;
      }
      const next = selectedIds.includes(underId) ? selectedIds.filter((id) => id !== underId) : [...selectedIds, underId];
      // on a background shape that is not selected yet, a drag adds a selection box, a click adds the shape
      if (backgrounds.has(underId) && !selectedIds.includes(underId)) {
        startMarquee(event, true, next);
        return;
      }
      onSelect(next);
      if (next.includes(underId)) startMove(event, next);
      return;
    }

    // double-click on a text opens it for editing
    const now = event.timeStamp;
    const previous = lastPress.current;
    const isDoubleClick =
      underId !== null &&
      previous.id === underId &&
      now - previous.time < 400 &&
      Math.hypot(event.clientX - previous.x, event.clientY - previous.y) < 6;
    lastPress.current = { id: underId || "", time: isDoubleClick ? 0 : now, x: event.clientX, y: event.clientY };
    if (isDoubleClick && byId.get(underId as string)?.type === "text") {
      onSelect([underId as string]);
      onEditText(underId as string);
      return;
    }

    // a press inside the selection box drags the whole selection, even where another element is on top.
    // a click there without a drag selects just the element under the mouse.
    if (target.closest("[data-selection-box]") && selected.length > 0) {
      const clickSelects = underId ? [underId] : selected.length > 1 ? selectedIds : undefined;
      const differs = clickSelects && (clickSelects.length !== selectedIds.length || clickSelects[0] !== selectedIds[0]);
      startMove(event, selectedIds, differs ? clickSelects : undefined);
      return;
    }

    // a background shape (a frame with things on it) is selected by a click, but a drag on it draws
    // a selection box, so the things on it can be picked. once selected, a drag moves it.
    if (underId && backgrounds.has(underId)) {
      startMarquee(event, false, [underId]);
      return;
    }

    if (underId) {
      onSelect([underId]);
      startMove(event, [underId]);
      return;
    }

    startMarquee(event, false);
  };

  // the surface listener below is added once, so it reads the latest version through a ref
  const startMarqueeRef = useRef(startMarquee);
  useEffect(() => {
    startMarqueeRef.current = startMarquee;
  });

  // a drag that starts on the grey area around the page also draws a selection box
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    const handleSurfaceDown = (event: PointerEvent) => {
      if (event.button !== 0 || event.defaultPrevented || interaction.current) return;
      if (stageRef.current?.contains(event.target as Node)) return;
      event.preventDefault();
      startMarqueeRef.current(event, event.shiftKey || event.ctrlKey || event.metaKey);
    };
    surface.addEventListener("pointerdown", handleSurfaceDown);
    return () => surface.removeEventListener("pointerdown", handleSurfaceDown);
  }, [surfaceRef]);

  // hover follows the element under the mouse, also inside the selection box
  const handlePointerMove = (event: React.PointerEvent) => {
    if (interaction.current) return;
    const id = elementUnder(event.clientX, event.clientY);
    if (id !== hoveredId) setHoveredId(id);
  };

  // elements as drawn right now, with an ongoing move or resize applied
  const shown = (element: CanvasElement): CanvasElement => {
    if (draft?.kind === "move" && draft.ids.includes(element.id)) return { ...element, x: element.x + draft.dx, y: element.y + draft.dy };
    if (draft?.kind === "resize" && draft.id === element.id) return { ...element, ...draft.rect };
    return element;
  };

  const highlightedIds = draft?.kind === "marquee" ? draft.ids : selectedIds;
  const highlighted = highlightedIds.map((id) => byId.get(id)).filter((el): el is CanvasElement => Boolean(el)).map(shown);
  const single = highlighted.length === 1 ? highlighted[0] : null;
  const groupBox = highlighted.length > 1 ? unionRect(highlighted.map(boundsOf)) : null;
  const hovered = !draft && hoveredId && !selectedIds.includes(hoveredId) ? byId.get(hoveredId) : undefined;
  const outlined = !draft && outlinedId ? byId.get(outlinedId) : undefined;

  const overlayBox = (rect: Rect, rotation = 0) => ({
    left: toPixels(rect.x),
    top: toPixels(rect.y),
    width: toPixels(rect.width),
    height: toPixels(rect.height),
    transform: rotation ? `rotate(${rotation}deg)` : undefined,
  });

  // side handles are hidden on tiny boxes so the corners stay easy to grab
  const smallBox = single ? toPixels(single.width) < 24 || toPixels(single.height) < 24 : false;
  const sizeLabel = (rect: Rect) => (
    <div className="absolute left-1/2 top-full mt-1.5 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#D98F56] text-white text-[10px] font-medium tabular-nums whitespace-nowrap">
      {formatMm(rect.width)} × {formatMm(rect.height)}
    </div>
  );

  return (
    <div
      ref={stageRef}
      className="relative shrink-0 touch-none"
      style={{ width: toPixels(page.width), height: toPixels(page.height) }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setHoveredId(null)}
    >
      {/* the page in real millimetres, scaled to the zoom */}
      <div
        data-canvas-page
        ref={pageRef}
        className="absolute left-0 top-0 origin-top-left overflow-hidden ring-1 ring-black/10 shadow-sm"
        style={{ width: `${page.width}mm`, height: `${page.height}mm`, background, transform: `scale(${zoom})` }}
      >
        {elements.map((element) => (
          <CanvasElementView key={element.id} element={shown(element)} data={data} />
        ))}
      </div>

      {/* screen-sized layer: lines and handles keep the same size at every zoom */}
      <div className="absolute inset-0 pointer-events-none">
        {guides.map((guide) =>
          guide.orientation === "vertical" ? (
            <div key={`v${guide.position}`} className="absolute top-0 bottom-0 w-px bg-[#E5484D]" style={{ left: toPixels(guide.position) }} />
          ) : (
            <div key={`h${guide.position}`} className="absolute left-0 right-0 h-px bg-[#E5484D]" style={{ top: toPixels(guide.position) }} />
          )
        )}

        {hovered && <div className="absolute outline outline-1 outline-[#D98F56]/70" style={overlayBox(hovered, hovered.rotation)} />}
        {outlined && (
          <div
            data-list-outline
            className="absolute outline outline-2 outline-[#D98F56] bg-[#D98F56]/15"
            style={overlayBox(outlined, outlined.rotation)}
          />
        )}

        {/* one element: box with resize handles */}
        {single && (
          <div
            data-selection-box
            className={`absolute outline outline-1 outline-[#D98F56] ${single.locked || draft?.kind === "marquee" ? "" : "pointer-events-auto cursor-move"}`}
            style={overlayBox(single, single.rotation)}
          >
            {!single.locked &&
              draft?.kind !== "marquee" &&
              RESIZE_HANDLES.filter((handle) => !smallBox || handle.length === 2).map((handle) => (
                <div
                  key={handle}
                  data-resize-handle={handle}
                  className="absolute w-2 h-2 -ml-1 -mt-1 bg-white border border-[#D98F56] rounded-[1px]"
                  style={{ left: HANDLE_POSITION[handle].left, top: HANDLE_POSITION[handle].top, cursor: HANDLE_POSITION[handle].cursor }}
                />
              ))}
            {(draft?.kind === "move" || draft?.kind === "resize") && sizeLabel(single)}
          </div>
        )}

        {/* several elements: a thin outline on each, and one box around all of them to drag */}
        {groupBox && (
          <>
            {highlighted.map((element) => (
              <div key={element.id} className="absolute outline outline-1 outline-[#D98F56]/60" style={overlayBox(element, element.rotation)} />
            ))}
            <div
              data-selection-box
              className={`absolute outline outline-1 outline-dashed outline-[#D98F56] ${draft?.kind === "marquee" ? "" : "pointer-events-auto cursor-move"}`}
              style={overlayBox(groupBox)}
            >
              {draft?.kind === "move" && sizeLabel(groupBox)}
            </div>
          </>
        )}

        {draft?.kind === "marquee" && (
          <div
            className="absolute border border-[#D98F56] bg-[#D98F56]/10"
            style={{ ...overlayBox(draft.rect), borderColor: ACCENT }}
          />
        )}
      </div>
    </div>
  );
}
