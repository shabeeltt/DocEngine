// checks a batch before it runs, so problems show up as a list instead of as wrong pdfs.
// nothing here blocks the batch: every item is a warning or a note the user can act on.

import { interpolateRawText, isVariableFilled, valueText } from "./templateCompiler";
import { buildFileName } from "./fileNames";
import type { CodeVerificationConfig, ItemsTableConfig, TemplateModel } from "./templateTypes";

export interface TemplateDataNeeds {
  // variables only used as "show only when", so an empty value is expected
  optional: string[];
  // data keys of item tables, filled from items.1.field columns
  tables: { key: string; columnExample: string }[];
  // qr codes and barcodes with the text they are made from
  codes: { kind: "qr_code" | "barcode"; value: string; showWhen?: string }[];
}

export interface BatchCheck {
  id: string;
  level: "warning" | "note";
  message: string;
}

export interface BatchCheckInput {
  variables: string[];
  needs: TemplateDataNeeds;
  rows: Record<string, unknown>[];
  // present after a file upload: the file's columns and which column feeds each variable
  upload?: { headers: string[]; mapping: Record<string, string> } | null;
  fileNamePattern: string;
}

// the api refuses tables longer than this, see /api/generate-pdf
export const MAX_TABLE_ROWS = 500;
// longer barcodes get bars too thin to scan at a normal printed size
export const LONG_BARCODE = 40;
// a qr code with medium error correction holds about 2300 bytes, keep a margin
export const LONG_QR_BYTES = 2000;
// batches above this size take long enough to deserve a reminder to keep the tab open
export const LARGE_BATCH = 200;

const VARIABLE_TOKEN = /\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g;

export function templateDataNeeds(template: TemplateModel): TemplateDataNeeds {
  const conditions = new Set<string>();
  // the printed text of each block, with the variable that block is shown for
  const blocks: { text: string; showWhen?: string }[] = [];
  const tables: TemplateDataNeeds["tables"] = [];
  const codes: TemplateDataNeeds["codes"] = [];

  if (template.layout === "canvas") {
    for (const element of template.elements || []) {
      if (element.showWhen) conditions.add(element.showWhen);
      blocks.push({ text: JSON.stringify({ ...element, showWhen: undefined }), showWhen: element.showWhen });
      if (element.type === "qr_code" || element.type === "barcode") {
        codes.push({ kind: element.type, value: element.value || "", showWhen: element.showWhen });
      }
    }
  } else {
    for (const section of template.sections || []) {
      if (section.showWhen) conditions.add(section.showWhen);
      blocks.push({ text: JSON.stringify(section.config), showWhen: section.showWhen });
      if (section.type === "items_table") {
        const cfg = section.config as ItemsTableConfig;
        if (cfg.dataKey) {
          const firstColumn = cfg.columns?.[0]?.key || "description";
          tables.push({ key: cfg.dataKey, columnExample: `${cfg.dataKey}.1.${firstColumn}` });
        }
      }
      if (section.type === "code_verification") {
        const cfg = section.config as CodeVerificationConfig;
        codes.push({ kind: cfg.codeType === "barcode" ? "barcode" : "qr_code", value: cfg.value || "", showWhen: section.showWhen });
      }
    }
  }

  // a "show only when" variable may be empty, unless it is also printed somewhere that shows without it.
  // printing it inside its own block is fine: that block is hidden when it is empty.
  const printedElsewhere = new Set<string>();
  for (const block of blocks) {
    for (const match of block.text.matchAll(VARIABLE_TOKEN)) {
      if (match[1] !== block.showWhen) printedElsewhere.add(match[1]);
    }
  }
  const optional = Array.from(conditions).filter((name) => !printedElsewhere.has(name));
  return { optional, tables, codes };
}

export function isEmptyValue(value: unknown): boolean {
  if (Array.isArray(value)) return value.length === 0;
  return valueText(value).trim() === "";
}

// "row 2", "rows 2, 5 and 9", "rows 2, 5, 9, 11, 14 and 20 more"
export function describeRows(rowNumbers: number[], shown = 5): string {
  if (rowNumbers.length === 1) return `row ${rowNumbers[0]}`;
  const head = rowNumbers.slice(0, shown);
  const rest = rowNumbers.length - head.length;
  if (rest > 0) return `rows ${head.join(", ")} and ${rest} more`;
  return `rows ${head.slice(0, -1).join(", ")} and ${head[head.length - 1]}`;
}

function isPlainObject(value: unknown): boolean {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function quoteList(names: string[]): string {
  return names.join(", ");
}

// characters a code 128 barcode can hold: printable ascii from space to ~
function unsupportedBarcodeCharacters(text: string): string[] {
  const found = new Set<string>();
  for (const character of text) {
    const code = character.codePointAt(0) || 0;
    if (code < 32 || code > 126) found.add(character);
  }
  return Array.from(found);
}

export function checkBatchRows(input: BatchCheckInput): BatchCheck[] {
  const { variables, needs, rows, upload, fileNamePattern } = input;
  const checks: BatchCheck[] = [];
  const tableKeys = new Set(needs.tables.map((t) => t.key));
  const optional = new Set(needs.optional);
  const plainVariables = variables.filter((v) => !tableKeys.has(v));

  if (rows.length === 0) {
    checks.push({ id: "no-rows", level: "warning", message: "There are no rows to make PDFs from." });
    return checks;
  }

  // variables with no column in the uploaded file
  const unmatched = new Set<string>();
  if (upload) {
    for (const variable of plainVariables) {
      if (!upload.mapping[variable]) unmatched.add(variable);
    }
    const required = plainVariables.filter((v) => unmatched.has(v) && !optional.has(v));
    const conditional = plainVariables.filter((v) => unmatched.has(v) && optional.has(v));
    if (required.length > 0) {
      checks.push({
        id: "unmatched",
        level: "warning",
        message: `No column for ${quoteList(required)}. ${required.length === 1 ? "It" : "They"} will be empty in every PDF. Choose a column in Column mapping, or add one to the file.`,
      });
    }
    if (conditional.length > 0) {
      checks.push({
        id: "unmatched-conditions",
        level: "note",
        message: `No column for ${quoteList(conditional)}, so the parts shown only when ${conditional.length === 1 ? "it is" : "they are"} filled in will be hidden in every PDF.`,
      });
    }
  }

  // one column feeding two variables is usually a wrong automatic match
  if (upload) {
    const byColumn = new Map<string, string[]>();
    for (const variable of plainVariables) {
      const column = upload.mapping[variable];
      if (column) byColumn.set(column, [...(byColumn.get(column) || []), variable]);
    }
    for (const [column, names] of byColumn) {
      if (names.length < 2) continue;
      checks.push({
        id: `shared-column-${column}`,
        level: "note",
        message: `The column ${column} fills ${quoteList(names)}. Check Column mapping if that is not intended.`,
      });
    }
  }

  // empty values row by row
  for (const variable of plainVariables) {
    if (unmatched.has(variable) || optional.has(variable)) continue;
    // objects are reported on their own below
    const emptyRows = rows.flatMap((row, i) => (isEmptyValue(row[variable]) && !isPlainObject(row[variable]) ? [i + 1] : []));
    if (emptyRows.length === 0) continue;
    const everywhere = emptyRows.length === rows.length;
    checks.push({
      id: `empty-${variable}`,
      level: "warning",
      message: everywhere
        ? `${variable} is empty in every row.`
        : `${variable} is empty in ${describeRows(emptyRows)}.`,
    });
  }

  // values that cannot be printed as text, such as an object inside a json row
  for (const variable of plainVariables) {
    const objectRows = rows.flatMap((row, i) => {
      return isPlainObject(row[variable]) ? [i + 1] : [];
    });
    if (objectRows.length > 0) {
      checks.push({
        id: `object-${variable}`,
        level: "warning",
        message: `${variable} holds a group of values instead of text in ${describeRows(objectRows)}, so it will print as empty.`,
      });
    }
  }

  // item tables
  for (const table of needs.tables) {
    const emptyRows = rows.flatMap((row, i) => (isEmptyValue(row[table.key]) ? [i + 1] : []));
    if (emptyRows.length === rows.length) {
      checks.push({
        id: `table-${table.key}`,
        level: "warning",
        message: `The ${table.key} table has no rows. Add columns like ${table.columnExample} to fill it.`,
      });
    } else if (emptyRows.length > 0) {
      checks.push({
        id: `table-${table.key}`,
        level: "note",
        message: `The ${table.key} table is empty in ${describeRows(emptyRows)}.`,
      });
    }
    const longRows = rows.flatMap((row, i) => {
      const value = row[table.key];
      return Array.isArray(value) && value.length > MAX_TABLE_ROWS ? [i + 1] : [];
    });
    if (longRows.length > 0) {
      checks.push({
        id: `table-long-${table.key}`,
        level: "warning",
        message: `The ${table.key} table has more than ${MAX_TABLE_ROWS} lines in ${describeRows(longRows)}. Those PDFs will fail.`,
      });
    }
  }

  // qr codes and barcodes, checked with the text each row will really produce
  needs.codes.forEach((code, codeIndex) => {
    const name = code.kind === "barcode" ? "Barcode" : "QR code";
    // rows where the code's block is hidden are skipped, empty is expected there
    const shown = rows.map((row) => !code.showWhen || isVariableFilled(row, code.showWhen));
    const values = rows.map((row, i) => (shown[i] ? interpolateRawText(code.value, row) : ""));
    const emptyRows = values.flatMap((v, i) => (shown[i] && v.trim() === "" ? [i + 1] : []));
    if (emptyRows.length > 0) {
      checks.push({
        id: `code-empty-${codeIndex}`,
        level: "warning",
        message:
          emptyRows.length === rows.length && rows.length > 1
            ? `${name} has no value in any row, so no ${name.toLowerCase()} will be printed.`
            : `${name} has no value in ${describeRows(emptyRows)}, so ${emptyRows.length === 1 ? "that PDF" : "those PDFs"} will have no ${name.toLowerCase()}.`,
      });
    }
    const unresolved = values.flatMap((v, i) => (/\{\{[^}]*\}\}/.test(v) ? [i + 1] : []));
    if (unresolved.length > 0) {
      checks.push({
        id: `code-unresolved-${codeIndex}`,
        level: "warning",
        message: `${name} in ${describeRows(unresolved)} still contains a {{variable}} with no value, and it will be printed into the code as is.`,
      });
    }
    if (code.kind === "barcode") {
      const bad = new Set<string>();
      const badRows = values.flatMap((v, i) => {
        const characters = unsupportedBarcodeCharacters(v);
        characters.forEach((c) => bad.add(c));
        return characters.length > 0 ? [i + 1] : [];
      });
      if (badRows.length > 0) {
        const sample = Array.from(bad).slice(0, 5).map((c) => (c.trim() === "" ? "a line break or tab" : c));
        checks.push({
          id: `code-characters-${codeIndex}`,
          level: "warning",
          message: `Barcode in ${describeRows(badRows)} has characters a barcode cannot hold (${sample.join(" ")}). They will be read as ?. Use plain letters, numbers and symbols, or a QR code.`,
        });
      }
      const longRows = values.flatMap((v, i) => (v.length > LONG_BARCODE ? [i + 1] : []));
      if (longRows.length > 0) {
        checks.push({
          id: `code-long-${codeIndex}`,
          level: "note",
          message: `Barcode in ${describeRows(longRows)} is longer than ${LONG_BARCODE} characters, so the bars get thin and may not scan when printed small.`,
        });
      }
    } else {
      const encoder = new TextEncoder();
      const longRows = values.flatMap((v, i) => (encoder.encode(v).length > LONG_QR_BYTES ? [i + 1] : []));
      if (longRows.length > 0) {
        checks.push({
          id: `code-long-${codeIndex}`,
          level: "warning",
          message: `QR code in ${describeRows(longRows)} is too long to fit in a QR code, so those PDFs will have none.`,
        });
      }
    }
  });

  // file names
  const known = new Set([...variables, "row", ...(upload?.headers || [])]);
  const unknownInPattern = Array.from(fileNamePattern.matchAll(VARIABLE_TOKEN), (m) => m[1]).filter((n) => !known.has(n));
  if (unknownInPattern.length > 0) {
    checks.push({
      id: "file-name-unknown",
      level: "warning",
      message: `The file name uses ${unknownInPattern.map((n) => `{{${n}}}`).join(", ")}, which is not a variable or column, so that part will be empty.`,
    });
  }
  const names = rows.map((row, i) => buildFileName(fileNamePattern, row, i + 1));
  const repeated = names.length - new Set(names).size;
  if (repeated > 0) {
    checks.push({
      id: "file-name-repeats",
      level: "note",
      message: `${repeated} ${repeated === 1 ? "file name repeats" : "file names repeat"}, so -2, -3 will be added in the zip. Add {{row}} or an id to the file name to tell them apart.`,
    });
  }

  // columns in the file that nothing reads, often a typo in a header
  if (upload) {
    const used = new Set(Object.values(upload.mapping));
    const unused = upload.headers.filter((header) => {
      if (used.has(header) || variables.includes(header)) return false;
      const parts = header.split(".");
      return !(parts.length === 3 && tableKeys.has(parts[0]));
    });
    if (unused.length > 0) {
      checks.push({
        id: "unused-columns",
        level: "note",
        message: `${unused.length === 1 ? "Column" : "Columns"} not used by the template: ${quoteList(unused.slice(0, 8))}${unused.length > 8 ? ` and ${unused.length - 8} more` : ""}.`,
      });
    }
  }

  if (rows.length > LARGE_BATCH) {
    checks.push({
      id: "large-batch",
      level: "note",
      message: `${rows.length} rows is a large batch. The PDFs are made in this tab, so keep it open until it finishes.`,
    });
  }

  return checks;
}
