import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeCanvasBackground, sanitizeCanvasElements } from "../app/utils/canvasSanitizer";
import { CANVAS_LIMITS, createCanvasElement } from "../app/utils/canvasTypes";

test("keeps a valid element as it is", () => {
  const element = createCanvasElement("text", "a");
  assert.deepEqual(sanitizeCanvasElements([element]), [element]);
});

test("every new element survives cleaning unchanged", () => {
  const elements = (["text", "image", "rectangle", "ellipse", "line", "qr_code", "barcode"] as const).map((type, i) =>
    createCanvasElement(type, `e${i}`)
  );
  assert.deepEqual(sanitizeCanvasElements(elements), elements);
});

test("drops unknown types and non objects", () => {
  const result = sanitizeCanvasElements([{ type: "script", id: "x" }, "text", null, 5, createCanvasElement("line", "ok")]);
  assert.deepEqual(result.map((e) => e.id), ["ok"]);
});

test("returns an empty list for anything that is not a list", () => {
  assert.deepEqual(sanitizeCanvasElements({ type: "text" }), []);
  assert.deepEqual(sanitizeCanvasElements(undefined), []);
});

test("clamps numbers and replaces broken ones", () => {
  const [el] = sanitizeCanvasElements([
    { ...createCanvasElement("rectangle", "r"), x: 1e9, y: "abc", width: -5, height: Infinity, opacity: 4, rotation: -90 },
  ]);
  assert.equal(el.x, CANVAS_LIMITS.maxPosition);
  assert.equal(el.y, 0);
  assert.equal(el.width, CANVAS_LIMITS.minSize);
  assert.equal(el.height, 20);
  assert.equal(el.opacity, 1);
  assert.equal(el.rotation, 270);
});

test("colors must be hex, so css cannot be injected", () => {
  const [el] = sanitizeCanvasElements([
    { ...createCanvasElement("text", "t"), style: { color: "red; background: url(https://evil.test)" } },
  ]);
  assert.equal(el.type === "text" && el.style.color, "#2A3B5F");
});

test("shape fill and border may be empty for none", () => {
  const [el] = sanitizeCanvasElements([{ ...createCanvasElement("rectangle", "r"), style: { fill: "", borderColor: "" } }]);
  assert.ok(el.type === "rectangle");
  assert.equal(el.style.fill, "");
  assert.equal(el.style.borderColor, "");
});

test("images allow https, inline images and a single variable only", () => {
  const src = (value: string) => {
    const [el] = sanitizeCanvasElements([{ ...createCanvasElement("image", "i"), src: value }]);
    return el.type === "image" ? el.src : null;
  };
  assert.equal(src("https://cdn.example.com/logo.png"), "https://cdn.example.com/logo.png");
  assert.equal(src("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  assert.equal(src("{{photo_url}}"), "{{photo_url}}");
  assert.equal(src("http://insecure.test/a.png"), "");
  assert.equal(src("javascript:alert(1)"), "");
  assert.equal(src("{{photo}} extra"), "");
});

test("bad text style values fall back to defaults", () => {
  const [el] = sanitizeCanvasElements([
    { ...createCanvasElement("text", "t"), style: { fontFamily: "Comic", fontSize: 9999, fontWeight: 900, align: "justify" } },
  ]);
  assert.ok(el.type === "text");
  assert.equal(el.style.fontFamily, "sans");
  assert.equal(el.style.fontSize, CANVAS_LIMITS.maxFontSize);
  assert.equal(el.style.fontWeight, 400);
  assert.equal(el.style.align, "left");
});

test("show when must be a plain variable name", () => {
  const [good, bad] = sanitizeCanvasElements([
    { ...createCanvasElement("text", "a"), showWhen: "paid" },
    { ...createCanvasElement("text", "b"), showWhen: "a b" },
  ]);
  assert.equal(good.showWhen, "paid");
  assert.equal(bad.showWhen, undefined);
});

test("repeated ids are made unique", () => {
  const result = sanitizeCanvasElements([createCanvasElement("text", "same"), createCanvasElement("line", "same")]);
  assert.deepEqual(result.map((e) => e.id), ["same", "same-2"]);
});

test("stops at the element limit", () => {
  const many = Array.from({ length: CANVAS_LIMITS.maxElements + 50 }, (_, i) => createCanvasElement("line", `l${i}`));
  assert.equal(sanitizeCanvasElements(many).length, CANVAS_LIMITS.maxElements);
});

test("background must be hex", () => {
  assert.equal(sanitizeCanvasBackground("#FAF7F0"), "#FAF7F0");
  assert.equal(sanitizeCanvasBackground("url(x)"), "#FFFFFF");
});
