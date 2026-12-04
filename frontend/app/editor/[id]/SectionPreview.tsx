import {
  TemplateSection,
  HeaderConfig,
  MetadataGridConfig,
  ItemsTableConfig,
  CodeVerificationConfig,
  TextBlockConfig,
  FooterConfig,
  TemplateData,
} from "../../utils/templateTypes";
import { interpolateRawText, safeImageUrl } from "../../utils/templateCompiler";

interface SectionPreviewProps {
  section: TemplateSection;
  data: TemplateData;
  // qr or barcode image drawn by the editor, if this is a code section
  codeImage?: string;
  primaryColor: string;
  accentColor: string;
}

// how one section looks on the page preview.
// react escapes text itself, so values are filled in with the raw (unescaped) helper.
export default function SectionPreview({ section, data, codeImage, primaryColor, accentColor }: SectionPreviewProps) {
  return (
    <>
      {/* header section preview */}
      {section.type === "header" && (() => {
        const cfg = section.config as HeaderConfig;
        return (
          <div
            className="flex justify-between items-start pb-4 border-b-2"
            style={{ borderColor: primaryColor }}
          >
            <div>
              {safeImageUrl(cfg.logoUrl) && (
                // eslint-disable-next-line @next/next/no-img-element -- user supplied logo, any host
                <img src={safeImageUrl(cfg.logoUrl)} alt="" className="max-h-12 max-w-40 mb-2" />
              )}
              <div
                className="text-xl font-semibold"
                style={{ color: primaryColor }}
              >
                {interpolateRawText(cfg.companyName, data)}
              </div>
              {cfg.tagline && (
                <div className="text-xs text-slate-500 mt-1">
                  {interpolateRawText(cfg.tagline, data)}
                </div>
              )}
            </div>
            <div
              className="text-2xl font-black tracking-tight"
              style={{ color: accentColor }}
            >
              {interpolateRawText(cfg.documentTitle, data)}
            </div>
          </div>
        );
      })()}

      {/* metadata grid preview */}
      {section.type === "metadata_grid" && (() => {
        const cfg = section.config as MetadataGridConfig;
        return (
          <div
            className="grid gap-2.5"
            style={{
              gridTemplateColumns: `repeat(${cfg.columns || 3}, minmax(0, 1fr))`,
            }}
          >
            {(cfg.fields || []).map((f, i) => (
              <div key={i} className="p-2.5 rounded border border-[#DCDCDA] bg-[#F6F6F4]">
                <div className="text-[10px] uppercase font-semibold text-slate-500">{f.label}</div>
                <div
                  className="text-xs font-semibold mt-0.5"
                  style={{ color: primaryColor }}
                >
                  {interpolateRawText(f.value, data)}
                </div>
              </div>
            ))}
          </div>
        );
      })()}

      {/* items table preview */}
      {section.type === "items_table" && (() => {
        const cfg = section.config as ItemsTableConfig;
        const rawRows = data[cfg.dataKey];
        const rows: Record<string, unknown>[] = Array.isArray(rawRows) ? rawRows : [];

        return (
          <div className="border border-[#DCDCDA] rounded overflow-hidden bg-white text-xs">
            <table className="w-full text-left">
              <thead className="bg-[#F6F6F4] text-[10px] uppercase font-semibold text-slate-600">
                <tr>
                  {(cfg.columns || []).map((c, i) => (
                    <th
                      key={i}
                      className="p-2.5"
                      style={{ textAlign: c.align || "left", width: c.width || "auto" }}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length > 0 ? (
                  rows.map((row, rIdx) => (
                    <tr key={rIdx} className="border-t border-[#E8E8E5]">
                      {(cfg.columns || []).map((c, cIdx) => (
                        <td
                          key={cIdx}
                          className="p-2.5"
                          style={{ textAlign: c.align || "left" }}
                        >
                          {row[c.key] !== undefined ? String(row[c.key]) : "-"}
                        </td>
                      ))}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={cfg.columns?.length || 1} className="p-4 text-center text-slate-400 italic">
                      No items in dataset
                    </td>
                  </tr>
                )}
              </tbody>
              {cfg.showTotals && cfg.totalValue && (
                <tfoot
                  className="border-t-2 bg-[#F6F6F4]"
                  style={{ borderColor: primaryColor }}
                >
                  <tr>
                    <td colSpan={(cfg.columns?.length || 2) - 1} className="p-2.5 text-right font-semibold text-slate-600">
                      {cfg.totalLabel || "Total"}:
                    </td>
                    <td
                      className="p-2.5 text-right font-semibold text-sm"
                      style={{ color: accentColor }}
                    >
                      {interpolateRawText(cfg.totalValue, data)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        );
      })()}

      {/* verification code preview */}
      {section.type === "code_verification" && (() => {
        const cfg = section.config as CodeVerificationConfig;
        const val = interpolateRawText(cfg.value, data);
        const isBarcode = cfg.codeType === "barcode";

        return (
          <div className="flex items-center gap-4 p-3 border border-dashed border-[#DCDCDA] rounded bg-[#FDFDFD]">
            {codeImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- local data url preview, next/image adds nothing here
              <img
                src={codeImage}
                alt={isBarcode ? "Barcode" : "QR"}
                className={isBarcode ? "h-12 max-w-[180px] object-contain rounded border border-[#DCDCDA] bg-white p-1 shrink-0" : "w-16 h-16 rounded border border-[#DCDCDA] shrink-0"}
              />
            ) : (
              <div className={isBarcode ? "h-12 w-32 bg-slate-100 rounded flex items-center justify-center text-[10px] text-slate-400 font-mono shrink-0" : "w-16 h-16 bg-slate-100 rounded flex items-center justify-center text-[10px] text-slate-400 shrink-0"}>
                {isBarcode ? "BARCODE" : "QR"}
              </div>
            )}
            <div>
              <div
                className="text-xs font-semibold uppercase tracking-wider"
                style={{ color: primaryColor }}
              >
                {cfg.label || (isBarcode ? "Tracking & Serial Barcode" : "Scan Code")}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {cfg.caption || (isBarcode ? "Code 128 standard machine-scannable barcode." : "Scan to open the linked page.")}
              </div>
              <div
                className="text-[10px] font-mono mt-1 break-all font-semibold"
                style={{ color: accentColor }}
              >
                {val}
              </div>
            </div>
          </div>
        );
      })()}

      {/* notes text block preview */}
      {section.type === "text_block" && (() => {
        const cfg = section.config as TextBlockConfig;
        return (
          <div className="p-3 bg-[#F6F6F4] border border-[#DCDCDA] rounded">
            {cfg.heading && (
              <div
                className="text-[11px] font-semibold uppercase mb-1"
                style={{ color: primaryColor }}
              >
                {cfg.heading}
              </div>
            )}
            <div className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
              {interpolateRawText(cfg.content, data)}
            </div>
          </div>
        );
      })()}

      {/* footer preview */}
      {section.type === "footer" && (() => {
        const cfg = section.config as FooterConfig;
        return (
          <div className="pt-3 border-t border-[#DCDCDA] text-[10px] text-slate-500 leading-relaxed">
            {cfg.notes && <div className="whitespace-pre-wrap">{interpolateRawText(cfg.notes, data)}</div>}
            {cfg.terms && <div className="whitespace-pre-wrap mt-1 text-[9px]">{interpolateRawText(cfg.terms, data)}</div>}
            {cfg.showPageNumbers && <div className="text-center mt-2 text-[9px]">1 / 1</div>}
          </div>
        );
      })()}
    </>
  );
}
