// css for canvas elements, shared by the editor (react styles) and the pdf compiler (inline css text),
// so what the editor shows and what the pdf prints come from the same numbers.

import type { CanvasElement, FontFamily, LineElement, ShapeStyle, TextElement, TextStyle } from "./canvasTypes";

// kebab-case property names, e.g. { "font-size": "12pt" }
export type CssDeclarations = Record<string, string>;

const POINT_IN_MM = 25.4 / 72;

// fonts that exist on windows and mac, with metric-compatible liberation fonts on the linux worker,
// so lines break in the same places in the editor and in the pdf
export function canvasFontStack(family: FontFamily): string {
  if (family === "serif") return '"Times New Roman", "Liberation Serif", Times, serif';
  if (family === "mono") return '"Courier New", "Liberation Mono", Courier, monospace';
  return 'Arial, "Liberation Sans", Helvetica, sans-serif';
}

// short numbers without floating point noise, e.g. 20.1 instead of 20.100000000000001
function num(value: number): string {
  return String(Math.round(value * 1000) / 1000);
}

// the positioned box every element sits in
export function elementBoxStyle(element: CanvasElement): CssDeclarations {
  const css: CssDeclarations = {
    position: "absolute",
    left: `${num(element.x)}mm`,
    top: `${num(element.y)}mm`,
    width: `${num(element.width)}mm`,
    height: `${num(element.height)}mm`,
    "box-sizing": "border-box",
  };
  if (element.rotation) css.transform = `rotate(${num(element.rotation)}deg)`;
  if (element.opacity < 1) css.opacity = num(element.opacity);
  return css;
}

// how many whole lines of text fit in the box, used when text is cut off
export function linesThatFit(heightMm: number, style: TextStyle): number {
  const lineMm = style.fontSize * POINT_IN_MM * style.lineHeight;
  return Math.max(1, Math.floor((heightMm + 0.01) / lineMm));
}

// outer text box: places the text at the top, middle or bottom
export function textFrameStyle(element: TextElement): CssDeclarations {
  const justify = { top: "flex-start", middle: "center", bottom: "flex-end" }[element.style.verticalAlign];
  const css: CssDeclarations = {
    display: "flex",
    "flex-direction": "column",
    "justify-content": justify,
  };
  if (element.style.overflow === "clip") css.overflow = "hidden";
  return css;
}

// the text itself
export function textContentStyle(element: TextElement): CssDeclarations {
  const s = element.style;
  const css: CssDeclarations = {
    "font-family": canvasFontStack(s.fontFamily),
    "font-size": `${num(s.fontSize)}pt`,
    "font-weight": String(s.fontWeight),
    "font-style": s.italic ? "italic" : "normal",
    "text-decoration": s.underline ? "underline" : "none",
    color: s.color,
    "text-align": s.align,
    "line-height": num(s.lineHeight),
    "letter-spacing": `${num(s.letterSpacing)}em`,
    // keeps typed spaces and line breaks
    "white-space": "pre-wrap",
    "overflow-wrap": "break-word",
  };
  // only whole lines that fit are shown. -webkit-line-clamp was tried, but chrome clips its "..." in centered text
  if (s.overflow === "clip") {
    css["max-height"] = `${num(linesThatFit(element.height, s) * s.lineHeight)}em`;
    css.overflow = "hidden";
    css["flex-shrink"] = "0";
  }
  return css;
}

// rectangles and ellipses: fill and border are drawn inside the box
export function shapeStyle(style: ShapeStyle, isEllipse: boolean): CssDeclarations {
  const css: CssDeclarations = {
    width: "100%",
    height: "100%",
    "box-sizing": "border-box",
    background: style.fill || "transparent",
  };
  if (style.borderColor && style.borderWidth > 0) {
    css.border = `${num(style.borderWidth)}pt solid ${style.borderColor}`;
  }
  css["border-radius"] = isEllipse ? "50%" : `${num(style.cornerRadius)}mm`;
  return css;
}

// a line across the middle of the box
export function lineStyle(element: LineElement): CssDeclarations {
  return {
    position: "absolute",
    left: "0",
    right: "0",
    top: "50%",
    height: "0",
    "border-top": `${num(element.thickness)}pt ${element.dashed ? "dashed" : "solid"} ${element.color}`,
    transform: "translateY(-50%)",
  };
}

// images, qr codes and barcodes fill their box
export function pictureStyle(fit: "contain" | "cover" | "fill", cornerRadiusMm = 0): CssDeclarations {
  const css: CssDeclarations = {
    display: "block",
    width: "100%",
    height: "100%",
    "object-fit": fit,
  };
  if (cornerRadiusMm > 0) css["border-radius"] = `${num(cornerRadiusMm)}mm`;
  return css;
}

// "a: b; c: d" for inline html
export function toCssText(css: CssDeclarations): string {
  return Object.entries(css)
    .map(([key, value]) => `${key}: ${value}`)
    .join("; ");
}

// { fontSize: "12pt" } for react, "-webkit-line-clamp" becomes WebkitLineClamp
export function toReactStyle(css: CssDeclarations): Record<string, string> {
  const style: Record<string, string> = {};
  for (const [key, value] of Object.entries(css)) {
    const name = key.startsWith("-webkit-") ? `Webkit-${key.slice(8)}` : key;
    style[name.replace(/-([a-z])/g, (_m, letter: string) => letter.toUpperCase())] = value;
  }
  return style;
}
