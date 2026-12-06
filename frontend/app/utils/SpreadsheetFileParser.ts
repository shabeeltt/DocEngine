import * as XLSX from "xlsx";
import JSZip from "jszip";

export interface ParsedSpreadsheetResult {
  headers: string[];
  rows: Record<string, unknown>[];
  totalRows: number;
  // rows with nothing filled in, left out of rows
  blankRows: number;
}

// checks that every row is an object and drops rows where every cell is empty
export function prepareUploadedRows(input: unknown): ParsedSpreadsheetResult {
  if (!Array.isArray(input) || input.length === 0) {
    throw new Error("The data must be a non-empty list of rows.");
  }
  const rows: Record<string, unknown>[] = [];
  let blankRows = 0;
  input.forEach((row, index) => {
    if (row === null || typeof row !== "object" || Array.isArray(row)) {
      throw new Error(`Row ${index + 1} is not a set of named values. Each row must look like { "name": "value" }.`);
    }
    const values = Object.values(row as Record<string, unknown>);
    const isBlank = values.every((v) => v === null || v === undefined || String(v).trim() === "");
    if (isBlank) blankRows++;
    else rows.push(row as Record<string, unknown>);
  });
  if (rows.length === 0) {
    throw new Error("Every row is empty.");
  }
  const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  return { headers, rows, totalRows: rows.length, blankRows };
}

// normalize string for fuzzy column-to-variable matching
export function normalizeToken(token: string): string {
  return token.toLowerCase().replace(/[^a-z0-9]/g, "");
}

// common synonyms for standard business document variables
const VARIABLE_SYNONYMS: Record<string, string[]> = {
  invoice_no: ["invoice", "invoiceno", "invoicenum", "invoicenumber", "bill", "billno", "billnum", "orderid", "id", "slno", "serial", "number", "no"],
  grand_total: ["total", "amount", "price", "grandtotal", "totalamount", "sum", "netamount", "subtotal", "cost", "value", "balance"],
  payment_notes: ["notes", "paymentnotes", "remarks", "comment", "comments", "description", "terms", "message", "memo", "note"],
  customer_name: ["name", "customer", "customername", "client", "clientname", "buyer", "recipient", "account", "user"],
  customer_email: ["email", "mail", "customeremail", "clientemail", "contact", "emailaddress"],
  issue_date: ["date", "invoicedate", "created", "billingdate", "time", "day", "issuedate"],
};

// auto-match spreadsheet column headers to template variable placeholders
export function createColumnVariableMapping(
  headers: string[],
  variables: string[]
): Record<string, string> {
  const mapping: Record<string, string> = {};

  variables.forEach((variable) => {
    const normVar = normalizeToken(variable);
    const synonyms = VARIABLE_SYNONYMS[variable] || [];

    // 1. check exact normalized match
    let matchedHeader = headers.find((h) => normalizeToken(h) === normVar);

    // 2. check substring match
    if (!matchedHeader) {
      matchedHeader = headers.find((h) => {
        const normH = normalizeToken(h);
        return normH.length > 2 && (normH.includes(normVar) || normVar.includes(normH));
      });
    }

    // 3. check synonyms
    if (!matchedHeader && synonyms.length > 0) {
      matchedHeader = headers.find((h) => {
        const normH = normalizeToken(h);
        return synonyms.some((syn) => normH === syn || normH.includes(syn) || syn.includes(normH));
      });
    }

    if (matchedHeader) {
      mapping[variable] = matchedHeader;
    }
  });

  return mapping;
}

// parse spreadsheet file supporting excel (.xlsx, .xls), csv, and json formats
export async function parseSpreadsheetFile(file: File): Promise<ParsedSpreadsheetResult> {
  const fileName = file.name.toLowerCase();

  // 1. handle json format
  if (fileName.endsWith(".json")) {
    const text = await file.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("The JSON file could not be read. Check for a missing comma or quote.");
    }
    return prepareUploadedRows(parsed);
  }

  // 2. handle excel (.xlsx, .xls) and text csv/tsv formats using SheetJS
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });

  if (workbook.SheetNames.length === 0) {
    throw new Error("Spreadsheet contains no sheets.");
  }

  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];

  // read as array of objects with raw values
  const rawRows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(worksheet, {
    defval: "",
    raw: false,
  });

  if (rawRows.length === 0) {
    throw new Error("No data rows found in the spreadsheet.");
  }

  return prepareUploadedRows(rawRows);
}

// parse raw text string (csv, tsv) using SheetJS to properly handle commas, quotes, and line breaks
export function parseSpreadsheetText(rawText: string): ParsedSpreadsheetResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error("No data provided. Please paste CSV or TSV text.");
  }

  const workbook = XLSX.read(trimmed, { type: "string" });
  if (workbook.SheetNames.length === 0) {
    throw new Error("Could not parse table data from provided text.");
  }

  const firstSheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[firstSheetName];

  const rawRows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(worksheet, {
    defval: "",
    raw: false,
  });

  if (rawRows.length === 0) {
    throw new Error("No valid data rows found in text.");
  }

  return prepareUploadedRows(rawRows);
}

// spreadsheet rows are flat, so table rows use columns named "table.row.field".
// example: "items.1.description" and "items.1.amount" become data.items[0] = { description, amount }.
// every other column is copied as a normal variable. empty table rows are dropped.
export function groupTableColumns(row: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const tables: Record<string, Record<string, unknown>[]> = {};

  for (const [column, value] of Object.entries(row)) {
    const parts = column.split(".");
    const rowNumber = Number(parts[1]);

    if (parts.length !== 3 || !Number.isInteger(rowNumber) || rowNumber < 1) {
      result[column] = value;
      continue;
    }

    const [tableKey, , field] = parts;
    if (!tables[tableKey]) tables[tableKey] = [];
    const tableRow = tables[tableKey][rowNumber - 1] || {};
    tableRow[field] = value;
    tables[tableKey][rowNumber - 1] = tableRow;
  }

  for (const [tableKey, rows] of Object.entries(tables)) {
    result[tableKey] = rows.filter(
      (r) => r && Object.values(r).some((v) => v !== "" && v !== null && v !== undefined)
    );
  }

  return result;
}

// the reverse of groupTableColumns, used for the sample download:
// data.items = [{ amount: 5 }] becomes { "items.1.amount": 5 }
function flattenTableColumns(data: Record<string, unknown>): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!Array.isArray(value)) continue;
    value.forEach((tableRow, index) => {
      if (!tableRow || typeof tableRow !== "object") return;
      for (const [field, cell] of Object.entries(tableRow)) {
        flat[`${key}.${index + 1}.${field}`] = cell;
      }
    });
  }
  return flat;
}

// generate pre-formatted downloadable sample excel or csv template for users
export function exportSampleSpreadsheet(
  variables: string[],
  sampleData: Record<string, unknown> = {},
  format: "xlsx" | "csv" = "xlsx",
  filenamePrefix: string = "template"
): void {
  // headers are the variables without curly braces
  const headers = variables.length > 0 ? variables : ["customer_name", "invoice_no", "amount"];

  // sample row 1 uses sampleData or sensible defaults
  const sampleRow: Record<string, unknown> = {};
  headers.forEach((key) => {
    sampleRow[key] = sampleData[key] !== undefined ? sampleData[key] : `Sample ${key.replace(/_/g, " ")}`;
  });

  // add item table columns (items.1.description, ...) from the sample data
  const tableColumns = flattenTableColumns(sampleData);
  Object.assign(sampleRow, tableColumns);
  const allHeaders = [...headers, ...Object.keys(tableColumns)];

  const worksheetData = [sampleRow];
  const worksheet = XLSX.utils.json_to_sheet(worksheetData, { header: allHeaders });

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "BatchData");

  const cleanPrefix = filenamePrefix.toLowerCase().replace(/[^a-z0-9]/g, "-");
  const fullFilename = `${cleanPrefix}-data-template.${format}`;

  if (format === "csv") {
    XLSX.writeFile(workbook, fullFilename, { bookType: "csv" });
  } else {
    XLSX.writeFile(workbook, fullFilename, { bookType: "xlsx" });
  }
}

// bundle rendered pdf blobs into a single downloadable zip archive
export async function downloadBatchZipArchive(
  items: { filename: string; blob: Blob }[],
  zipFilename: string = "rendered-documents.zip"
): Promise<void> {
  const zip = new JSZip();
  const seenFilenames = new Map<string, number>();

  items.forEach((item, idx) => {
    let finalFilename = item.filename;
    const count = seenFilenames.get(finalFilename) || 0;
    seenFilenames.set(finalFilename, count + 1);

    // deduplicate file name collisions so files in the zip do not overwrite each other
    if (count > 0) {
      const dotIndex = finalFilename.lastIndexOf(".");
      if (dotIndex !== -1) {
        finalFilename = `${finalFilename.substring(0, dotIndex)}-${idx + 1}${finalFilename.substring(dotIndex)}`;
      } else {
        finalFilename = `${finalFilename}-${idx + 1}`;
      }
    }

    zip.file(finalFilename, item.blob);
  });

  const zipBlob = await zip.generateAsync({ type: "blob" });

  const downloadUrl = URL.createObjectURL(zipBlob);
  const anchor = document.createElement("a");
  anchor.href = downloadUrl;
  anchor.download = zipFilename.endsWith(".zip") ? zipFilename : `${zipFilename}.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(downloadUrl);
}
