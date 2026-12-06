"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload, X } from "lucide-react";
import { createClient } from "../utils/supabase/client";
import {
  CERTIFICATE_TEMPLATE,
  DEFAULT_INVOICE_TEMPLATE,
  PACKING_SLIP_TEMPLATE,
  TemplateModel,
} from "../utils/templateTypes";
import { getErrorMessage } from "../utils/errorHelpers";
import { parseTemplateFile } from "../utils/templateFile";
import { templateModelToSchemaJson } from "../utils/templateRecord";
import { BLANK_CANVAS_TEMPLATE, CANVAS_CERTIFICATE_TEMPLATE } from "../utils/canvasStarterDesigns";

interface CreateTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
}

// starting points offered when creating a template
const BLANK_TEMPLATE: TemplateModel = {
  name: "",
  description: "",
  pageSize: "A4",
  orientation: "portrait",
  primaryColor: "#2A3B5F",
  accentColor: "#D98F56",
  sections: [{ id: "sec_header", type: "header", config: { companyName: "Acme Corp", documentTitle: "DOCUMENT" } }],
  sampleData: {},
};

const PRESETS = {
  invoice: { label: "Invoice", text: "Items, total and a QR code", template: DEFAULT_INVOICE_TEMPLATE },
  certificate: { label: "Certificate", text: "Landscape, with a verify QR", template: CERTIFICATE_TEMPLATE },
  packing_slip: { label: "Packing slip", text: "Items and a tracking barcode", template: PACKING_SLIP_TEMPLATE },
  blank: { label: "Blank", text: "Just a header", template: BLANK_TEMPLATE },
  design_blank: { label: "Blank page", text: "Place anything anywhere", template: BLANK_CANVAS_TEMPLATE },
  design_certificate: { label: "Certificate design", text: "Frames, name and a verify QR", template: CANVAS_CERTIFICATE_TEMPLATE },
};

// documents grow with their content, free designs are one page with elements placed by hand
const PRESET_GROUPS: { title: string; hint: string; keys: (keyof typeof PRESETS)[] }[] = [
  { title: "Document", hint: "sections stacked down the page, tables can grow", keys: ["invoice", "certificate", "packing_slip", "blank"] },
  { title: "Free design", hint: "one page, place and style each element", keys: ["design_blank", "design_certificate"] },
];

type PresetKey = keyof typeof PRESETS;

export default function CreateTemplateModal({
  isOpen,
  onClose,
  userId,
}: CreateTemplateModalProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [preset, setPreset] = useState<PresetKey>("invoice");
  const [pageSize, setPageSize] = useState<"A4" | "Letter">("A4");
  const [loading, setLoading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  // a template read from an exported .json file, used instead of a preset
  const [imported, setImported] = useState<{ fileName: string; template: TemplateModel } | null>(null);
  const busy = loading || isPending;

  // reset the form each time the modal opens
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setName("");
      setPreset("invoice");
      setPageSize("A4");
      setLoading(false);
      setError(null);
      setNameError(null);
      setImported(null);
    }
  }

  // dismiss on escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, busy, onClose]);

  if (!isOpen) return null;

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    try {
      const template = parseTemplateFile(await file.text());
      setImported({ fileName: file.name, template });
      setPageSize(template.pageSize);
      if (!name.trim() && template.name) setName(template.name);
      setNameError(null);
    } catch (err) {
      setError(getErrorMessage(err, "Could not read this file."));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError("Give your template a name.");
      return;
    }

    setLoading(true);
    setError(null);

    const start = imported ? imported.template : PRESETS[preset].template;
    const templateData: TemplateModel = { ...start, name: name.trim(), pageSize };

    try {
      const supabase = createClient();
      const { data, error: insertError } = await supabase
        .from("templates")
        .insert({
          user_id: userId,
          name: name.trim(),
          description: templateData.description || "",
          page_size: pageSize,
          orientation: templateData.orientation,
          schema_json: templateModelToSchemaJson(templateData),
          sample_data: templateData.sampleData,
        })
        .select()
        .single();

      if (insertError) {
        setError(insertError.message);
        setLoading(false);
        return;
      }

      // the console page stays mounted in the background, so close and reset the modal
      // in the same transition as the navigation. going back then shows a clean console
      startTransition(() => {
        router.push(`/editor/${data.id}`);
        setLoading(false);
        onClose();
      });
    } catch (err) {
      setError(getErrorMessage(err, "Failed to create template."));
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-lg border border-theme bg-surface rounded-lg p-6 shadow-xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-primary tracking-tight">
            Create Document Template
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="disabled:opacity-40 text-muted hover:text-primary text-xs font-semibold px-2 py-1 cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-primary mb-1.5">
              Template Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(null);
              }}
              placeholder="e.g. Standard Commercial Invoice"
              autoFocus
              aria-invalid={Boolean(nameError)}
              className={`w-full h-9 px-3 text-xs bg-surface border rounded-md text-primary placeholder:text-muted focus:outline-none transition-colors ${
                nameError ? "border-red-500 focus:border-red-500" : "border-theme focus:border-muted"
              }`}
            />
            {nameError && <p className="text-[11px] text-red-500 mt-1">{nameError}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1.5">
              Start from
            </label>
            {imported ? (
              <div className="p-3 border border-muted bg-surface-subtle rounded-md text-xs flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-primary truncate">{imported.fileName}</div>
                  <div className="text-[11px] text-muted mt-0.5">
                    {imported.template.layout === "canvas"
                      ? `Free design, ${imported.template.elements?.length || 0} elements`
                      : `${imported.template.sections.length} sections`}{" "}
                    from an exported file
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setImported(null)}
                  className="p-1 rounded text-muted hover:text-primary cursor-pointer"
                  aria-label="Use a starting template instead"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {PRESET_GROUPS.map((group) => (
                  <div key={group.title}>
                    <div className="mb-1.5 text-[11px] text-muted">
                      <span className="font-medium text-primary">{group.title}</span> · {group.hint}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {group.keys.map((key) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPreset(key)}
                          className={`p-3 text-left border rounded-md transition-colors cursor-pointer ${
                            preset === key ? "border-muted bg-surface-subtle" : "border-theme bg-surface hover:bg-surface-subtle"
                          }`}
                        >
                          <div className="font-medium text-primary">{PRESETS[key].label}</div>
                          <div className="text-[11px] text-muted mt-0.5">{PRESETS[key].text}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!imported && (
              <label className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-muted hover:text-primary cursor-pointer transition-colors">
                <Upload className="w-3 h-3" />
                Or import an exported .json file
                <input type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
              </label>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1.5">
              Paper size
            </label>
            <div className="flex gap-2">
              {(["A4", "Letter"] as const).map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPageSize(size)}
                  className={`flex-1 py-1.5 text-xs font-semibold border rounded-md transition-colors cursor-pointer ${
                    pageSize === size
                      ? "border-terracotta bg-surface-subtle text-primary"
                      : "border-theme bg-surface text-muted hover:border-terracotta/50"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="text-[11px] text-red-500 font-medium">{error}</p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-theme">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-3 py-1.5 text-xs font-medium text-muted hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-1.5 bg-nav-btn font-semibold text-xs rounded-md transition-all duration-200 cursor-pointer disabled:opacity-85 disabled:cursor-wait flex items-center gap-1.5"
            >
              {busy ? (
                <>
                  <span>Creating & Opening...</span>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                </>
              ) : (
                <span>Create Template</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
