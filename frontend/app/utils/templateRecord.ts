// turns a row from the templates table into a template model, the same way everywhere it is read.
// a row without a layout is a flow template, so older templates load exactly as before.

import { sanitizeCanvasBackground, sanitizeCanvasElements } from "./canvasSanitizer";
import { extractCanvasVariables } from "./canvasCompiler";
import { extractTemplateVariables } from "./templateCompiler";
import type { TemplateLayout, TemplateModel } from "./templateTypes";

export interface TemplateRecord {
  id: string;
  name: string;
  description?: string | null;
  page_size?: string | null;
  orientation?: string | null;
  schema_json?: Record<string, unknown> | null;
  sample_data?: Record<string, unknown> | null;
}

export function templateLayout(schema: Record<string, unknown> | null | undefined): TemplateLayout {
  return schema?.layout === "canvas" ? "canvas" : "flow";
}

export function templateRecordToModel(record: TemplateRecord): TemplateModel & { id: string } {
  const schema = record.schema_json || {};
  const layout = templateLayout(schema);
  const model: TemplateModel & { id: string } = {
    id: record.id,
    name: record.name,
    description: record.description || "",
    pageSize: record.page_size === "Letter" ? "Letter" : "A4",
    orientation: record.orientation === "landscape" ? "landscape" : "portrait",
    fontFamily: (schema.fontFamily as TemplateModel["fontFamily"]) || "sans",
    primaryColor: (schema.primaryColor as string) || "#2A3B5F",
    accentColor: (schema.accentColor as string) || "#D98F56",
    sections: Array.isArray(schema.sections) ? (schema.sections as TemplateModel["sections"]) : [],
    sampleData: record.sample_data || {},
  };
  if (layout === "canvas") {
    model.layout = "canvas";
    model.elements = sanitizeCanvasElements(schema.elements);
    model.background = sanitizeCanvasBackground(schema.background);
  }
  return model;
}

// what the editor saves into the schema_json column
export function templateModelToSchemaJson(template: TemplateModel): Record<string, unknown> {
  if (template.layout === "canvas") {
    return {
      layout: "canvas",
      elements: sanitizeCanvasElements(template.elements),
      background: sanitizeCanvasBackground(template.background),
      sections: [],
    };
  }
  return {
    sections: template.sections,
    primaryColor: template.primaryColor || "#2A3B5F",
    accentColor: template.accentColor || "#D98F56",
    fontFamily: template.fontFamily || "sans",
  };
}

// every variable the template reads, for spreadsheet columns, the console list and the api docs
export function templateVariableNames(template: TemplateModel): string[] {
  return template.layout === "canvas"
    ? extractCanvasVariables(template.elements)
    : extractTemplateVariables(template.sections);
}

// "3 sections" or "14 elements", for the console list
export function templatePartCount(template: TemplateModel): { count: number; noun: string } {
  if (template.layout === "canvas") {
    const count = template.elements?.length || 0;
    return { count, noun: count === 1 ? "element" : "elements" };
  }
  const count = template.sections.length;
  return { count, noun: count === 1 ? "section" : "sections" };
}
