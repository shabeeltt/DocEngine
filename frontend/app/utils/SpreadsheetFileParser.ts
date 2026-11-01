import * as XLSX from "xlsx";
import JSZip from "jszip";

export interface ParsedSpreadsheetResult {
  headers: string[];
  rows: Record<string, any>[];
  totalRows: number;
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
    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error("JSON file must contain a non-empty array of row objects.");
    }

    const headers = Array.from(
      new Set(parsed.flatMap((item) => (typeof item === "object" && item !== null ? Object.keys(item) : [])))
    );

    return {
      headers,
      rows: parsed,
      totalRows: parsed.length,
    };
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
  const rawRows: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, {
    defval: "",
    raw: false,
  });

  if (rawRows.length === 0) {
    throw new Error("No data rows found in the spreadsheet.");
  }

  // extract all unique headers from rows
  const headers = Array.from(
    new Set(rawRows.flatMap((row) => Object.keys(row)))
  );

  return {
    headers,
    rows: rawRows,
    totalRows: rawRows.length,
  };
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

  const rawRows: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, {
    defval: "",
    raw: false,
  });

  if (rawRows.length === 0) {
    throw new Error("No valid data rows found in text.");
  }

  const headers = Array.from(
    new Set(rawRows.flatMap((row) => Object.keys(row)))
  );

  return {
    headers,
    rows: rawRows,
    totalRows: rawRows.length,
  };
}

// generate pre-formatted downloadable sample excel or csv template for users
export function exportSampleSpreadsheet(
  variables: string[],
  sampleData: Record<string, any> = {},
  format: "xlsx" | "csv" = "xlsx",
  filenamePrefix: string = "template"
): void {
  // headers are the variables without curly braces
  const headers = variables.length > 0 ? variables : ["customer_name", "invoice_no", "amount"];

  // sample row 1 uses sampleData or sensible defaults
  const sampleRow: Record<string, any> = {};
  headers.forEach((key) => {
    sampleRow[key] = sampleData[key] !== undefined ? sampleData[key] : `Sample ${key.replace(/_/g, " ")}`;
  });

  const worksheetData = [sampleRow];
  const worksheet = XLSX.utils.json_to_sheet(worksheetData, { header: headers });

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
