// file names for batch pdfs, built from a pattern like "{{customer_name}}-{{invoice_no}}".
// {{row}} is the row number.

export function buildFileName(pattern: string, data: Record<string, unknown>, row: number): string {
  const filled = pattern.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_match, key: string) =>
    key === "row" ? String(row) : String(data[key] ?? "")
  );
  // keep letters, numbers, dots, dashes and underscores, everything else becomes a dash
  const safe = filled
    .replace(/[^a-zA-Z0-9_.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return `${safe || `document-${row}`}.pdf`;
}

// adds -2, -3 to names that repeat so files in a zip never overwrite each other
export function makeFileNamesUnique(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const count = (seen.get(name) || 0) + 1;
    seen.set(name, count);
    return count === 1 ? name : name.replace(/\.pdf$/, `-${count}.pdf`);
  });
}

// a sensible starting pattern: an id-like variable if the template has one, otherwise the row number
export function defaultFileNamePattern(variables: string[]): string {
  const idLike = variables.find((v) => /(^|_)(no|number|id|code)$/i.test(v));
  return idLike ? `{{${idLike}}}` : "document-{{row}}";
}
