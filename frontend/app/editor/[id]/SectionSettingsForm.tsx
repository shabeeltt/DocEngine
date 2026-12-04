"use client";

import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import {
  TemplateSection,
  SectionConfig,
  HeaderConfig,
  MetadataGridConfig,
  ItemsTableConfig,
  TableColumn,
  CodeVerificationConfig,
  TextBlockConfig,
  FooterConfig,
} from "../../utils/templateTypes";
import { safeImageUrl } from "../../utils/templateCompiler";
import VariableField from "../../components/VariableField";
import { showToast } from "../../components/Toaster";

interface SectionSettingsFormProps {
  section: TemplateSection;
  onChange: (config: SectionConfig) => void;
  // variable names offered after typing "{{"
  variables: string[];
}

// a logo is stored inside the template, so keep it small enough for the request size limit
const MAX_LOGO_BYTES = 100 * 1024;

const inputClass =
  "w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted";
const textareaClass =
  "w-full p-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-muted resize-y";
const smallInputClass =
  "w-full h-7 px-2 bg-surface border border-theme rounded text-[11px] text-primary focus:outline-none focus:border-muted";
const iconButton =
  "p-1 rounded text-muted hover:text-primary hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none cursor-pointer";

const optionButton = (active: boolean) =>
  `px-2 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
    active ? "border-muted bg-surface-subtle text-primary" : "border-theme bg-surface text-muted hover:text-primary"
  }`;

function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-[11px] font-medium text-muted mb-1">{children}</label>;
}

// swap two items in a list, used to move fields and columns up or down
function move<T>(list: T[], index: number, step: -1 | 1): T[] {
  const target = index + step;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

// settings for the selected section, shown in the right panel of the editor
export default function SectionSettingsForm({ section, onChange, variables }: SectionSettingsFormProps) {
  const field = (value: string, update: (v: string) => void, multiline = false) => (
    <VariableField
      value={value}
      onChange={update}
      variables={variables}
      multiline={multiline}
      className={multiline ? textareaClass : inputClass}
    />
  );

  if (section.type === "header") {
    const cfg = section.config as HeaderConfig;

    const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      if (file.size > MAX_LOGO_BYTES) {
        showToast("Logo must be under 100 KB", { tone: "error" });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => onChange({ ...cfg, logoUrl: String(reader.result) });
      reader.readAsDataURL(file);
    };

    const hasUploadedLogo = cfg.logoUrl?.startsWith("data:");

    return (
      <div className="space-y-3 text-xs">
        <div>
          <Label>Company name</Label>
          {field(cfg.companyName, (v) => onChange({ ...cfg, companyName: v }))}
        </div>
        <div>
          <Label>Document title</Label>
          {field(cfg.documentTitle, (v) => onChange({ ...cfg, documentTitle: v }))}
        </div>
        <div>
          <Label>Tagline</Label>
          {field(cfg.tagline || "", (v) => onChange({ ...cfg, tagline: v }))}
        </div>
        <div>
          <Label>Logo</Label>
          <div className="flex gap-1.5">
            {hasUploadedLogo ? (
              <div className="flex-1 h-8 px-2 flex items-center bg-surface-subtle border border-theme rounded-md text-muted">
                Uploaded image
              </div>
            ) : (
              <input
                type="text"
                value={cfg.logoUrl || ""}
                placeholder="https://..."
                onChange={(e) => onChange({ ...cfg, logoUrl: e.target.value })}
                className={inputClass}
              />
            )}
            <label className="h-8 px-2.5 inline-flex items-center border border-theme bg-surface hover:bg-surface-subtle rounded-md text-primary cursor-pointer shrink-0">
              Upload
              <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={handleLogoFile} className="hidden" />
            </label>
            {cfg.logoUrl && (
              <button type="button" onClick={() => onChange({ ...cfg, logoUrl: "" })} className={iconButton} title="Remove logo">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {cfg.logoUrl && !safeImageUrl(cfg.logoUrl) && (
            <p className="text-[10px] text-red-600 mt-1">Use an https:// link.</p>
          )}
        </div>
      </div>
    );
  }

  if (section.type === "metadata_grid") {
    const cfg = section.config as MetadataGridConfig;
    const fields = cfg.fields || [];
    const setFields = (next: MetadataGridConfig["fields"]) => onChange({ ...cfg, fields: next });

    return (
      <div className="space-y-3 text-xs">
        <div>
          <Label>Columns</Label>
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
          <Label>Fields</Label>
          <div className="space-y-2">
            {fields.map((f, idx) => (
              <div key={idx} className="p-2 border border-theme rounded-md bg-surface-subtle space-y-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-muted">Field {idx + 1}</span>
                  <span className="flex items-center">
                    <button type="button" onClick={() => setFields(move(fields, idx, -1))} disabled={idx === 0} className={iconButton} title="Move up">
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setFields(move(fields, idx, 1))} disabled={idx === fields.length - 1} className={iconButton} title="Move down">
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setFields(fields.filter((_, i) => i !== idx))} className={`${iconButton} hover:text-red-600`} title="Remove field">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                </div>
                <input
                  type="text"
                  value={f.label}
                  placeholder="Label"
                  onChange={(e) => setFields(fields.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))}
                  className={smallInputClass}
                />
                <VariableField
                  value={f.value}
                  placeholder="Value, e.g. {{invoice_no}}"
                  onChange={(v) => setFields(fields.map((x, i) => (i === idx ? { ...x, value: v } : x)))}
                  variables={variables}
                  className={`${smallInputClass} font-mono`}
                />
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setFields([...fields, { label: "New field", value: "" }])}
            className="mt-2 w-full h-7 inline-flex items-center justify-center gap-1 border border-dashed border-theme hover:bg-surface-subtle rounded-md text-primary cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Add field
          </button>
        </div>
      </div>
    );
  }

  if (section.type === "items_table") {
    const cfg = section.config as ItemsTableConfig;
    const columns = cfg.columns || [];
    const setColumns = (next: TableColumn[]) => onChange({ ...cfg, columns: next });
    const updateColumn = (idx: number, changes: Partial<TableColumn>) =>
      setColumns(columns.map((c, i) => (i === idx ? { ...c, ...changes } : c)));

    return (
      <div className="space-y-3 text-xs">
        <div>
          <Label>Rows come from</Label>
          <input
            type="text"
            value={cfg.dataKey}
            onChange={(e) => onChange({ ...cfg, dataKey: e.target.value })}
            className={`${inputClass} font-mono`}
          />
        </div>

        <div>
          <Label>Columns</Label>
          <div className="space-y-2">
            {columns.map((col, idx) => (
              <div key={idx} className="p-2 border border-theme rounded-md bg-surface-subtle space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={col.label}
                    placeholder="Heading"
                    onChange={(e) => updateColumn(idx, { label: e.target.value })}
                    className={smallInputClass}
                  />
                  <span className="flex items-center shrink-0">
                    <button type="button" onClick={() => setColumns(move(columns, idx, -1))} disabled={idx === 0} className={iconButton} title="Move left">
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setColumns(move(columns, idx, 1))} disabled={idx === columns.length - 1} className={iconButton} title="Move right">
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => setColumns(columns.filter((_, i) => i !== idx))} className={`${iconButton} hover:text-red-600`} title="Remove column">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={col.key}
                    placeholder="field name"
                    onChange={(e) => updateColumn(idx, { key: e.target.value })}
                    className={`${smallInputClass} font-mono`}
                    title="Name of the value in each row, e.g. amount"
                  />
                  <select
                    value={col.align || "left"}
                    onChange={(e) => updateColumn(idx, { align: e.target.value as TableColumn["align"] })}
                    className="h-7 px-1 bg-surface border border-theme rounded text-[11px] text-primary cursor-pointer focus:outline-none"
                    title="Alignment"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setColumns([...columns, { key: "", label: "New column", align: "left" }])}
            className="mt-2 w-full h-7 inline-flex items-center justify-center gap-1 border border-dashed border-theme hover:bg-surface-subtle rounded-md text-primary cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Add column
          </button>
        </div>

        <label className="flex items-center gap-2 text-[11px] text-primary cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(cfg.showTotals)}
            onChange={(e) => onChange({ ...cfg, showTotals: e.target.checked })}
          />
          Show a total line
        </label>
        {cfg.showTotals && (
          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <Label>Total label</Label>
              <input
                type="text"
                value={cfg.totalLabel || ""}
                placeholder="Total"
                onChange={(e) => onChange({ ...cfg, totalLabel: e.target.value })}
                className={inputClass}
              />
            </div>
            <div>
              <Label>Total value</Label>
              <VariableField
                value={cfg.totalValue || ""}
                placeholder="{{grand_total}}"
                onChange={(v) => onChange({ ...cfg, totalValue: v })}
                variables={variables}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  if (section.type === "code_verification") {
    const cfg = section.config as CodeVerificationConfig;
    const isBarcode = cfg.codeType === "barcode";
    return (
      <div className="space-y-3 text-xs">
        <div>
          <Label>Code type</Label>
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
          <Label>{isBarcode ? "Barcode value" : "QR value (link or text)"}</Label>
          <VariableField
            value={cfg.value}
            placeholder={isBarcode ? "DOC-{{invoice_no}}" : "https://example.com/{{invoice_no}}"}
            onChange={(v) => onChange({ ...cfg, value: v })}
            variables={variables}
            className={`${inputClass} font-mono`}
          />
        </div>
        <div>
          <Label>Label</Label>
          {field(cfg.label || "", (v) => onChange({ ...cfg, label: v }))}
        </div>
        <div>
          <Label>Caption</Label>
          {field(cfg.caption || "", (v) => onChange({ ...cfg, caption: v }))}
        </div>
      </div>
    );
  }

  if (section.type === "text_block") {
    const cfg = section.config as TextBlockConfig;
    return (
      <div className="space-y-3 text-xs">
        <div>
          <Label>Heading</Label>
          {field(cfg.heading || "", (v) => onChange({ ...cfg, heading: v }))}
        </div>
        <div>
          <Label>Content</Label>
          {field(cfg.content, (v) => onChange({ ...cfg, content: v }), true)}
        </div>
      </div>
    );
  }

  if (section.type === "footer") {
    const cfg = section.config as FooterConfig;
    return (
      <div className="space-y-3 text-xs">
        <div>
          <Label>Notes</Label>
          {field(cfg.notes || "", (v) => onChange({ ...cfg, notes: v }), true)}
        </div>
        <div>
          <Label>Small print</Label>
          {field(cfg.terms || "", (v) => onChange({ ...cfg, terms: v }), true)}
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
  }

  return null;
}
