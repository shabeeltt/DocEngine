// starting points for free designs, offered in the create template dialog

import { createCanvasElement, DEFAULT_TEXT_STYLE, type CanvasElement, type TextStyle } from "./canvasTypes";
import type { TemplateModel } from "./templateTypes";

function text(id: string, name: string, content: string, x: number, y: number, width: number, height: number, style: Partial<TextStyle>): CanvasElement {
  return { ...createCanvasElement("text", id), name, content, x, y, width, height, style: { ...DEFAULT_TEXT_STYLE, ...style } } as CanvasElement;
}

export const BLANK_CANVAS_TEMPLATE: TemplateModel = {
  name: "",
  description: "",
  pageSize: "A4",
  orientation: "portrait",
  layout: "canvas",
  background: "#FFFFFF",
  elements: [],
  sections: [],
  sampleData: {},
};

// a landscape certificate: two frames, centred text, a signature line and a verify qr code
export const CANVAS_CERTIFICATE_TEMPLATE: TemplateModel = {
  name: "",
  description: "Certificate with a verify QR code",
  pageSize: "A4",
  orientation: "landscape",
  layout: "canvas",
  background: "#FFFFFF",
  elements: [
    {
      ...createCanvasElement("rectangle", "outer_frame"),
      name: "Outer frame",
      x: 0,
      y: 0,
      width: 297,
      height: 210,
      style: { fill: "#FAF7F0", borderColor: "#D98F56", borderWidth: 6, cornerRadius: 0 },
    } as CanvasElement,
    {
      ...createCanvasElement("rectangle", "inner_frame"),
      name: "Inner frame",
      x: 10,
      y: 10,
      width: 277,
      height: 190,
      style: { fill: "", borderColor: "#2A3B5F", borderWidth: 1, cornerRadius: 3 },
    } as CanvasElement,
    text("title", "Title", "Certificate of Completion", 20, 40, 257, 16, {
      fontFamily: "serif",
      fontSize: 32,
      fontWeight: 700,
      align: "center",
    }),
    text("intro", "Intro", "This certifies that", 20, 70, 257, 8, { fontSize: 13, align: "center", color: "#526384" }),
    text("recipient", "Recipient name", "{{recipient_name}}", 20, 82, 257, 16, {
      fontFamily: "serif",
      fontSize: 30,
      italic: true,
      align: "center",
      verticalAlign: "middle",
      overflow: "clip",
    }),
    { ...createCanvasElement("line", "name_rule"), name: "Name rule", x: 78.5, y: 98, width: 140, height: 4, color: "#D98F56", thickness: 1.5 } as CanvasElement,
    text("course", "Course", "has completed the course {{course_name}}", 48.5, 108, 200, 12, {
      fontSize: 12,
      align: "center",
      overflow: "clip",
    }),
    { ...createCanvasElement("line", "signature_line"), name: "Signature line", x: 30, y: 160, width: 70, height: 4, color: "#2A3B5F", thickness: 0.75 } as CanvasElement,
    text("signature_label", "Signature label", "Signature", 30, 165, 70, 6, { fontSize: 9, align: "center", color: "#526384" }),
    text("issue_date", "Issue date", "Issued {{issue_date}}", 30, 183, 100, 6, { fontSize: 9, color: "#526384" }),
    {
      ...createCanvasElement("qr_code", "verify_code"),
      name: "Verify code",
      x: 247,
      y: 160,
      width: 30,
      height: 30,
      value: "https://example.com/verify/{{certificate_id}}",
    } as CanvasElement,
  ],
  sections: [],
  sampleData: {
    recipient_name: "Asha Kumar",
    course_name: "Data Analysis",
    issue_date: "6 Dec 2026",
    certificate_id: "CERT-2026-0042",
  },
};
