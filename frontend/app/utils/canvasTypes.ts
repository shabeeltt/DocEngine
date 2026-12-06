// free design (canvas) templates: elements placed at exact positions on one page.
// lengths are millimetres from the top left of the page, font sizes and line widths are points.

import type { Orientation, PageSize } from "./templateTypes";

export type CanvasElementType = "text" | "image" | "rectangle" | "ellipse" | "line" | "qr_code" | "barcode";

export type FontFamily = "sans" | "serif" | "mono";
export type TextAlign = "left" | "center" | "right";
export type VerticalAlign = "top" | "middle" | "bottom";
// visible lets text run past its box, clip shows only the whole lines that fit inside it
export type TextOverflow = "visible" | "clip";
export type ImageFit = "contain" | "cover";

interface CanvasElementBase {
  id: string;
  type: CanvasElementType;
  // shown in the editor only
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  // degrees, clockwise
  rotation: number;
  // 0 to 1
  opacity: number;
  // variable name: the element only shows when this value is filled in
  showWhen?: string;
  // editor only: locked elements cannot be moved by mouse
  locked?: boolean;
}

export interface TextStyle {
  fontFamily: FontFamily;
  fontSize: number;
  fontWeight: 400 | 500 | 600 | 700;
  italic: boolean;
  underline: boolean;
  color: string;
  align: TextAlign;
  verticalAlign: VerticalAlign;
  lineHeight: number;
  // em units, e.g. 0.05
  letterSpacing: number;
  overflow: TextOverflow;
}

export interface ShapeStyle {
  // empty string means no fill
  fill: string;
  // empty string means no border
  borderColor: string;
  borderWidth: number;
  // millimetres, rectangles only
  cornerRadius: number;
}

export interface TextElement extends CanvasElementBase {
  type: "text";
  // may hold {{variables}}, new lines are kept
  content: string;
  style: TextStyle;
}

export interface ImageElement extends CanvasElementBase {
  type: "image";
  // https link, data:image url, or one {{variable}} that holds a link
  src: string;
  fit: ImageFit;
  cornerRadius: number;
}

export interface RectangleElement extends CanvasElementBase {
  type: "rectangle";
  style: ShapeStyle;
}

export interface EllipseElement extends CanvasElementBase {
  type: "ellipse";
  style: ShapeStyle;
}

// a line runs across the middle of its box from left to right, rotation turns it
export interface LineElement extends CanvasElementBase {
  type: "line";
  color: string;
  thickness: number;
  dashed: boolean;
}

export interface QrCodeElement extends CanvasElementBase {
  type: "qr_code";
  // may hold {{variables}}
  value: string;
  color: string;
  background: string;
}

export interface BarcodeElement extends CanvasElementBase {
  type: "barcode";
  // may hold {{variables}}
  value: string;
  color: string;
}

export type CanvasElement =
  | TextElement
  | ImageElement
  | RectangleElement
  | EllipseElement
  | LineElement
  | QrCodeElement
  | BarcodeElement;

export const CANVAS_ELEMENT_TYPES: CanvasElementType[] = [
  "text",
  "image",
  "rectangle",
  "ellipse",
  "line",
  "qr_code",
  "barcode",
];

// names shown in the editor for each element type
export const CANVAS_ELEMENT_LABELS: Record<CanvasElementType, string> = {
  text: "Text",
  image: "Image",
  rectangle: "Rectangle",
  ellipse: "Ellipse",
  line: "Line",
  qr_code: "QR code",
  barcode: "Barcode",
};

// limits shared by the editor and the server
export const CANVAS_LIMITS = {
  maxElements: 200,
  // elements may sit partly off the page, but not far away
  minPosition: -500,
  maxPosition: 1000,
  minSize: 1,
  maxSize: 1000,
  minFontSize: 4,
  maxFontSize: 200,
  maxTextLength: 5000,
  maxLineThickness: 20,
  maxBorderWidth: 20,
  maxCornerRadius: 200,
};

// page size in millimetres
export function canvasPageSize(pageSize: PageSize, orientation: Orientation): { width: number; height: number } {
  const portrait = pageSize === "Letter" ? { width: 215.9, height: 279.4 } : { width: 210, height: 297 };
  return orientation === "landscape" ? { width: portrait.height, height: portrait.width } : portrait;
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  fontFamily: "sans",
  fontSize: 14,
  fontWeight: 400,
  italic: false,
  underline: false,
  color: "#2A3B5F",
  align: "left",
  verticalAlign: "top",
  lineHeight: 1.3,
  letterSpacing: 0,
  overflow: "visible",
};

// a new element with sensible starting settings, placed at x, y
export function createCanvasElement(type: CanvasElementType, id: string, x = 20, y = 20): CanvasElement {
  const base = { id, name: CANVAS_ELEMENT_LABELS[type], x, y, rotation: 0, opacity: 1 };
  switch (type) {
    case "text":
      return { ...base, type, width: 80, height: 12, content: "Text", style: { ...DEFAULT_TEXT_STYLE } };
    case "image":
      return { ...base, type, width: 40, height: 30, src: "", fit: "contain", cornerRadius: 0 };
    case "rectangle":
      return { ...base, type, width: 60, height: 30, style: { fill: "#F1F1F0", borderColor: "#2A3B5F", borderWidth: 1, cornerRadius: 0 } };
    case "ellipse":
      return { ...base, type, width: 30, height: 30, style: { fill: "#F1F1F0", borderColor: "#2A3B5F", borderWidth: 1, cornerRadius: 0 } };
    case "line":
      return { ...base, type, width: 80, height: 4, color: "#2A3B5F", thickness: 1, dashed: false };
    case "qr_code":
      return { ...base, type, width: 25, height: 25, value: "https://example.com/{{id}}", color: "#2A3B5F", background: "#FFFFFF" };
    case "barcode":
      return { ...base, type, width: 60, height: 15, value: "{{id}}", color: "#2A3B5F" };
  }
}
