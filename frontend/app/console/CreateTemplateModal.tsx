"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "../utils/supabase/client";
import { DEFAULT_INVOICE_TEMPLATE, TemplateModel } from "../utils/templateTypes";
import { getErrorMessage } from "../utils/errorHelpers";

interface CreateTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
}

export default function CreateTemplateModal({
  isOpen,
  onClose,
  userId,
}: CreateTemplateModalProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [preset, setPreset] = useState<"invoice" | "blank">("invoice");
  const [pageSize, setPageSize] = useState<"A4" | "Letter">("A4");
  const [loading, setLoading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError("Give your template a name.");
      return;
    }

    setLoading(true);
    setError(null);

    const templateData: TemplateModel =
      preset === "invoice"
        ? {
            ...DEFAULT_INVOICE_TEMPLATE,
            name: name.trim(),
            pageSize,
          }
        : {
            name: name.trim(),
            description: "Custom document layout",
            pageSize,
            orientation: "portrait",
            primaryColor: "#2A3B5F",
            accentColor: "#D98F56",
            sections: [
              {
                id: "sec_header",
                type: "header",
                config: {
                  companyName: "Acme Corp",
                  documentTitle: name.trim().toUpperCase(),
                },
              },
            ],
            sampleData: {},
          };

    try {
      const supabase = createClient();
      const { data, error: insertError } = await supabase
        .from("templates")
        .insert({
          user_id: userId,
          name: name.trim(),
          description: templateData.description || "",
          page_size: pageSize,
          orientation: "portrait",
          schema_json: { sections: templateData.sections },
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
      <div className="w-full max-w-lg border border-theme bg-surface rounded-lg p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-bold text-primary tracking-tight">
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
              className={`w-full h-9 px-3 text-xs bg-surface border rounded-lg text-primary placeholder:text-muted focus:outline-none transition-colors ${
                nameError ? "border-red-500 focus:border-red-500" : "border-theme focus:border-terracotta"
              }`}
            />
            {nameError && <p className="text-[11px] text-red-500 mt-1">{nameError}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1.5">
              Starting Preset
            </label>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <button
                type="button"
                onClick={() => setPreset("invoice")}
                className={`p-3.5 flex flex-col justify-start items-start text-left h-full border rounded-lg transition-colors cursor-pointer ${
                  preset === "invoice"
                    ? "border-terracotta bg-surface-subtle"
                    : "border-theme bg-surface hover:border-terracotta/50"
                }`}
              >
                <div className="font-semibold text-primary">Invoice with QR</div>
                <div className="text-[11px] text-muted mt-1.5 leading-normal">
                  Pre-configured line items table, metadata grid, and verification QR code.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPreset("blank")}
                className={`p-3.5 flex flex-col justify-start items-start text-left h-full border rounded-lg transition-colors cursor-pointer ${
                  preset === "blank"
                    ? "border-terracotta bg-surface-subtle"
                    : "border-theme bg-surface hover:border-terracotta/50"
                }`}
              >
                <div className="font-semibold text-primary">Blank Canvas</div>
                <div className="text-[11px] text-muted mt-1.5 leading-normal">
                  Start with a simple minimal header section and build custom blocks.
                </div>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-primary mb-1.5">
              Page Format
            </label>
            <div className="flex gap-2">
              {(["A4", "Letter"] as const).map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPageSize(size)}
                  className={`flex-1 py-1.5 text-xs font-semibold border rounded-lg transition-colors cursor-pointer ${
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
              className="px-4 py-1.5 bg-nav-btn font-semibold text-xs rounded-md transition-all duration-200 cursor-pointer disabled:opacity-85 disabled:cursor-wait shadow-sm flex items-center gap-1.5"
            >
              {busy ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Creating & Opening...</span>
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
