import { test } from "node:test";
import assert from "node:assert/strict";
import {
  escapeHtml,
  interpolateText,
  extractTemplateVariables,
  safeColor,
  safeImageUrl,
  wantsPageNumbers,
  compileTemplateToHtml,
} from "../app/utils/templateCompiler";
import { TemplateModel } from "../app/utils/templateTypes";

// a small template used by several tests
function makeTemplate(overrides: Partial<TemplateModel> = {}): TemplateModel {
  return {
    name: "Test",
    pageSize: "A4",
    orientation: "portrait",
    sampleData: {},
    sections: [
      { id: "h", type: "header", config: { companyName: "{{company}}", documentTitle: "INVOICE" } },
    ],
    ...overrides,
  };
}

test("escapeHtml escapes tags and quotes", () => {
  assert.equal(escapeHtml(`<b>"x" & 'y'</b>`), "&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;");
});

test("interpolateText fills values and escapes them", () => {
  assert.equal(interpolateText("Hi {{name}}", { name: "<script>" }), "Hi &lt;script&gt;");
});

test("interpolateText leaves unknown variables as written", () => {
  assert.equal(interpolateText("Hi {{missing}}", {}), "Hi {{missing}}");
});

test("numbered variables read plain keys", () => {
  assert.equal(interpolateText("{{1}} to {{2}}", { "1": "A", "2": "B" }), "A to B");
});

test("extractTemplateVariables returns unique names", () => {
  const vars = extractTemplateVariables([{ a: "{{x}} {{y}}" }, { b: "{{x}}" }]);
  assert.deepEqual(vars, ["x", "y"]);
});

test("safeColor only accepts six digit hex", () => {
  assert.equal(safeColor("#AABBCC", "#000000"), "#AABBCC");
  assert.equal(safeColor('red"><script>', "#000000"), "#000000");
  assert.equal(safeColor(undefined, "#000000"), "#000000");
});

test("safeImageUrl only accepts https and inline images", () => {
  assert.equal(safeImageUrl("https://example.com/logo.png"), "https://example.com/logo.png");
  assert.equal(safeImageUrl("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  assert.equal(safeImageUrl("http://example.com/logo.png"), "");
  assert.equal(safeImageUrl("javascript:alert(1)"), "");
});

test("compiled html escapes data and drops unsafe colors", async () => {
  const html = await compileTemplateToHtml(makeTemplate({ primaryColor: "red;}</style><script>" }), {
    company: "<img src=x>",
  });
  assert.ok(html.includes("&lt;img src=x&gt;"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("#2A3B5F"));
});

test("footer section renders notes and asks for page numbers", async () => {
  const template = makeTemplate({
    sections: [{ id: "f", type: "footer", config: { notes: "Thanks {{name}}", showPageNumbers: true } }],
  });
  const html = await compileTemplateToHtml(template, { name: "Ana" });
  assert.ok(html.includes("Thanks Ana"));
  assert.equal(wantsPageNumbers(template), true);
  assert.equal(wantsPageNumbers(makeTemplate()), false);
});
