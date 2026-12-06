// turns a free design (canvas) template into one print-ready html page.
// elements are cleaned first, every value is escaped, and positions are millimetres so the pdf matches the editor.

import QRCode from "qrcode";
import { generateBarcodeSvg } from "./barcodeGenerator";
import { sanitizeCanvasBackground, sanitizeCanvasElements } from "./canvasSanitizer";
import {
  elementBoxStyle,
  lineStyle,
  pictureStyle,
  shapeStyle,
  textContentStyle,
  textFrameStyle,
  toCssText,
  type CssDeclarations,
} from "./canvasElementStyles";
import { canvasPageSize, type CanvasElement } from "./canvasTypes";
import { escapeHtml, interpolateRawText, interpolateText, isVariableFilled, safeImageUrl } from "./templateCompiler";
import type { TemplateData, TemplateModel } from "./templateTypes";

const VARIABLE_TOKEN = /\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g;

// every variable a canvas template reads, including "show only when" names
export function extractCanvasVariables(elements: CanvasElement[] | undefined): string[] {
  const names = new Set<string>();
  const collect = (text: string) => {
    for (const match of text.matchAll(VARIABLE_TOKEN)) names.add(match[1]);
  };
  for (const element of elements || []) {
    if (element.type === "text") collect(element.content);
    if (element.type === "image") collect(element.src);
    if (element.type === "qr_code" || element.type === "barcode") collect(element.value);
    if (element.showWhen) names.add(element.showWhen);
  }
  return Array.from(names);
}

// false when the element has a "show only when" variable and that value is empty
export function isElementShown(element: CanvasElement, data: TemplateData): boolean {
  return !element.showWhen || isVariableFilled(data, element.showWhen);
}

// qr code as an inline png, sharp enough for print (about 300 dots per inch)
export async function canvasQrDataUrl(value: string, color: string, background: string, sizeMm: number): Promise<string> {
  const pixels = Math.min(1200, Math.max(120, Math.round((sizeMm / 25.4) * 300)));
  return QRCode.toDataURL(value || " ", {
    width: pixels,
    margin: 0,
    color: { dark: color, light: background },
  });
}

// code 128 barcode as an inline svg that stretches to fill its box
export function canvasBarcodeDataUrl(value: string, color: string): string {
  const svg = generateBarcodeSvg(value || "DOC-0001", { height: 50, barColor: color, showText: false })
    .replace(/ width="100%" height="\d+" style="[^"]*"/, ' width="100%" height="100%" preserveAspectRatio="none"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// css text made safe for a style="" attribute, font names contain quotes
function styleAttribute(css: CssDeclarations): string {
  return escapeHtml(toCssText(css));
}

function elementHtml(inner: string, element: CanvasElement): string {
  return `<div style="${styleAttribute(elementBoxStyle(element))}">${inner}</div>`;
}

async function renderElement(element: CanvasElement, data: TemplateData): Promise<string> {
  switch (element.type) {
    case "text": {
      const content = interpolateText(element.content, data);
      return `<div style="${styleAttribute({ ...elementBoxStyle(element), ...textFrameStyle(element) })}"><div style="${styleAttribute(textContentStyle(element))}">${content}</div></div>`;
    }
    case "image": {
      const src = safeImageUrl(interpolateRawText(element.src, data));
      if (!src) return "";
      return elementHtml(`<img src="${escapeHtml(src)}" alt="" style="${styleAttribute(pictureStyle(element.fit, element.cornerRadius))}" />`, element);
    }
    case "rectangle":
    case "ellipse":
      return elementHtml(`<div style="${styleAttribute(shapeStyle(element.style, element.type === "ellipse"))}"></div>`, element);
    case "line":
      return elementHtml(`<div style="${styleAttribute(lineStyle(element))}"></div>`, element);
    case "qr_code": {
      const size = Math.min(element.width, element.height);
      const value = interpolateRawText(element.value, data);
      // an empty value draws no code, so a pdf never carries a made-up code that scans as something real
      if (value.trim() === "") return "";
      let src = "";
      try {
        src = await canvasQrDataUrl(value, element.color, element.background, size);
      } catch (e) {
        console.error("failed to generate qr code:", e);
      }
      if (!src) return "";
      return elementHtml(`<img src="${src}" alt="" style="${styleAttribute(pictureStyle("contain"))}" />`, element);
    }
    case "barcode": {
      const value = interpolateRawText(element.value, data);
      if (value.trim() === "") return "";
      const src = canvasBarcodeDataUrl(value, element.color);
      return elementHtml(`<img src="${escapeHtml(src)}" alt="" style="${styleAttribute(pictureStyle("fill"))}" />`, element);
    }
  }
}

// one page exactly the size of the paper. @page margin 0 turns off the worker's default 15mm margins.
export async function compileCanvasToHtml(template: TemplateModel, data: TemplateData): Promise<string> {
  const elements = sanitizeCanvasElements(template.elements);
  const background = sanitizeCanvasBackground(template.background);
  const orientation = template.orientation === "landscape" ? "landscape" : "portrait";
  const page = canvasPageSize(template.pageSize === "Letter" ? "Letter" : "A4", orientation);

  const rendered: string[] = [];
  for (const element of elements) {
    if (!isElementShown(element, data)) continue;
    rendered.push(await renderElement(element, data));
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeHtml(template.name || "Document")}</title>
<style>
  @page { size: ${page.width}mm ${page.height}mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${page.width}mm; height: ${page.height}mm; overflow: hidden; }
  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { position: relative; width: ${page.width}mm; height: ${page.height}mm; overflow: hidden; background: ${background}; }
</style>
</head>
<body>
<div class="page">
${rendered.filter(Boolean).join("\n")}
</div>
</body>
</html>`;
}
