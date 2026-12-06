// geometry for the canvas editor: snapping, resizing (also for rotated elements) and screen to page units.
// everything here is in millimetres unless the name says pixels.

import { CANVAS_LIMITS, type CanvasElement } from "./canvasTypes";

// css pixels in one millimetre (css defines 1in = 96px = 25.4mm)
export const PIXELS_PER_MM = 96 / 25.4;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type ResizeHandle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export const RESIZE_HANDLES: ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

// x positions of vertical lines and y positions of horizontal lines that elements snap to
export interface SnapLines {
  vertical: number[];
  horizontal: number[];
}

export interface Guide {
  orientation: "vertical" | "horizontal";
  position: number;
}

export const MIN_ELEMENT_SIZE = 1;

// two decimals is a hundredth of a millimetre, enough for print and keeps saved numbers short
export function roundMm(value: number): number {
  return Math.round(value * 100) / 100;
}

function rotate(x: number, y: number, degrees: number): [number, number] {
  if (!degrees) return [x, y];
  const r = (degrees * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  return [x * cos - y * sin, x * sin + y * cos];
}

// the upright box around a rotated element
export function rotatedBounds(rect: Rect, rotation: number): Rect {
  if (!rotation) return rect;
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const corners = [
    [-rect.width / 2, -rect.height / 2],
    [rect.width / 2, -rect.height / 2],
    [rect.width / 2, rect.height / 2],
    [-rect.width / 2, rect.height / 2],
  ].map(([x, y]) => rotate(x, y, rotation));
  const xs = corners.map(([x]) => cx + x);
  const ys = corners.map(([, y]) => cy + y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return { x: minX, y: minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
}

// page edges and centre, plus the edges and centres of the other elements
export function collectSnapLines(page: { width: number; height: number }, others: Rect[]): SnapLines {
  const vertical = [0, page.width / 2, page.width];
  const horizontal = [0, page.height / 2, page.height];
  for (const r of others) {
    vertical.push(r.x, r.x + r.width / 2, r.x + r.width);
    horizontal.push(r.y, r.y + r.height / 2, r.y + r.height);
  }
  return { vertical, horizontal };
}

// the smallest move that puts one of the edges on a line, if it is within the threshold
function nearestSnap(edges: number[], lines: number[], threshold: number): number | null {
  let best: number | null = null;
  for (const edge of edges) {
    for (const line of lines) {
      const offset = line - edge;
      if (Math.abs(offset) <= threshold && (best === null || Math.abs(offset) < Math.abs(best))) best = offset;
    }
  }
  return best;
}

// every line that one of the edges now sits on, drawn as a guide
function matchingGuides(edges: number[], lines: number[], orientation: Guide["orientation"]): Guide[] {
  const found = new Set<number>();
  for (const edge of edges) {
    for (const line of lines) {
      if (Math.abs(line - edge) < 0.001) found.add(roundMm(line));
    }
  }
  return Array.from(found).map((position) => ({ orientation, position }));
}

// move a box so its edges or centre land on nearby lines
export function snapMove(rect: Rect, lines: SnapLines, threshold: number): { x: number; y: number; guides: Guide[] } {
  const xEdges = [rect.x, rect.x + rect.width / 2, rect.x + rect.width];
  const yEdges = [rect.y, rect.y + rect.height / 2, rect.y + rect.height];
  const dx = nearestSnap(xEdges, lines.vertical, threshold) ?? 0;
  const dy = nearestSnap(yEdges, lines.horizontal, threshold) ?? 0;
  const x = rect.x + dx;
  const y = rect.y + dy;
  return {
    x,
    y,
    guides: [
      ...matchingGuides([x, x + rect.width / 2, x + rect.width], lines.vertical, "vertical"),
      ...matchingGuides([y, y + rect.height / 2, y + rect.height], lines.horizontal, "horizontal"),
    ],
  };
}

export interface ResizeOptions {
  // shift: keep the width to height ratio
  keepRatio?: boolean;
  // alt: grow from the centre instead of the opposite edge
  fromCenter?: boolean;
}

// new box after dragging a handle by dx, dy (page millimetres).
// works in the element's own rotated axes, then moves it so the opposite side stays where it was.
export function resizeRect(start: Rect, rotation: number, handle: ResizeHandle, dx: number, dy: number, options: ResizeOptions = {}): Rect {
  const [ldx, ldy] = rotate(dx, dy, -rotation);
  const w0 = start.width;
  const h0 = start.height;
  const east = handle.includes("e");
  const west = handle.includes("w");
  const north = handle.includes("n");
  const south = handle.includes("s");

  // the element's own box, from its top left corner
  let left = 0;
  let top = 0;
  let right = w0;
  let bottom = h0;
  if (east) right += ldx;
  if (west) left += ldx;
  if (south) bottom += ldy;
  if (north) top += ldy;
  if (options.fromCenter) {
    if (east) left -= ldx;
    if (west) right -= ldx;
    if (south) top -= ldy;
    if (north) bottom -= ldy;
  }

  let width = Math.max(MIN_ELEMENT_SIZE, right - left);
  let height = Math.max(MIN_ELEMENT_SIZE, bottom - top);

  if (options.keepRatio && w0 > 0 && h0 > 0) {
    const ratio = w0 / h0;
    const horizontalOnly = (east || west) && !(north || south);
    const verticalOnly = (north || south) && !(east || west);
    if (horizontalOnly) height = width / ratio;
    else if (verticalOnly) width = height * ratio;
    else {
      const scale = Math.max(width / w0, height / h0);
      width = w0 * scale;
      height = h0 * scale;
    }
    if (width < MIN_ELEMENT_SIZE || height < MIN_ELEMENT_SIZE) {
      const grow = Math.max(MIN_ELEMENT_SIZE / width, MIN_ELEMENT_SIZE / height);
      width *= grow;
      height *= grow;
    }
  }

  // place the box against the side that is not being dragged (or around the centre)
  let centerX: number;
  let centerY: number;
  if (options.fromCenter) {
    centerX = w0 / 2;
    centerY = h0 / 2;
  } else {
    centerX = west ? w0 - width / 2 : east ? width / 2 : w0 / 2;
    centerY = north ? h0 - height / 2 : south ? height / 2 : h0 / 2;
    // side handles with keep ratio grow evenly on the other axis
    if (options.keepRatio && !(east || west)) centerX = w0 / 2;
    if (options.keepRatio && !(north || south)) centerY = h0 / 2;
  }

  const [shiftX, shiftY] = rotate(centerX - w0 / 2, centerY - h0 / 2, rotation);
  const newCenterX = start.x + w0 / 2 + shiftX;
  const newCenterY = start.y + h0 / 2 + shiftY;
  return { x: newCenterX - width / 2, y: newCenterY - height / 2, width, height };
}

// pull the dragged edges of an upright box onto nearby lines
export function snapResize(rect: Rect, handle: ResizeHandle, lines: SnapLines, threshold: number): { rect: Rect; guides: Guide[] } {
  let { x, y, width, height } = rect;
  const guides: Guide[] = [];

  if (handle.includes("e")) {
    const offset = nearestSnap([x + width], lines.vertical, threshold);
    if (offset !== null) width = Math.max(MIN_ELEMENT_SIZE, width + offset);
  } else if (handle.includes("w")) {
    const offset = nearestSnap([x], lines.vertical, threshold);
    if (offset !== null && width - offset >= MIN_ELEMENT_SIZE) {
      x += offset;
      width -= offset;
    }
  }
  if (handle.includes("s")) {
    const offset = nearestSnap([y + height], lines.horizontal, threshold);
    if (offset !== null) height = Math.max(MIN_ELEMENT_SIZE, height + offset);
  } else if (handle.includes("n")) {
    const offset = nearestSnap([y], lines.horizontal, threshold);
    if (offset !== null && height - offset >= MIN_ELEMENT_SIZE) {
      y += offset;
      height -= offset;
    }
  }

  const movingX = handle.includes("e") ? [x + width] : handle.includes("w") ? [x] : [];
  const movingY = handle.includes("s") ? [y + height] : handle.includes("n") ? [y] : [];
  guides.push(...matchingGuides(movingX, lines.vertical, "vertical"), ...matchingGuides(movingY, lines.horizontal, "horizontal"));
  return { rect: { x, y, width, height }, guides };
}

export function roundRect(rect: Rect): Rect {
  return { x: roundMm(rect.x), y: roundMm(rect.y), width: roundMm(rect.width), height: roundMm(rect.height) };
}

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4;

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

// zoom that fits the whole page inside an area, never above 100% so small pages are not blown up
export function fitZoom(page: { width: number; height: number }, areaWidth: number, areaHeight: number, padding = 48): number {
  if (areaWidth <= 0 || areaHeight <= 0) return 1;
  const zoomX = (areaWidth - padding * 2) / (page.width * PIXELS_PER_MM);
  const zoomY = (areaHeight - padding * 2) / (page.height * PIXELS_PER_MM);
  return clampZoom(Math.min(1, zoomX, zoomY));
}

// keep a box inside the limits the server also enforces, so saving never changes what the editor shows
export function clampRect(rect: Rect): Rect {
  const L = CANVAS_LIMITS;
  const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  return roundRect({
    x: clamp(rect.x, L.minPosition, L.maxPosition),
    y: clamp(rect.y, L.minPosition, L.maxPosition),
    width: clamp(rect.width, L.minSize, L.maxSize),
    height: clamp(rect.height, L.minSize, L.maxSize),
  });
}

// whether an element prints: fully on the page, partly cut off, or not on the page at all
export function placementOnPage(bounds: Rect, page: { width: number; height: number }): "inside" | "partly" | "outside" {
  const right = bounds.x + bounds.width;
  const bottom = bounds.y + bounds.height;
  if (right <= 0 || bottom <= 0 || bounds.x >= page.width || bounds.y >= page.height) return "outside";
  if (bounds.x < -0.01 || bounds.y < -0.01 || right > page.width + 0.01 || bottom > page.height + 0.01) return "partly";
  return "inside";
}

// the smallest box around several boxes
export function unionRect(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const left = Math.min(...rects.map((r) => r.x));
  const top = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map((r) => r.x + r.width));
  const bottom = Math.max(...rects.map((r) => r.y + r.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// true when two boxes overlap or touch, used to pick elements with a drag box
export function rectsTouch(a: Rect, b: Rect): boolean {
  return a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height;
}

// true when inner sits fully inside outer, with a small allowance for edges that line up
export function rectHolds(outer: Rect, inner: Rect, allowance = 0.5): boolean {
  return (
    inner.x >= outer.x - allowance &&
    inner.y >= outer.y - allowance &&
    inner.x + inner.width <= outer.x + outer.width + allowance &&
    inner.y + inner.height <= outer.y + outer.height + allowance
  );
}

// shapes and images with other elements drawn on top of them, like a frame or a card.
// a drag that starts on one of these draws a selection box instead of moving it.
export function backgroundIds(elements: CanvasElement[]): Set<string> {
  const bounds = elements.map((el) => rotatedBounds(el, el.rotation));
  const ids = new Set<string>();
  elements.forEach((el, i) => {
    if (el.type !== "rectangle" && el.type !== "ellipse" && el.type !== "image") return;
    for (let j = i + 1; j < elements.length; j++) {
      if (rectHolds(bounds[i], bounds[j])) {
        ids.add(el.id);
        return;
      }
    }
  });
  return ids;
}

export type LayerMove = "front" | "forward" | "backward" | "back";

// where an element goes in the stack (the end of the list is on top). forward and backward
// jump past the next element that overlaps it, so every press changes what is seen.
// returns null when the move would change nothing on the page.
export function layerMoveTarget(elements: CanvasElement[], index: number, move: LayerMove): number | null {
  const own = rotatedBounds(elements[index], elements[index].rotation);
  // boxes that only share an edge do not cover each other
  const overlaps = (i: number) => {
    const other = rotatedBounds(elements[i], elements[i].rotation);
    return own.x < other.x + other.width && other.x < own.x + own.width && own.y < other.y + other.height && other.y < own.y + own.height;
  };
  const above: number[] = [];
  const below: number[] = [];
  elements.forEach((_, i) => {
    if (i > index && overlaps(i)) above.push(i);
    if (i < index && overlaps(i)) below.push(i);
  });
  if (move === "front") return above.length ? elements.length - 1 : null;
  if (move === "back") return below.length ? 0 : null;
  if (move === "forward") return above.length ? above[0] : null;
  return below.length ? below[below.length - 1] : null;
}

// a box from two corner points in any order
export function rectFromPoints(ax: number, ay: number, bx: number, by: number): Rect {
  return { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
}

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom";

// how far each box moves to line up with the others, measured on the box around all of them
export function alignmentOffsets(rects: Rect[], mode: AlignMode): { dx: number; dy: number }[] {
  const group = unionRect(rects);
  if (!group) return [];
  return rects.map((r) => {
    switch (mode) {
      case "left":
        return { dx: group.x - r.x, dy: 0 };
      case "center":
        return { dx: group.x + group.width / 2 - (r.x + r.width / 2), dy: 0 };
      case "right":
        return { dx: group.x + group.width - (r.x + r.width), dy: 0 };
      case "top":
        return { dx: 0, dy: group.y - r.y };
      case "middle":
        return { dx: 0, dy: group.y + group.height / 2 - (r.y + r.height / 2) };
      case "bottom":
        return { dx: 0, dy: group.y + group.height - (r.y + r.height) };
    }
  });
}
