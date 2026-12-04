import { test } from "node:test";
import assert from "node:assert/strict";
import { groupTableColumns } from "../app/utils/SpreadsheetFileParser";

test("table columns become an array of rows", () => {
  const data = groupTableColumns({
    invoice_no: "INV-1",
    "items.1.description": "Design",
    "items.1.amount": "$100",
    "items.2.description": "Hosting",
    "items.2.amount": "$20",
  });
  assert.deepEqual(data, {
    invoice_no: "INV-1",
    items: [
      { description: "Design", amount: "$100" },
      { description: "Hosting", amount: "$20" },
    ],
  });
});

test("empty table rows are dropped", () => {
  const data = groupTableColumns({
    "items.1.description": "Design",
    "items.2.description": "",
  });
  assert.deepEqual(data.items, [{ description: "Design" }]);
});

test("columns with dots that are not table cells stay as they are", () => {
  const data = groupTableColumns({ "version.number": "1.2", "a.b.c": "x" });
  assert.deepEqual(data, { "version.number": "1.2", "a.b.c": "x" });
});
