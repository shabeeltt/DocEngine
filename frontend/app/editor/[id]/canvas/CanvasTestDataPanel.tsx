"use client";

import { panelInput } from "./CanvasFields";
import type { TemplateData } from "../../../utils/templateTypes";

interface CanvasTestDataPanelProps {
  // variables the design reads, in the order they were found
  variables: string[];
  data: TemplateData;
  onChange: (data: TemplateData) => void;
}

function asText(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

// one field per variable, so test values can be typed without writing json.
// the page shows these values right away and download pdf uses them.
export default function CanvasTestDataPanel({ variables, data, onChange }: CanvasTestDataPanelProps) {
  // values kept from earlier that no element reads any more
  const unused = Object.keys(data).filter((key) => !variables.includes(key));

  if (variables.length === 0) {
    return (
      <p className="p-3 text-xs text-muted leading-relaxed">
        No variables yet. Type {"{{name}}"} in a text, QR code, barcode or image to add one, then give it a test value here.
      </p>
    );
  }

  return (
    <div className="p-3 space-y-3 text-xs">
      <p className="text-[11px] text-muted leading-relaxed">
        Test values fill the page as you type. In a batch, each spreadsheet column with the same name fills these.
      </p>
      {variables.map((name) => (
        <label key={name} className="block space-y-1">
          <span className="block text-[11px] font-medium text-muted font-mono">{`{{${name}}}`}</span>
          <input
            type="text"
            value={asText(data[name])}
            onChange={(e) => onChange({ ...data, [name]: e.target.value })}
            className={panelInput}
            placeholder="Empty"
          />
        </label>
      ))}
      {unused.length > 0 && (
        <div className="pt-2 border-t border-theme flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted">
            {unused.length} unused {unused.length === 1 ? "value" : "values"}
          </span>
          <button
            type="button"
            onClick={() => onChange(Object.fromEntries(Object.entries(data).filter(([key]) => variables.includes(key))))}
            className="text-[11px] text-muted hover:text-primary cursor-pointer"
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
}
