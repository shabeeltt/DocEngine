import { test } from "node:test";
import assert from "node:assert/strict";
import { templateToFile, parseTemplateFile, templateFileName } from "../app/utils/templateFile";
import { DEFAULT_INVOICE_TEMPLATE, type TemplateModel } from "../app/utils/templateTypes";
import { createCanvasElement, type CanvasElement } from "../app/utils/canvasTypes";
import { compileTemplateToHtml, extractTemplateVariables, isSectionShown } from "../app/utils/templateCompiler";

test("a template survives export and import", () => {
  const back = parseTemplateFile(templateToFile(DEFAULT_INVOICE_TEMPLATE));
  assert.equal(back.name, DEFAULT_INVOICE_TEMPLATE.name);
  assert.deepEqual(back.sections, DEFAULT_INVOICE_TEMPLATE.sections);
  assert.deepEqual(back.sampleData, DEFAULT_INVOICE_TEMPLATE.sampleData);
});

test("bad files give a short reason", () => {
  assert.throws(() => parseTemplateFile("{"), /not valid JSON/);
  assert.throws(() => parseTemplateFile('{"name":"x"}'), /not a DocEngine template/);
  assert.throws(() => parseTemplateFile('{"sections":[{"type":"script","config":{}}]}'), /Section 1/);
});

test("repeated section ids are made unique", () => {
  const file = JSON.stringify({ sections: [
    { id: "a", type: "text_block", config: { content: "x" } },
    { id: "a", type: "text_block", config: { content: "y" } },
  ] });
  const ids = parseTemplateFile(file).sections.map((s) => s.id);
  assert.equal(new Set(ids).size, 2);
});

test("file name is plain", () => {
  assert.equal(templateFileName("Monthly Invoice!"), "monthly-invoice.docengine.json");
});

test("show only when hides a section with an empty value", async () => {
  const section = { id: "s", type: "text_block" as const, showWhen: "paid", config: { heading: "PAID", content: "thanks" } };
  assert.equal(isSectionShown(section, {}), false);
  assert.equal(isSectionShown(section, { paid: "no" }), false);
  assert.equal(isSectionShown(section, { paid: "yes" }), true);
  assert.deepEqual(extractTemplateVariables([section]), ["paid"]);

  const template = { ...DEFAULT_INVOICE_TEMPLATE, sections: [section] };
  assert.ok(!(await compileTemplateToHtml(template, {})).includes("PAID"));
  assert.ok((await compileTemplateToHtml(template, { paid: "yes" })).includes("PAID"));
});

test("a free design survives export and import", () => {
  const design: TemplateModel = {
    name: "Badge",
    pageSize: "A4",
    orientation: "landscape",
    layout: "canvas",
    background: "#FAF7F0",
    elements: [{ ...createCanvasElement("text", "t1"), content: "Hi {{name}}" } as CanvasElement],
    sections: [],
    sampleData: { name: "Asha" },
  };
  const back = parseTemplateFile(templateToFile(design));
  assert.equal(back.layout, "canvas");
  assert.equal(back.background, "#FAF7F0");
  assert.deepEqual(back.elements, design.elements);
  assert.deepEqual(back.sampleData, { name: "Asha" });
});

test("a free design file with unsafe values is cleaned on import", () => {
  const text = JSON.stringify({
    layout: "canvas",
    name: "x",
    elements: [{ type: "script", id: "a" }, { type: "text", id: "b", content: "ok", style: { color: "red;}" } }],
  });
  const back = parseTemplateFile(text);
  assert.equal(back.elements?.length, 1);
  assert.equal(back.elements?.[0].type === "text" && back.elements[0].style.color, "#2A3B5F");
});
