import QRCode from "qrcode";
import { generateBarcodeSvg } from "./barcodeGenerator";
import {
  TemplateModel,
  HeaderConfig,
  MetadataGridConfig,
  ItemsTableConfig,
  CodeVerificationConfig,
  TextBlockConfig,
  FooterConfig,
  TemplateData,
  TemplateSection,
} from "./templateTypes";

// only plain hex colors are allowed into the css, anything else falls back to the default
export function safeColor(value: string | undefined, fallback: string): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

// logos must be https links or inline images. returns "" for anything else
export function safeImageUrl(value: string | undefined): string {
  if (!value) return "";
  const url = value.trim();
  if (url.startsWith("https://") || url.startsWith("data:image/")) return url;
  return "";
}

// true when the template has a footer that asks for page numbers
export function wantsPageNumbers(template: TemplateModel): boolean {
  return template.sections.some(
    (s) => s.type === "footer" && Boolean((s.config as FooterConfig).showPageNumbers)
  );
}

// helper to escape html characters to prevent xss, tag injection, and document corruption
// a data value as plain text: null prints nothing, lists of plain values are joined with commas,
// and other objects print nothing instead of "[object Object]"
export function valueText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return String(value);
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== null && item !== undefined && typeof item !== "object")
      .map((item) => String(item))
      .join(", ");
  }
  return "";
}

export function escapeHtml(value: unknown): string {
  const str = valueText(value);
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// helper to extract variable tokens from sections
export function extractTemplateVariables(sections?: unknown[]): string[] {
  if (!sections || !Array.isArray(sections)) return [];
  const text = JSON.stringify(sections);
  const matches = text.match(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g) || [];
  const cleaned = matches.map((m) => m.replace(/[\{\}\s]/g, ""));
  // a "show only when" variable is read from the data too
  const conditions = sections
    .map((s) => (s as TemplateSection)?.showWhen)
    .filter((name): name is string => typeof name === "string" && name !== "");
  return Array.from(new Set([...cleaned, ...conditions]));
}

// false when a section has a "show only when" variable and that value is empty
export function isSectionShown(section: TemplateSection, data: TemplateData): boolean {
  if (!section.showWhen) return true;
  return isVariableFilled(data, section.showWhen);
}

// true when a value counts as filled in: not empty, and not false, "no" or 0
export function isVariableFilled(data: TemplateData, name: string): boolean {
  const value = data[name];
  if (value === undefined || value === null || value === false) return false;
  if (Array.isArray(value)) return value.length > 0;
  const text = String(value).trim().toLowerCase();
  return text !== "" && text !== "false" && text !== "no" && text !== "0";
}

// helper to interpolate {{variable}} strings using provided data with strict html escaping
export function interpolateText(text: string, data: TemplateData): string {
  if (!text) return "";
  const escapedBase = escapeHtml(text);
  return escapedBase.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_match, key) => {
    return data[key] !== undefined ? escapeHtml(data[key]) : `{{${key}}}`;
  });
}

// helper to interpolate raw text without html escaping (e.g. for qr code binary payloads)
export function interpolateRawText(text: string, data: TemplateData): string {
  if (!text) return "";
  return text.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_match, key) => {
    return data[key] !== undefined ? valueText(data[key]) : `{{${key}}}`;
  });
}

// compile structured template into clean, standalone print-ready html
export async function compileTemplateToHtml(
  template: TemplateModel,
  data: TemplateData
): Promise<string> {
  const primaryColor = safeColor(template.primaryColor, "#2A3B5F");
  const accentColor = safeColor(template.accentColor, "#D98F56");
  const isA4 = template.pageSize !== "Letter";

  const renderedSections: string[] = [];

  for (const section of template.sections) {
    if (!isSectionShown(section, data)) continue;
    switch (section.type) {
      case "header": {
        const cfg = section.config as HeaderConfig;
        const company = interpolateText(cfg.companyName, data);
        const title = interpolateText(cfg.documentTitle, data);
        const tagline = cfg.tagline ? interpolateText(cfg.tagline, data) : "";
        const logoUrl = safeImageUrl(cfg.logoUrl);
        const logoHtml = logoUrl
          ? `<img src="${escapeHtml(logoUrl)}" alt="" style="display: block; max-height: 48px; max-width: 160px; margin-bottom: 8px;" />`
          : "";

        renderedSections.push(`
          <div class="header-section" style="display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 24px; border-bottom: 2px solid ${primaryColor}; margin-bottom: 24px;">
            <div>
              ${logoHtml}
              <div style="font-size: 20px; font-weight: 700; color: ${primaryColor}; letter-spacing: -0.02em;">${company}</div>
              ${tagline ? `<div style="font-size: 11px; color: #526384; margin-top: 4px;">${tagline}</div>` : ""}
            </div>
            <div style="text-align: right;">
              <div style="font-size: 24px; font-weight: 800; color: ${accentColor}; letter-spacing: -0.03em;">${title}</div>
            </div>
          </div>
        `);
        break;
      }

      case "metadata_grid": {
        const cfg = section.config as MetadataGridConfig;
        const cols = cfg.columns || 3;
        const fieldsHtml = (cfg.fields || [])
          .map((f) => {
            const val = interpolateText(f.value, data);
            return `
            <div style="background: #F6F6F4; border: 1px solid #DCDCDA; border-radius: 8px; padding: 10px 14px;">
              <div style="font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #526384;">${escapeHtml(f.label)}</div>
              <div style="font-size: 13px; font-weight: 600; color: ${primaryColor}; margin-top: 4px;">${val}</div>
            </div>
          `;
          })
          .join("");

        renderedSections.push(`
          <div style="display: grid; grid-template-columns: repeat(${cols}, minmax(0, 1fr)); gap: 12px; margin-bottom: 24px;">
            ${fieldsHtml}
          </div>
        `);
        break;
      }

      case "items_table": {
        const cfg = section.config as ItemsTableConfig;
        const rawRows = data[cfg.dataKey];
        const rows: Record<string, unknown>[] = Array.isArray(rawRows) ? rawRows : [];

        const headersHtml = (cfg.columns || [])
          .map(
            (c) => `
            <th style="padding: 10px 12px; text-align: ${c.align || "left"}; width: ${c.width || "auto"}; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #526384; border-bottom: 1px solid #DCDCDA;">
              ${escapeHtml(c.label)}
            </th>
          `
          )
          .join("");

        const bodyRowsHtml =
          rows.length > 0
            ? rows
                .map(
                  (row: Record<string, unknown>) => `
              <tr style="border-bottom: 1px solid #E8E8E5;">
                ${(cfg.columns || [])
                  .map(
                    (col) => `
                  <td style="padding: 10px 12px; font-size: 12px; color: ${primaryColor}; text-align: ${col.align || "left"};">
                    ${row[col.key] !== undefined ? escapeHtml(row[col.key]) : "-"}
                  </td>
                `
                  )
                  .join("")}
              </tr>
            `
                )
                .join("")
            : `
              <tr>
                <td colspan="${cfg.columns?.length || 1}" style="padding: 18px; text-align: center; color: #526384; font-size: 12px; font-style: italic;">
                  No line items provided
                </td>
              </tr>
            `;

        const totalsHtml =
          cfg.showTotals && cfg.totalValue
            ? `
            <tfoot>
              <tr>
                <td colspan="${(cfg.columns?.length || 2) - 1}" style="padding: 14px 12px; text-align: right; font-size: 12px; font-weight: 700; color: #526384;">
                  ${escapeHtml(cfg.totalLabel || "Grand Total")}:
                </td>
                <td style="padding: 14px 12px; text-align: right; font-size: 15px; font-weight: 800; color: ${primaryColor};">
                  ${interpolateText(cfg.totalValue, data)}
                </td>
              </tr>
            </tfoot>
          `
            : "";

        renderedSections.push(`
          <div style="margin-bottom: 24px; border: 1px solid #DCDCDA; border-radius: 8px; overflow: hidden; background: #FFFFFF;">
            <table style="width: 100%; border-collapse: collapse; text-align: left;">
              <thead style="background: #F6F6F4;">
                <tr>${headersHtml}</tr>
              </thead>
              <tbody>${bodyRowsHtml}</tbody>
              ${totalsHtml}
            </table>
          </div>
        `);
        break;
      }

      case "code_verification": {
        const cfg = section.config as CodeVerificationConfig;
        const rawPayload = interpolateRawText(cfg.value, data);
        const displayValue = interpolateText(cfg.value, data);
        const isBarcode = cfg.codeType === "barcode";
        let codeVisualHtml = "";
        // an empty value draws no code, so a pdf never carries a made-up code that scans as something real
        const hasPayload = rawPayload.trim() !== "";

        if (!hasPayload) {
          codeVisualHtml = "";
        } else if (isBarcode) {
          const barcodeSvg = generateBarcodeSvg(rawPayload, {
            height: 48,
            barColor: primaryColor,
            showText: false,
          });
          codeVisualHtml = `<div style="flex-shrink: 0; min-width: 140px; max-width: 200px;">${barcodeSvg}</div>`;
        } else {
          let qrDataUrl = "";
          try {
            qrDataUrl = await QRCode.toDataURL(rawPayload, {
              width: 120,
              margin: 1,
              color: {
                dark: primaryColor,
                light: "#FFFFFF",
              },
            });
          } catch (e) {
            console.error("failed to generate qr code:", e);
          }
          if (qrDataUrl) {
            codeVisualHtml = `<img src="${qrDataUrl}" width="72" height="72" style="display: block; border-radius: 4px; border: 1px solid #DCDCDA; flex-shrink: 0;" alt="QR code" />`;
          }
        }

        renderedSections.push(`
          <div style="display: flex; align-items: center; gap: 16px; padding: 14px 16px; border: 1px dashed #DCDCDA; border-radius: 8px; margin-bottom: 24px; background: #FDFDFD;">
            ${codeVisualHtml}
            <div>
              <div style="font-size: 11px; font-weight: 700; color: ${primaryColor}; text-transform: uppercase; letter-spacing: 0.04em;">
                ${escapeHtml(cfg.label || (isBarcode ? "Tracking & Serial Barcode" : "Scan Code"))}
              </div>
              <div style="font-size: 11px; color: #526384; margin-top: 2px;">
                ${escapeHtml(cfg.caption || (isBarcode ? "Code 128 standard machine-scannable barcode." : "Scan to open the linked page."))}
              </div>
              <div style="font-size: 10px; font-family: monospace; color: ${accentColor}; margin-top: 4px; word-break: break-all;">
                ${displayValue}
              </div>
            </div>
          </div>
        `);
        break;
      }

      case "text_block": {
        const cfg = section.config as TextBlockConfig;
        const content = interpolateText(cfg.content, data);
        renderedSections.push(`
          <div style="padding: 14px 16px; background: #F6F6F4; border: 1px solid #DCDCDA; border-radius: 8px; margin-bottom: 24px;">
            ${cfg.heading ? `<div style="font-size: 11px; font-weight: 700; color: ${primaryColor}; text-transform: uppercase; margin-bottom: 4px;">${escapeHtml(cfg.heading)}</div>` : ""}
            <div style="font-size: 11px; color: #526384; line-height: 1.6; white-space: pre-wrap;">${content}</div>
          </div>
        `);
        break;
      }

      case "footer": {
        // page numbers are drawn by the worker (chrome print footer), not here
        const cfg = section.config as FooterConfig;
        const notes = cfg.notes ? interpolateText(cfg.notes, data) : "";
        const terms = cfg.terms ? interpolateText(cfg.terms, data) : "";
        if (!notes && !terms) break;
        renderedSections.push(`
          <div style="margin-top: 32px; padding-top: 12px; border-top: 1px solid #DCDCDA; font-size: 10px; color: #526384; line-height: 1.6;">
            ${notes ? `<div style="white-space: pre-wrap;">${notes}</div>` : ""}
            ${terms ? `<div style="white-space: pre-wrap; margin-top: 6px; font-size: 9px;">${terms}</div>` : ""}
          </div>
        `);
        break;
      }
    }
  }

  const fontCss =
    template.fontFamily === "serif"
      ? 'Georgia, Cambria, "Times New Roman", Times, serif'
      : template.fontFamily === "mono"
      ? 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
      : '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <title>${escapeHtml(template.name || "Document")}</title>
      <style>
        @page {
          size: ${isA4 ? "A4" : "letter"} ${template.orientation === "landscape" ? "landscape" : "portrait"};
        }
        * {
          box-sizing: border-box;
          margin: 0;
          padding: 0;
        }
        body {
          font-family: ${fontCss};
          background-color: #FFFFFF;
          color: ${primaryColor};
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
          padding: 24px;
        }
      </style>
    </head>
    <body>
      ${renderedSections.join("\n")}
    </body>
    </html>
  `;
}
