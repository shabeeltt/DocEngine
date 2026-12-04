import { TemplateSection, ItemsTableConfig } from "./templateTypes";
import { extractTemplateVariables } from "./templateCompiler";

// keys the template reads from the data: {{variables}} plus the data key of each item table
export function usedDataKeys(sections: TemplateSection[]): string[] {
  const tableKeys = sections
    .filter((s) => s.type === "items_table")
    .map((s) => (s.config as ItemsTableConfig).dataKey)
    .filter(Boolean);
  return Array.from(new Set([...extractTemplateVariables(sections), ...tableKeys]));
}

// compares the template with the test data, to show what is missing and what is never used
export function compareVariables(sections: TemplateSection[], data: Record<string, unknown>) {
  const used = usedDataKeys(sections);
  const provided = Object.keys(data);
  return {
    missing: used.filter((key) => !(key in data)),
    unused: provided.filter((key) => !used.includes(key)),
  };
}
