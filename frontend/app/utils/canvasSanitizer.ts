// turns untrusted json (from the database, an imported file or an api request) into clean canvas elements.
// unknown types are dropped, numbers are clamped, colors must be hex and images must be https or data urls.

import { safeColor, safeImageUrl } from "./templateCompiler";
import {
  CANVAS_ELEMENT_TYPES,
  CANVAS_LIMITS,
  DEFAULT_TEXT_STYLE,
  type CanvasElement,
  type CanvasElementType,
  type ShapeStyle,
  type TextStyle,
} from "./canvasTypes";

type Loose = Record<string, unknown>;

const VARIABLE_NAME = /^[a-zA-Z0-9_-]{1,64}$/;

function isObject(value: unknown): value is Loose {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function text(value: unknown, maxLength: number, fallback = ""): string {
  return typeof value === "string" ? value.slice(0, maxLength) : fallback;
}

function oneOf<T extends string | number>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

// a hex color, or "" when the caller allows "none"
function optionalColor(value: unknown, fallback: string): string {
  if (value === "") return "";
  return safeColor(typeof value === "string" ? value : undefined, fallback);
}

// an image is an https link, an inline image, or one {{variable}} that holds a link (a photo per row)
export const IMAGE_VARIABLE = /^\{\{\s*[a-zA-Z0-9_-]+\s*\}\}$/;

function sanitizeImageSource(value: unknown): string {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (IMAGE_VARIABLE.test(trimmed)) return trimmed;
  return safeImageUrl(trimmed);
}

function sanitizeTextStyle(raw: unknown): TextStyle {
  const s = isObject(raw) ? raw : {};
  const d = DEFAULT_TEXT_STYLE;
  return {
    fontFamily: oneOf(s.fontFamily, ["sans", "serif", "mono"] as const, d.fontFamily),
    fontSize: clampNumber(s.fontSize, CANVAS_LIMITS.minFontSize, CANVAS_LIMITS.maxFontSize, d.fontSize),
    fontWeight: oneOf(s.fontWeight, [400, 500, 600, 700] as const, d.fontWeight),
    italic: s.italic === true,
    underline: s.underline === true,
    color: safeColor(typeof s.color === "string" ? s.color : undefined, d.color),
    align: oneOf(s.align, ["left", "center", "right"] as const, d.align),
    verticalAlign: oneOf(s.verticalAlign, ["top", "middle", "bottom"] as const, d.verticalAlign),
    lineHeight: clampNumber(s.lineHeight, 0.8, 3, d.lineHeight),
    letterSpacing: clampNumber(s.letterSpacing, -0.2, 1, d.letterSpacing),
    overflow: oneOf(s.overflow, ["visible", "clip"] as const, d.overflow),
  };
}

function sanitizeShapeStyle(raw: unknown): ShapeStyle {
  const s = isObject(raw) ? raw : {};
  return {
    fill: optionalColor(s.fill, "#F1F1F0"),
    borderColor: optionalColor(s.borderColor, "#2A3B5F"),
    borderWidth: clampNumber(s.borderWidth, 0, CANVAS_LIMITS.maxBorderWidth, 1),
    cornerRadius: clampNumber(s.cornerRadius, 0, CANVAS_LIMITS.maxCornerRadius, 0),
  };
}

function sanitizeElement(raw: Loose, index: number): CanvasElement | null {
  const type = raw.type as CanvasElementType;
  if (!CANVAS_ELEMENT_TYPES.includes(type)) return null;

  const L = CANVAS_LIMITS;
  const rotation = clampNumber(raw.rotation, -36000, 36000, 0);
  const showWhen = typeof raw.showWhen === "string" && VARIABLE_NAME.test(raw.showWhen) ? raw.showWhen : undefined;
  const base = {
    id: typeof raw.id === "string" && raw.id.length > 0 ? raw.id.slice(0, 64) : `element-${index + 1}`,
    name: text(raw.name, 80, "Element"),
    x: clampNumber(raw.x, L.minPosition, L.maxPosition, 0),
    y: clampNumber(raw.y, L.minPosition, L.maxPosition, 0),
    width: clampNumber(raw.width, L.minSize, L.maxSize, 20),
    height: clampNumber(raw.height, L.minSize, L.maxSize, 20),
    rotation: ((rotation % 360) + 360) % 360,
    opacity: clampNumber(raw.opacity, 0, 1, 1),
    ...(showWhen ? { showWhen } : {}),
    ...(raw.locked === true ? { locked: true } : {}),
  };

  switch (type) {
    case "text":
      return { ...base, type, content: text(raw.content, L.maxTextLength), style: sanitizeTextStyle(raw.style) };
    case "image":
      return {
        ...base,
        type,
        src: sanitizeImageSource(raw.src),
        fit: oneOf(raw.fit, ["contain", "cover"] as const, "contain"),
        cornerRadius: clampNumber(raw.cornerRadius, 0, L.maxCornerRadius, 0),
      };
    case "rectangle":
    case "ellipse":
      return { ...base, type, style: sanitizeShapeStyle(raw.style) };
    case "line":
      return {
        ...base,
        type,
        color: safeColor(typeof raw.color === "string" ? raw.color : undefined, "#2A3B5F"),
        thickness: clampNumber(raw.thickness, 0.25, L.maxLineThickness, 1),
        dashed: raw.dashed === true,
      };
    case "qr_code":
      return {
        ...base,
        type,
        value: text(raw.value, 1000),
        color: safeColor(typeof raw.color === "string" ? raw.color : undefined, "#2A3B5F"),
        background: safeColor(typeof raw.background === "string" ? raw.background : undefined, "#FFFFFF"),
      };
    case "barcode":
      return {
        ...base,
        type,
        value: text(raw.value, 200),
        color: safeColor(typeof raw.color === "string" ? raw.color : undefined, "#2A3B5F"),
      };
  }
}

// clean list of elements with unique ids, at most CANVAS_LIMITS.maxElements
export function sanitizeCanvasElements(raw: unknown): CanvasElement[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const elements: CanvasElement[] = [];
  for (const item of raw.slice(0, CANVAS_LIMITS.maxElements)) {
    if (!isObject(item)) continue;
    const element = sanitizeElement(item, elements.length);
    if (!element) continue;
    // a repeated id would make the editor select two elements at once
    let id = element.id;
    for (let n = 2; seen.has(id); n++) id = `${element.id}-${n}`;
    seen.add(id);
    elements.push({ ...element, id });
  }
  return elements;
}

// page background: a hex color, white by default
export function sanitizeCanvasBackground(raw: unknown): string {
  return safeColor(typeof raw === "string" ? raw : undefined, "#FFFFFF");
}
