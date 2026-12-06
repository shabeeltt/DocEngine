import { test } from "node:test";
import assert from "node:assert/strict";
import { compileCanvasToHtml, extractCanvasVariables, isElementShown } from "../app/utils/canvasCompiler";
import { linesThatFit, toReactStyle } from "../app/utils/canvasElementStyles";
import { canvasPageSize, createCanvasElement, type CanvasElement } from "../app/utils/canvasTypes";
import type { TemplateModel } from "../app/utils/templateTypes";

function makeCanvas(elements: CanvasElement[], overrides: Partial<TemplateModel> = {}): TemplateModel {
  return {
    name: "Certificate",
    pageSize: "A4",
    orientation: "landscape",
    sampleData: {},
    sections: [],
    layout: "canvas",
    elements,
    ...overrides,
  };
}

function textElement(content: string, extra: Partial<CanvasElement> = {}): CanvasElement {
  return { ...createCanvasElement("text", "t"), content, ...extra } as CanvasElement;
}

test("page sizes in millimetres", () => {
  assert.deepEqual(canvasPageSize("A4", "portrait"), { width: 210, height: 297 });
  assert.deepEqual(canvasPageSize("A4", "landscape"), { width: 297, height: 210 });
  assert.deepEqual(canvasPageSize("Letter", "portrait"), { width: 215.9, height: 279.4 });
});

test("page is the paper size with no margins", async () => {
  const html = await compileCanvasToHtml(makeCanvas([]), {});
  assert.match(html, /@page \{ size: 297mm 210mm; margin: 0; \}/);
});

test("elements are placed in millimetres", async () => {
  const el = { ...createCanvasElement("rectangle", "r"), x: 12.5, y: 30, width: 100, height: 40.25 };
  const html = await compileCanvasToHtml(makeCanvas([el]), {});
  assert.match(html, /left: 12\.5mm; top: 30mm; width: 100mm; height: 40\.25mm/);
});

test("rotation and opacity are only written when used", async () => {
  const plain = await compileCanvasToHtml(makeCanvas([createCanvasElement("rectangle", "r")]), {});
  assert.doesNotMatch(plain, /rotate\(|opacity:/);
  const turned = await compileCanvasToHtml(makeCanvas([{ ...createCanvasElement("rectangle", "r"), rotation: 15, opacity: 0.5 }]), {});
  assert.match(turned, /transform: rotate\(15deg\)/);
  assert.match(turned, /opacity: 0\.5/);
});

test("text fills variables and escapes them", async () => {
  const html = await compileCanvasToHtml(makeCanvas([textElement("Awarded to {{name}}")]), { name: "<script>alert(1)</script>" });
  assert.match(html, /Awarded to &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test("quotes in font names do not break the style attribute", async () => {
  const el = { ...createCanvasElement("text", "t"), style: { ...(createCanvasElement("text", "t") as { style: object }).style, fontFamily: "serif", fontSize: 32 } } as CanvasElement;
  const html = await compileCanvasToHtml(makeCanvas([el]), {});
  const styles = [...html.matchAll(/style="([^"]*)"/g)].map((m) => m[1]);
  const textStyle = styles.find((s) => s.includes("font-family"));
  assert.ok(textStyle, "text style attribute is whole");
  assert.match(textStyle, /font-family: &quot;Times New Roman&quot;/);
  assert.match(textStyle, /font-size: 32pt/);
});

test("unsafe colors from a hand edited template never reach the css", async () => {
  const el = { ...createCanvasElement("text", "t"), style: { color: "red;}</style><script>x</script>" } } as unknown as CanvasElement;
  const html = await compileCanvasToHtml(makeCanvas([el]), {});
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /color: #2A3B5F/);
});

test("elements with show when are hidden until the value is filled in", async () => {
  const el = textElement("PAID", { showWhen: "paid" });
  assert.doesNotMatch(await compileCanvasToHtml(makeCanvas([el]), { paid: "" }), /PAID/);
  assert.match(await compileCanvasToHtml(makeCanvas([el]), { paid: "yes" }), /PAID/);
  assert.equal(isElementShown(el, { paid: "no" }), false);
});

test("an image variable becomes the row's link, unsafe links are dropped", async () => {
  const photo = { ...createCanvasElement("image", "p"), src: "{{photo}}" } as CanvasElement;
  const ok = await compileCanvasToHtml(makeCanvas([photo]), { photo: "https://cdn.example.com/a.jpg" });
  assert.match(ok, /<img src="https:\/\/cdn\.example\.com\/a\.jpg"/);
  const bad = await compileCanvasToHtml(makeCanvas([photo]), { photo: "javascript:alert(1)" });
  assert.doesNotMatch(bad, /<img/);
});

test("qr codes and barcodes become inline images", async () => {
  const qr = { ...createCanvasElement("qr_code", "q"), value: "https://example.com/{{id}}" } as CanvasElement;
  const bar = { ...createCanvasElement("barcode", "b"), value: "{{id}}" } as CanvasElement;
  const html = await compileCanvasToHtml(makeCanvas([qr, bar]), { id: "A-100" });
  assert.match(html, /<img src="data:image\/png;base64,/);
  assert.match(html, /<img src="data:image\/svg\+xml;charset=utf-8,/);
  assert.match(html, /preserveAspectRatio%3D%22none%22/);
});

test("later elements are drawn on top", async () => {
  const html = await compileCanvasToHtml(makeCanvas([textElement("FIRST"), textElement("SECOND")]), {});
  assert.ok(html.indexOf("FIRST") < html.indexOf("SECOND"));
});

test("cut off text shows only whole lines that fit the box", () => {
  // 10pt at 1.5 line height is about 5.3mm a line
  const style = { ...createCanvasElement("text", "t"), } as CanvasElement;
  assert.ok(style.type === "text");
  assert.equal(linesThatFit(16, { ...style.style, fontSize: 10, lineHeight: 1.5 }), 3);
  assert.equal(linesThatFit(1, { ...style.style, fontSize: 10, lineHeight: 1.5 }), 1);
});

test("cut off text is limited to whole lines in the pdf", async () => {
  const base = createCanvasElement("text", "t");
  assert.ok(base.type === "text");
  const el = { ...base, height: 16, style: { ...base.style, fontSize: 10, lineHeight: 1.5, overflow: "clip" as const } };
  const html = await compileCanvasToHtml(makeCanvas([el]), {});
  assert.match(html, /max-height: 4\.5em; overflow: hidden/);
  const visible = await compileCanvasToHtml(makeCanvas([{ ...el, style: { ...el.style, overflow: "visible" as const } }]), {});
  assert.doesNotMatch(visible, /max-height/);
});

test("variables are found in text, images, codes and show when", () => {
  const elements = [
    textElement("Hi {{first_name}} {{ last_name }}"),
    { ...createCanvasElement("image", "i"), src: "{{photo}}" },
    { ...createCanvasElement("qr_code", "q"), value: "https://x.test/{{id}}" },
    { ...createCanvasElement("rectangle", "r"), showWhen: "vip" },
  ] as CanvasElement[];
  assert.deepEqual(extractCanvasVariables(elements).sort(), ["first_name", "id", "last_name", "photo", "vip"]);
});

test("react styles use camel case names", () => {
  assert.deepEqual(toReactStyle({ "font-size": "12pt", "-webkit-line-clamp": "2" }), { fontSize: "12pt", WebkitLineClamp: "2" });
});

test("the starter certificate is clean and uses four variables", async () => {
  const { CANVAS_CERTIFICATE_TEMPLATE } = await import("../app/utils/canvasStarterDesigns");
  const { sanitizeCanvasElements } = await import("../app/utils/canvasSanitizer");
  assert.deepEqual(sanitizeCanvasElements(CANVAS_CERTIFICATE_TEMPLATE.elements), CANVAS_CERTIFICATE_TEMPLATE.elements);
  assert.deepEqual(extractCanvasVariables(CANVAS_CERTIFICATE_TEMPLATE.elements).sort(), ["certificate_id", "course_name", "issue_date", "recipient_name"]);
  const html = await compileCanvasToHtml(CANVAS_CERTIFICATE_TEMPLATE, CANVAS_CERTIFICATE_TEMPLATE.sampleData);
  assert.match(html, /Asha Kumar/);
});
