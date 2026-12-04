import {
  TemplateSection,
  SectionConfig,
  HeaderConfig,
  MetadataGridConfig,
  ItemsTableConfig,
  CodeVerificationConfig,
  TextBlockConfig,
  FooterConfig,
} from "../../utils/templateTypes";
import { safeImageUrl } from "../../utils/templateCompiler";

interface SectionSettingsFormProps {
  section: TemplateSection;
  onChange: (config: SectionConfig) => void;
}

const optionButton = (active: boolean) =>
  `px-2 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
    active ? "border-muted bg-surface-subtle text-primary" : "border-theme bg-surface text-muted hover:text-primary"
  }`;

// settings for the selected section, shown in the right panel of the editor
export default function SectionSettingsForm({ section, onChange }: SectionSettingsFormProps) {
  return (
    <>
      {/* header form */}
      {section.type === "header" && (() => {
        const cfg = section.config as HeaderConfig;
        return (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Company name</label>
              <input
                type="text"
                value={cfg.companyName}
                onChange={(e) => onChange({ ...cfg, companyName: e.target.value })}
                className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Document title</label>
              <input
                type="text"
                value={cfg.documentTitle}
                onChange={(e) => onChange({ ...cfg, documentTitle: e.target.value })}
                className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Tagline</label>
              <input
                type="text"
                value={cfg.tagline || ""}
                onChange={(e) => onChange({ ...cfg, tagline: e.target.value })}
                className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Logo URL (https)</label>
              <input
                type="text"
                value={cfg.logoUrl || ""}
                placeholder="https://..."
                onChange={(e) => onChange({ ...cfg, logoUrl: e.target.value })}
                className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted"
              />
              {cfg.logoUrl && !safeImageUrl(cfg.logoUrl) && (
                <p className="text-[10px] text-red-600 mt-1">Use an https:// link.</p>
              )}
            </div>
          </div>
        );
      })()}

      {/* metadata grid form */}
      {section.type === "metadata_grid" && (() => {
        const cfg = section.config as MetadataGridConfig;
        return (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Columns</label>
              <div className="flex gap-2">
                {([2, 3, 4] as const).map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => onChange({ ...cfg, columns: num })}
                    className={`flex-1 ${optionButton(cfg.columns === num)}`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-muted mb-1.5">Fields</label>
              <div className="space-y-2">
                {(cfg.fields || []).map((f, idx) => (
                  <div key={idx} className="p-2 border border-theme rounded-md bg-surface-subtle space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] text-muted font-semibold">Field {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const nextFields = cfg.fields.filter((_, i) => i !== idx);
                          onChange({ ...cfg, fields: nextFields });
                        }}
                        className="text-[10px] text-muted hover:text-red-600 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      value={f.label}
                      placeholder="Label"
                      onChange={(e) => {
                        const nextFields = [...cfg.fields];
                        nextFields[idx] = { ...nextFields[idx], label: e.target.value };
                        onChange({ ...cfg, fields: nextFields });
                      }}
                      className="w-full h-7 px-2 bg-surface border border-theme rounded text-[11px] focus:outline-none focus:border-muted"
                    />
                    <input
                      type="text"
                      value={f.value}
                      placeholder="Value e.g. {{variable}}"
                      onChange={(e) => {
                        const nextFields = [...cfg.fields];
                        nextFields[idx] = { ...nextFields[idx], value: e.target.value };
                        onChange({ ...cfg, fields: nextFields });
                      }}
                      className="w-full h-7 px-2 font-mono bg-surface border border-theme rounded text-[11px] focus:outline-none focus:border-muted text-primary"
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  const nextFields = [...(cfg.fields || []), { label: "New Field", value: "{{custom_key}}" }];
                  onChange({ ...cfg, fields: nextFields });
                }}
                className="mt-2 w-full h-7 border border-dashed border-theme hover:bg-surface-subtle rounded-md text-xs text-primary cursor-pointer"
              >
                Add field
              </button>
            </div>
          </div>
        );
      })()}

      {/* items table form */}
      {section.type === "items_table" && (() => {
        const cfg = section.config as ItemsTableConfig;
        return (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Data key</label>
              <input
                type="text"
                value={cfg.dataKey}
                onChange={(e) => onChange({ ...cfg, dataKey: e.target.value })}
                className="w-full h-8 px-2 font-mono bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Total value</label>
              <input
                type="text"
                value={cfg.totalValue || ""}
                onChange={(e) => onChange({ ...cfg, totalValue: e.target.value })}
                placeholder="{{grand_total}}"
                className="w-full h-8 px-2 font-mono bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted"
              />
            </div>
          </div>
        );
      })()}

      {/* code verification form */}
      {section.type === "code_verification" && (() => {
        const cfg = section.config as CodeVerificationConfig;
        const isBarcode = cfg.codeType === "barcode";
        return (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1.5">Code type</label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...cfg,
                      codeType: "qr_code",
                      label: cfg.label === "Tracking & Serial Barcode" ? "Scan Code" : cfg.label,
                      caption: cfg.caption === "Code 128 standard machine-scannable barcode." ? "Scan to open the linked page." : cfg.caption,
                    })
                  }
                  className={optionButton(!isBarcode)}
                >
                  QR code
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...cfg,
                      codeType: "barcode",
                      label: cfg.label === "Scan Code" ? "Tracking & Serial Barcode" : cfg.label,
                      caption: cfg.caption === "Scan to open the linked page." ? "Code 128 standard machine-scannable barcode." : cfg.caption,
                    })
                  }
                  className={optionButton(isBarcode)}
                >
                  Barcode
                </button>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">
                {isBarcode ? "Barcode value" : "QR value (link or text)"}
              </label>
              <input
                type="text"
                value={cfg.value}
                onChange={(e) => onChange({ ...cfg, value: e.target.value })}
                placeholder={isBarcode ? "DOC-{{invoice_no}}" : "https://example.com/{{invoice_no}}"}
                className="w-full h-8 px-2 font-mono text-primary bg-surface-subtle border border-theme rounded-md text-xs focus:outline-none focus:border-muted"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Label</label>
              <input
                type="text"
                value={cfg.label || ""}
                onChange={(e) => onChange({ ...cfg, label: e.target.value })}
                className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Caption</label>
              <input
                type="text"
                value={cfg.caption || ""}
                onChange={(e) => onChange({ ...cfg, caption: e.target.value })}
                className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted"
              />
            </div>
          </div>
        );
      })()}

      {/* text block form */}
      {section.type === "text_block" && (() => {
        const cfg = section.config as TextBlockConfig;
        return (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Heading</label>
              <input
                type="text"
                value={cfg.heading || ""}
                onChange={(e) => onChange({ ...cfg, heading: e.target.value })}
                className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Content</label>
              <textarea
                rows={4}
                value={cfg.content}
                onChange={(e) => onChange({ ...cfg, content: e.target.value })}
                className="w-full p-2 font-mono text-xs bg-surface-subtle border border-theme rounded-md text-primary focus:outline-none focus:border-muted"
              />
            </div>
          </div>
        );
      })()}

      {/* footer form */}
      {section.type === "footer" && (() => {
        const cfg = section.config as FooterConfig;
        return (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Notes</label>
              <textarea
                rows={2}
                value={cfg.notes || ""}
                onChange={(e) => onChange({ ...cfg, notes: e.target.value })}
                className="w-full p-2 text-xs bg-surface-subtle border border-theme rounded-md text-primary focus:outline-none focus:border-muted"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-muted mb-1">Small print</label>
              <textarea
                rows={2}
                value={cfg.terms || ""}
                onChange={(e) => onChange({ ...cfg, terms: e.target.value })}
                className="w-full p-2 text-xs bg-surface-subtle border border-theme rounded-md text-primary focus:outline-none focus:border-muted"
              />
            </div>
            <label className="flex items-center gap-2 text-[11px] text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(cfg.showPageNumbers)}
                onChange={(e) => onChange({ ...cfg, showPageNumbers: e.target.checked })}
              />
              Show page numbers on every page
            </label>
          </div>
        );
      })()}
    </>
  );
}
