import { test } from "node:test";
import assert from "node:assert/strict";
import { compareVariables } from "../app/utils/templateVariables";
import { TemplateSection } from "../app/utils/templateTypes";

const sections: TemplateSection[] = [
  { id: "a", type: "header", config: { companyName: "{{company}}", documentTitle: "Invoice {{invoice_no}}" } },
  { id: "b", type: "items_table", config: { dataKey: "items", columns: [] } },
];

test("finds variables missing from the test data and keys never used", () => {
  const result = compareVariables(sections, { company: "Acme", items: [], extra: "x" });
  assert.deepEqual(result.missing, ["invoice_no"]);
  assert.deepEqual(result.unused, ["extra"]);
});
