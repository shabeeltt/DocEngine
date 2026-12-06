import { SECTION_LABELS, SectionType, TemplateModel, TemplateSection } from "./templateTypes";
import { sanitizeCanvasBackground, sanitizeCanvasElements } from "./canvasSanitizer";

// a template saved as a .json file, so it can be backed up or moved to another account
export const TEMPLATE_FILE_VERSION = 1;

export function templateToFile(template: TemplateModel): string {
  if (template.layout === "canvas") {
    const file = {
      docengine_template: TEMPLATE_FILE_VERSION,
      layout: "canvas",
      name: template.name,
      description: template.description || "",
      pageSize: template.pageSize,
      orientation: template.orientation,
      background: template.background || "#FFFFFF",
      elements: template.elements || [],
      sampleData: template.sampleData || {},
    };
    return JSON.stringify(file, null, 2);
  }
  const file = {
    docengine_template: TEMPLATE_FILE_VERSION,
    name: template.name,
    description: template.description || "",
    pageSize: template.pageSize,
    orientation: template.orientation,
    fontFamily: template.fontFamily || "sans",
    primaryColor: template.primaryColor,
    accentColor: template.accentColor,
    sections: template.sections,
    sampleData: template.sampleData || {},
  };
  return JSON.stringify(file, null, 2);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// reads a file made by templateToFile. throws a short message when it is not one
export function parseTemplateFile(text: string): TemplateModel {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON.");
  }
  if (!isObject(raw)) {
    throw new Error("This is not a DocEngine template file.");
  }

  // free designs: elements are cleaned the same way as when they come from the database
  if (raw.layout === "canvas") {
    if (!Array.isArray(raw.elements)) throw new Error("This free design file has no elements.");
    return {
      name: typeof raw.name === "string" ? raw.name.slice(0, 120) : "",
      description: typeof raw.description === "string" ? raw.description : "",
      pageSize: raw.pageSize === "Letter" ? "Letter" : "A4",
      orientation: raw.orientation === "landscape" ? "landscape" : "portrait",
      layout: "canvas",
      elements: sanitizeCanvasElements(raw.elements),
      background: sanitizeCanvasBackground(raw.background),
      sections: [],
      sampleData: isObject(raw.sampleData) ? raw.sampleData : {},
    };
  }

  if (!Array.isArray(raw.sections)) {
    throw new Error("This is not a DocEngine template file.");
  }

  const sections: TemplateSection[] = raw.sections.map((s, i) => {
    if (!isObject(s) || !(String(s.type) in SECTION_LABELS) || !isObject(s.config)) {
      throw new Error(`Section ${i + 1} is not a known section type.`);
    }
    return {
      id: typeof s.id === "string" && s.id ? s.id : `sec_${i + 1}`,
      type: s.type as SectionType,
      ...(typeof s.showWhen === "string" && s.showWhen ? { showWhen: s.showWhen } : {}),
      config: s.config as unknown as TemplateSection["config"],
    };
  });

  // two sections with the same id would break selecting and reordering in the editor
  const seen = new Set<string>();
  sections.forEach((s, i) => {
    if (seen.has(s.id)) s.id = `${s.id}_${i + 1}`;
    seen.add(s.id);
  });

  const font = raw.fontFamily === "serif" || raw.fontFamily === "mono" ? raw.fontFamily : "sans";
  return {
    name: typeof raw.name === "string" ? raw.name.slice(0, 120) : "",
    description: typeof raw.description === "string" ? raw.description : "",
    pageSize: raw.pageSize === "Letter" ? "Letter" : "A4",
    orientation: raw.orientation === "landscape" ? "landscape" : "portrait",
    fontFamily: font,
    primaryColor: typeof raw.primaryColor === "string" ? raw.primaryColor : undefined,
    accentColor: typeof raw.accentColor === "string" ? raw.accentColor : undefined,
    sections,
    sampleData: isObject(raw.sampleData) ? raw.sampleData : {},
  };
}

// file name for an exported template, e.g. "monthly-invoice.docengine.json"
export function templateFileName(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${base || "template"}.docengine.json`;
}
