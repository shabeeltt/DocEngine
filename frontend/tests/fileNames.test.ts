import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFileName, makeFileNamesUnique, defaultFileNamePattern } from "../app/utils/fileNames";

test("pattern is filled from the row and made file safe", () => {
  const name = buildFileName("{{customer_name}}-{{invoice_no}}", { customer_name: "Acme Corp", invoice_no: "INV/1" }, 1);
  assert.equal(name, "Acme-Corp-INV-1.pdf");
});

test("row number and empty values", () => {
  assert.equal(buildFileName("doc-{{row}}", {}, 7), "doc-7.pdf");
  assert.equal(buildFileName("{{missing}}", {}, 3), "document-3.pdf");
});

test("repeated names get a number", () => {
  assert.deepEqual(makeFileNamesUnique(["a.pdf", "a.pdf", "b.pdf", "a.pdf"]), ["a.pdf", "a-2.pdf", "b.pdf", "a-3.pdf"]);
});

test("default pattern prefers an id-like variable", () => {
  assert.equal(defaultFileNamePattern(["customer_name", "invoice_no"]), "{{invoice_no}}");
  assert.equal(defaultFileNamePattern(["customer_name"]), "document-{{row}}");
});
