import { test } from "node:test";
import assert from "node:assert/strict";
import { checkBatchRows, describeRows, templateDataNeeds } from "../app/utils/batchDataChecks";
import { prepareUploadedRows } from "../app/utils/SpreadsheetFileParser";
import { compileTemplateToHtml, interpolateRawText, interpolateText } from "../app/utils/templateCompiler";
import { compileCanvasToHtml } from "../app/utils/canvasCompiler";
import { createCanvasElement, type CanvasElement } from "../app/utils/canvasTypes";
import type { TemplateModel } from "../app/utils/templateTypes";

const flowTemplate: TemplateModel = {
  name: "Invoice",
  pageSize: "A4",
  orientation: "portrait",
  sampleData: {},
  sections: [
    { id: "h", type: "header", config: { companyName: "{{company}}", documentTitle: "Invoice {{invoice_no}}" } },
    { id: "t", type: "items_table", config: { dataKey: "items", columns: [{ key: "description", label: "Item" }] } },
    { id: "c", type: "code_verification", config: { codeType: "barcode", value: "{{invoice_no}}" } },
    { id: "p", type: "text_block", showWhen: "paid_date", config: { content: "Paid on {{paid_date}}" } },
  ],
};

const variables = ["company", "invoice_no", "paid_date"];
const needs = templateDataNeeds(flowTemplate);
const run = (rows: Record<string, unknown>[], extra: Partial<Parameters<typeof checkBatchRows>[0]> = {}) =>
  checkBatchRows({ variables, needs, rows, upload: null, fileNamePattern: "{{invoice_no}}", ...extra });
const ids = (checks: { id: string }[]) => checks.map((c) => c.id);
const items = [{ description: "Design" }];

test("reads tables, codes and optional variables from a template", () => {
  assert.deepEqual(needs.optional, ["paid_date"]);
  assert.deepEqual(needs.tables, [{ key: "items", columnExample: "items.1.description" }]);
  assert.deepEqual(needs.codes, [{ kind: "barcode", value: "{{invoice_no}}", showWhen: undefined }]);
});

test("a clean batch has no checks", () => {
  assert.deepEqual(run([{ company: "Acme", invoice_no: "INV-1", items }]), []);
});

test("warns about variables with no column, but not about show-only-when ones as problems", () => {
  const checks = run([{ company: "", invoice_no: "INV-1", items }], {
    upload: { headers: ["invoice_no"], mapping: { invoice_no: "invoice_no" } },
  });
  const unmatched = checks.find((c) => c.id === "unmatched");
  assert.equal(unmatched?.level, "warning");
  assert.match(unmatched!.message, /company/);
  assert.equal(checks.find((c) => c.id === "unmatched-conditions")?.level, "note");
  // not repeated as "empty in every row"
  assert.ok(!ids(checks).includes("empty-company"));
});

test("lists the rows where a value is empty", () => {
  const rows = [1, 2, 3].map((n) => ({ company: n === 2 ? "  " : "Acme", invoice_no: `INV-${n}`, items }));
  const check = run(rows).find((c) => c.id === "empty-company");
  assert.equal(check?.message, "company is empty in row 2.");
});

test("an empty barcode, a missing table and odd barcode characters are warned", () => {
  const checks = run([
    { company: "Acme", invoice_no: "", items: [] },
    { company: "Acme", invoice_no: "FACTURE-É1", items: [] },
  ]);
  assert.ok(ids(checks).includes("code-empty-0"));
  assert.ok(ids(checks).includes("code-characters-0"));
  assert.equal(checks.find((c) => c.id === "table-items")?.level, "warning");
});

test("objects in a json row are flagged", () => {
  const checks = run([{ company: { name: "Acme" }, invoice_no: "INV-1", items }]);
  assert.ok(ids(checks).includes("object-company"));
  assert.ok(!ids(checks).includes("empty-company"));
});

test("file name problems: unknown variable and repeated names", () => {
  const rows = [
    { company: "Acme", invoice_no: "INV-1", items },
    { company: "Acme", invoice_no: "INV-1", items },
  ];
  const checks = run(rows, { fileNamePattern: "{{customer}}-{{invoice_no}}" });
  assert.ok(ids(checks).includes("file-name-unknown"));
  assert.ok(ids(checks).includes("file-name-repeats"));
});

test("columns nobody reads and a column used twice are noted", () => {
  const checks = run([{ company: "Acme", invoice_no: "Acme", items }], {
    upload: {
      headers: ["name", "items.1.description", "notes"],
      mapping: { company: "name", invoice_no: "name", paid_date: "" },
    },
  });
  assert.match(checks.find((c) => c.id === "unused-columns")!.message, /notes/);
  assert.ok(!checks.find((c) => c.id === "unused-columns")!.message.includes("items.1"));
  assert.ok(ids(checks).includes("shared-column-name"));
});

test("a code inside a hidden block is not reported as empty", () => {
  const template: TemplateModel = {
    ...flowTemplate,
    sections: [{ id: "c", type: "code_verification", showWhen: "paid", config: { codeType: "qr_code", value: "{{link}}" } }],
  };
  const checks = checkBatchRows({
    variables: ["paid", "link"],
    needs: templateDataNeeds(template),
    rows: [{ paid: "", link: "" }],
    fileNamePattern: "doc-{{row}}",
  });
  assert.ok(!ids(checks).some((id) => id.startsWith("code-empty")));
});

test("describes row numbers briefly", () => {
  assert.equal(describeRows([4]), "row 4");
  assert.equal(describeRows([1, 2, 3]), "rows 1, 2 and 3");
  assert.equal(describeRows([1, 2, 3, 4, 5, 6, 7]), "rows 1, 2, 3, 4, 5 and 2 more");
});

test("uploaded rows: blank rows are dropped, non-object rows are refused", () => {
  const result = prepareUploadedRows([{ a: "1" }, { a: "  ", b: "" }, { a: null }]);
  assert.equal(result.rows.length, 1);
  assert.equal(result.blankRows, 2);
  assert.throws(() => prepareUploadedRows([{ a: 1 }, "text"]), /Row 2/);
  assert.throws(() => prepareUploadedRows([]), /non-empty/);
  assert.throws(() => prepareUploadedRows([{ a: "" }]), /empty/);
});

test("null prints nothing and objects never print as [object Object]", () => {
  const data = { a: null, b: { x: 1 }, c: ["x", "y"], d: 0 };
  assert.equal(interpolateRawText("[{{a}}][{{b}}][{{c}}][{{d}}]", data), "[][][x, y][0]");
  assert.equal(interpolateText("[{{a}}][{{b}}]", data), "[][]");
});

test("an empty code value draws no code in the pdf", async () => {
  const withValue = await compileTemplateToHtml(flowTemplate, { invoice_no: "INV-1" });
  const empty = await compileTemplateToHtml(flowTemplate, { invoice_no: "" });
  assert.match(withValue, /<svg/);
  assert.doesNotMatch(empty, /<svg/);

  const qr = { ...createCanvasElement("qr_code", "q"), value: "{{link}}" } as CanvasElement;
  const bar = { ...createCanvasElement("barcode", "b"), value: "{{id}}" } as CanvasElement;
  const canvas: TemplateModel = { ...flowTemplate, layout: "canvas", sections: [], elements: [qr, bar] };
  const html = await compileCanvasToHtml(canvas, { link: " ", id: null });
  assert.doesNotMatch(html, /<img/);
});
