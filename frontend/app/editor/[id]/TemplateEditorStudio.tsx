"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import QRCode from "qrcode";
import { createClient } from "../../utils/supabase/client";
import CustomDropdownSelect from "../../components/CustomDropdownSelect";
import {
  TemplateModel,
  TemplateSection,
  SectionType,
  HeaderConfig,
  MetadataGridConfig,
  ItemsTableConfig,
  CodeVerificationConfig,
  TextBlockConfig,
} from "../../utils/templateTypes";
import { interpolateText } from "../../utils/templateCompiler";

interface TemplateEditorStudioProps {
  initialTemplate: TemplateModel & { id: string };
  userId: string;
}

export default function TemplateEditorStudio({
  initialTemplate,
  userId,
}: TemplateEditorStudioProps) {
  const router = useRouter();
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [template, setTemplate] = useState<TemplateModel & { id: string }>(initialTemplate);
  const [description, setDescription] = useState(initialTemplate.description || "");
  const [isNavigating, startNavigationTransition] = useTransition();
  const [navTarget, setNavTarget] = useState<string | null>(null);

  const handleNav = (target: string, path: string) => {
    if (hasUnsavedChanges) {
      const confirmLeave = window.confirm(
        "You have unsaved changes to this template. Are you sure you want to leave without saving?"
      );
      if (!confirmLeave) return;
    }
    setNavTarget(target);
    startNavigationTransition(() => {
      router.push(path);
    });
  };

  const handleBack = () => {
    if (hasUnsavedChanges) {
      const confirmLeave = window.confirm(
        "You have unsaved changes to this template. Are you sure you want to leave without saving?"
      );
      if (!confirmLeave) return;
    }
    setNavTarget("back");
    startNavigationTransition(() => {
      if (typeof window !== "undefined" && window.history.length > 1) {
        router.back();
      } else {
        router.push("/console");
      }
    });
  };

  // protect from accidental tab close or page reload when unsaved changes exist
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const [sampleData, setSampleData] = useState<Record<string, any>>(
    initialTemplate.sampleData && Object.keys(initialTemplate.sampleData).length > 0
      ? initialTemplate.sampleData
      : {
          invoice_no: "INV-2026-8812",
          issue_date: "2026-10-17",
          customer_name: "Acme Hyperware Ltd",
          customer_email: "billing@acme.com",
          payment_status: "Paid",
          grand_total: "$2,450.00",
          payment_notes: "Wire transfer received via Stripe. Thank you for your business.",
          items: [
            { description: "DocEngine Dedicated Cluster (Monthly)", quantity: 1, unit_price: "$1,800.00", amount: "$1,800.00" },
            { description: "High-Volume PDF Concurrency Worker Addon", quantity: 1, unit_price: "$650.00", amount: "$650.00" },
          ],
        }
  );

  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
    template.sections?.[0]?.id || null
  );
  const [activeTab, setActiveTab] = useState<"properties" | "data">("properties");
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [sampleDataRaw, setSampleDataRaw] = useState(JSON.stringify(sampleData, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState(false);

  // copy template id to clipboard
  const handleCopyTemplateId = () => {
    navigator.clipboard.writeText(template.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  // generate qr code previews for canvas
  useEffect(() => {
    const generateQrs = async () => {
      const qrs: Record<string, string> = {};
      for (const sec of template.sections) {
        if (sec.type === "code_verification") {
          const cfg = sec.config as CodeVerificationConfig;
          const val = interpolateText(cfg.value, sampleData);
          try {
            qrs[sec.id] = await QRCode.toDataURL(val || "https://docengine.dev", {
              width: 100,
              margin: 1,
              color: { dark: template.primaryColor || "#2A3B5F", light: "#FFFFFF" },
            });
          } catch (e) {
            console.error(e);
          }
        }
      }
      setQrPreviews(qrs);
    };
    generateQrs();
  }, [template, sampleData]);

  // save template schema to supabase
  const handleSave = async () => {
    setIsSaving(true);
    setSaveStatus(null);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("templates")
        .update({
          name: template.name,
          description: description,
          page_size: template.pageSize,
          orientation: template.orientation || "portrait",
          schema_json: { sections: template.sections },
          sample_data: sampleData,
          updated_at: new Date().toISOString(),
        })
        .eq("id", template.id);

      if (error) throw error;
      setHasUnsavedChanges(false);
      setSaveStatus("Saved successfully.");
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (err: any) {
      setSaveStatus(`Failed to save: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // trigger pdf generation via worker
  const handleDownloadPdf = async () => {
    setIsGeneratingPdf(true);
    setPdfError(null);
    try {
      const response = await fetch("/api/generate-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          template: { ...template, sampleData },
          data: sampleData,
        }),
      });

      if (!response.ok) {
        const errorJson = await response.json();
        throw new Error(errorJson.details || errorJson.error || "Failed to generate PDF");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${template.name.toLowerCase().replace(/\s+/g, "-")}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      setPdfError(err.message);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // update section config
  const updateSectionConfig = (sectionId: string, newConfig: any) => {
    setHasUnsavedChanges(true);
    setTemplate((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? { ...s, config: newConfig } : s)),
    }));
  };

  // add new section block
  const handleAddSection = (type: SectionType) => {
    const id = `sec_${Date.now()}`;
    let newConfig: any = {};

    if (type === "header") {
      newConfig = { companyName: "Acme Corp", documentTitle: "INVOICE", tagline: "Official Receipt" };
    } else if (type === "metadata_grid") {
      newConfig = {
        columns: 3,
        fields: [
          { label: "Document ID", value: "{{invoice_no}}" },
          { label: "Date", value: "{{issue_date}}" },
          { label: "Customer", value: "{{customer_name}}" },
        ],
      };
    } else if (type === "items_table") {
      newConfig = {
        dataKey: "items",
        columns: [
          { key: "description", label: "Description", width: "60%", align: "left" },
          { key: "quantity", label: "Qty", width: "20%", align: "center" },
          { key: "amount", label: "Amount", width: "20%", align: "right" },
        ],
        showTotals: true,
        totalLabel: "Grand Total",
        totalValue: "{{grand_total}}",
      };
    } else if (type === "code_verification") {
      newConfig = {
        codeType: "qr_code",
        value: "https://verify.docengine.dev/{{invoice_no}}",
        label: "Scan to Verify Document",
        caption: "Cryptographically verifiable payload",
      };
    } else if (type === "text_block") {
      newConfig = { heading: "Terms & Conditions", content: "{{payment_notes}}" };
    }

    setHasUnsavedChanges(true);
    const newSection: TemplateSection = { id, type, config: newConfig };
    setTemplate((prev) => ({ ...prev, sections: [...prev.sections, newSection] }));
    setSelectedSectionId(id);
  };

  // remove section
  const handleRemoveSection = (sectionId: string) => {
    setHasUnsavedChanges(true);
    setTemplate((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== sectionId),
    }));
    if (selectedSectionId === sectionId) {
      setSelectedSectionId(template.sections.find((s) => s.id !== sectionId)?.id || null);
    }
  };

  // reorder sections
  const handleMoveSection = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= template.sections.length) return;
    setHasUnsavedChanges(true);
    const newSections = [...template.sections];
    const [moved] = newSections.splice(index, 1);
    newSections.splice(targetIndex, 0, moved);
    setTemplate((prev) => ({ ...prev, sections: newSections }));
  };

  // handle sample json update
  const handleJsonChange = (val: string) => {
    setSampleDataRaw(val);
    setHasUnsavedChanges(true);
    try {
      const parsed = JSON.parse(val);
      setSampleData(parsed);
      setJsonError(null);
    } catch (e: any) {
      setJsonError("Invalid JSON syntax");
    }
  };

  const selectedSection = template.sections.find((s) => s.id === selectedSectionId);

  return (
    <div className="h-screen max-h-screen overflow-hidden bg-page flex flex-col font-sans select-none">
      {/* top studio toolbar */}
      <header className="h-14 shrink-0 border-b border-theme bg-surface px-5 flex items-center justify-between z-30">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            onMouseEnter={() => router.prefetch("/console")}
            disabled={isNavigating}
            className={`px-2.5 py-1.5 border font-semibold text-xs rounded-lg transition-all duration-200 flex items-center gap-1.5 cursor-pointer disabled:cursor-wait shadow-xs shrink-0 ${
              isNavigating && navTarget === "back"
                ? "border-theme bg-surface text-muted"
                : "border-theme bg-surface-subtle hover:bg-surface hover:border-terracotta/50 text-primary"
            }`}
            title="Go back"
          >
            {isNavigating && navTarget === "back" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-muted" />
            ) : (
              <svg
                className="w-3.5 h-3.5 text-muted transition-colors"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2.5"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
            )}
            <span>{isNavigating && navTarget === "back" ? "Returning..." : "Back"}</span>
          </button>
          <div className="h-4 w-[1px] bg-theme" />
          <input
            type="text"
            value={template.name}
            onChange={(e) => {
              setTemplate((prev) => ({ ...prev, name: e.target.value }));
              setHasUnsavedChanges(true);
            }}
            placeholder="Template Name"
            className="h-8 px-2 text-xs font-bold text-primary bg-surface-subtle border border-theme rounded-md focus:outline-none focus:border-terracotta transition-colors w-36"
            title="Template Name"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setHasUnsavedChanges(true);
            }}
            placeholder="Description (optional)"
            className="h-8 px-2 text-xs text-muted hover:text-primary focus:text-primary bg-surface-subtle border border-theme rounded-md focus:outline-none focus:border-terracotta transition-colors w-44 hidden xl:inline-block"
            title="Template Description"
          />
          <CustomDropdownSelect
            value={template.pageSize}
            onChange={(val) => {
              setTemplate((prev) => ({ ...prev, pageSize: val as any }));
              setHasUnsavedChanges(true);
            }}
            options={[
              { value: "A4", label: "A4 Print" },
              { value: "Letter", label: "US Letter" },
            ]}
            className="w-28"
          />
          <CustomDropdownSelect
            value={template.orientation || "portrait"}
            onChange={(val) => {
              setTemplate((prev) => ({ ...prev, orientation: val as any }));
              setHasUnsavedChanges(true);
            }}
            options={[
              { value: "portrait", label: "Portrait" },
              { value: "landscape", label: "Landscape" },
            ]}
            className="w-28"
          />
          <button
            type="button"
            onClick={handleCopyTemplateId}
            className="h-8 px-2.5 rounded-lg border border-theme bg-surface-subtle hover:bg-surface text-[11px] font-mono text-muted hover:text-primary transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0"
            title="Click to copy full Template ID for API calls"
          >
            <svg
              className="w-3.5 h-3.5 text-muted shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376h3.375c.621 0 1.125-.504 1.125-1.125V11.25c0-4.46-3.243-8.161-7.5-8.876a9.06 9.06 0 00-1.5-.124H9.375c-.621 0-1.125.504-1.125 1.125v3.5m7.5 10.375H9.375a1.125 1.125 0 01-1.125-1.125v-9.25m12 6.625v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5a3.375 3.375 0 00-3.375-3.375H9.75"
              />
            </svg>
            <span>{copiedId ? "Copied ID!" : `ID: ${template.id.slice(0, 8)}...`}</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          {hasUnsavedChanges && !saveStatus && (
            <span className="text-[11px] text-muted italic">Unsaved changes</span>
          )}
          {saveStatus && (
            <span className="text-[11px] text-terracotta font-medium">{saveStatus}</span>
          )}
          {pdfError && (
            <span className="text-[11px] text-red-500 font-medium truncate max-w-xs">{pdfError}</span>
          )}
          <button
            type="button"
            onClick={() => handleNav("batch", `/batch/${template.id}`)}
            onMouseEnter={() => router.prefetch(`/batch/${template.id}`)}
            disabled={isNavigating}
            className={`px-3 py-1.5 text-xs font-semibold border rounded-md transition-all duration-200 cursor-pointer disabled:cursor-wait shadow-xs flex items-center gap-1.5 ${
              isNavigating && navTarget === "batch"
                ? "border-terracotta bg-surface text-terracotta ring-1 ring-terracotta/30"
                : "border-theme bg-surface-subtle hover:border-terracotta/50 text-primary"
            }`}
            title="Open spreadsheet batch generator for this template"
          >
            {isNavigating && navTarget === "batch" ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-terracotta" />
                <span>Opening Batch...</span>
              </>
            ) : (
              <span>Run Batch</span>
            )}
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-3.5 py-1.5 text-xs font-semibold border border-theme bg-surface-subtle hover:border-terracotta text-primary rounded-md transition-colors cursor-pointer disabled:opacity-50"
          >
            {isSaving ? "Saving..." : "Save Template"}
          </button>
          <button
            onClick={handleDownloadPdf}
            disabled={isGeneratingPdf}
            className="px-4 py-1.5 text-xs font-semibold bg-nav-btn text-white rounded-md transition-colors cursor-pointer disabled:opacity-50 shadow-xs flex items-center gap-2"
          >
            {isGeneratingPdf ? "Rendering PDF..." : "Download PDF"}
          </button>
        </div>
      </header>

      {/* 3-panel workspace */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* left panel: block hierarchy and section inserter */}
        <aside className="w-64 border-r border-theme bg-surface flex flex-col shrink-0 h-full overflow-hidden">
          <div className="p-3.5 border-b border-theme flex items-center justify-between shrink-0">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">
              Document Blocks ({template.sections.length})
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-0">
            {template.sections.map((section, idx) => {
              const isSelected = section.id === selectedSectionId;
              return (
                <div
                  key={section.id}
                  onClick={() => setSelectedSectionId(section.id)}
                  className={`p-2.5 border rounded-md cursor-pointer transition-colors flex items-center justify-between text-xs ${
                    isSelected
                      ? "border-terracotta bg-surface-subtle font-semibold text-primary"
                      : "border-theme bg-surface hover:border-terracotta/50 text-muted"
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="text-[10px] text-muted font-mono">{idx + 1}.</span>
                    <span className="capitalize truncate">
                      {section.type.replace(/_/g, " ")}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 opacity-70 hover:opacity-100" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => handleMoveSection(idx, "up")}
                      disabled={idx === 0}
                      className="p-1 hover:text-primary disabled:opacity-30 cursor-pointer"
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveSection(idx, "down")}
                      disabled={idx === template.sections.length - 1}
                      className="p-1 hover:text-primary disabled:opacity-30 cursor-pointer"
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveSection(section.id)}
                      className="p-1 hover:text-red-500 cursor-pointer ml-1"
                      title="Remove section"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3 border-t border-theme bg-surface-subtle">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted mb-2">
              Add Section
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => handleAddSection("header")}
                className="p-1.5 border border-theme bg-surface rounded hover:border-terracotta text-primary text-left cursor-pointer"
              >
                + Header
              </button>
              <button
                type="button"
                onClick={() => handleAddSection("metadata_grid")}
                className="p-1.5 border border-theme bg-surface rounded hover:border-terracotta text-primary text-left cursor-pointer"
              >
                + Info Grid
              </button>
              <button
                type="button"
                onClick={() => handleAddSection("items_table")}
                className="p-1.5 border border-theme bg-surface rounded hover:border-terracotta text-primary text-left cursor-pointer"
              >
                + Items Table
              </button>
              <button
                type="button"
                onClick={() => handleAddSection("code_verification")}
                className="p-1.5 border border-theme bg-surface rounded hover:border-terracotta text-primary text-left cursor-pointer"
              >
                + QR Code
              </button>
              <button
                type="button"
                onClick={() => handleAddSection("text_block")}
                className="col-span-2 p-1.5 border border-theme bg-surface rounded hover:border-terracotta text-primary text-left cursor-pointer"
              >
                + Notes &amp; Terms
              </button>
            </div>
          </div>
        </aside>

        {/* center panel: interactive a4 document canvas */}
        <main className="flex-1 overflow-y-auto p-6 lg:p-10 flex justify-center items-start bg-page min-h-0">
          <div
            className="w-full max-w-[720px] bg-white text-[#2A3B5F] rounded-lg border border-[#DCDCDA] p-8 shadow-md min-h-[960px] flex flex-col justify-between"
            style={{ fontFamily: "sans-serif" }}
          >
            <div className="space-y-6">
              {template.sections.map((section) => {
                const isSelected = section.id === selectedSectionId;

                return (
                  <div
                    key={section.id}
                    onClick={() => setSelectedSectionId(section.id)}
                    className={`cursor-pointer transition-all rounded p-2 relative ${
                      isSelected ? "ring-2 ring-terracotta/80 bg-orange-50/20" : "hover:bg-slate-50/50"
                    }`}
                  >
                    {/* header section preview */}
                    {section.type === "header" && (() => {
                      const cfg = section.config as HeaderConfig;
                      return (
                        <div className="flex justify-between items-start pb-4 border-b-2 border-[#2A3B5F]">
                          <div>
                            <div className="text-xl font-bold text-[#2A3B5F]">
                              {interpolateText(cfg.companyName, sampleData)}
                            </div>
                            {cfg.tagline && (
                              <div className="text-xs text-slate-500 mt-1">
                                {interpolateText(cfg.tagline, sampleData)}
                              </div>
                            )}
                          </div>
                          <div className="text-2xl font-black text-[#D98F56] tracking-tight">
                            {interpolateText(cfg.documentTitle, sampleData)}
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
                              <div className="text-[10px] uppercase font-bold text-slate-500">{f.label}</div>
                              <div className="text-xs font-semibold text-[#2A3B5F] mt-0.5">
                                {interpolateText(f.value, sampleData)}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}

                    {/* items table preview */}
                    {section.type === "items_table" && (() => {
                      const cfg = section.config as ItemsTableConfig;
                      const rows = Array.isArray(sampleData[cfg.dataKey]) ? sampleData[cfg.dataKey] : [];

                      return (
                        <div className="border border-[#DCDCDA] rounded overflow-hidden bg-white text-xs">
                          <table className="w-full text-left">
                            <thead className="bg-[#F6F6F4] text-[10px] uppercase font-bold text-slate-600">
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
                                rows.map((row: any, rIdx: number) => (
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
                              <tfoot className="border-t-2 border-[#2A3B5F] bg-[#F6F6F4]">
                                <tr>
                                  <td colSpan={(cfg.columns?.length || 2) - 1} className="p-2.5 text-right font-bold text-slate-600">
                                    {cfg.totalLabel || "Total"}:
                                  </td>
                                  <td className="p-2.5 text-right font-bold text-sm text-[#2A3B5F]">
                                    {interpolateText(cfg.totalValue, sampleData)}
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
                      const val = interpolateText(cfg.value, sampleData);

                      return (
                        <div className="flex items-center gap-4 p-3 border border-dashed border-[#DCDCDA] rounded bg-[#FDFDFD]">
                          {qrPreviews[section.id] ? (
                            <img src={qrPreviews[section.id]} alt="QR" className="w-16 h-16 rounded border border-[#DCDCDA]" />
                          ) : (
                            <div className="w-16 h-16 bg-slate-100 rounded flex items-center justify-center text-[10px] text-slate-400">
                              QR
                            </div>
                          )}
                          <div>
                            <div className="text-xs font-bold uppercase tracking-wider text-[#2A3B5F]">
                              {cfg.label || "Authenticity Verification"}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{cfg.caption}</div>
                            <div className="text-[10px] font-mono text-[#D98F56] mt-1 break-all">{val}</div>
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
                            <div className="text-[11px] font-bold text-[#2A3B5F] uppercase mb-1">
                              {cfg.heading}
                            </div>
                          )}
                          <div className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                            {interpolateText(cfg.content, sampleData)}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>

            <div className="mt-8 pt-4 border-t border-[#E8E8E5] text-[10px] text-slate-400 flex justify-between">
              <span>DocEngine Document ID: {template.id}</span>
              <span>Rendered on demand</span>
            </div>
          </div>
        </main>

        {/* right panel: section properties inspector & sample data editor */}
        <aside className="w-80 border-l border-theme bg-surface flex flex-col shrink-0 h-full overflow-hidden">
          <div className="h-10 border-b border-theme flex shrink-0">
            <button
              onClick={() => setActiveTab("properties")}
              className={`flex-1 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "properties"
                  ? "border-terracotta text-primary bg-surface-subtle"
                  : "border-transparent text-muted hover:text-primary"
              }`}
            >
              Block Inspector
            </button>
            <button
              onClick={() => setActiveTab("data")}
              className={`flex-1 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === "data"
                  ? "border-terracotta text-primary bg-surface-subtle"
                  : "border-transparent text-muted hover:text-primary"
              }`}
            >
              Test JSON Data
            </button>
          </div>

          <div className={`flex-1 min-h-0 ${activeTab === "data" ? "flex flex-col p-4 overflow-hidden" : "p-4 overflow-y-auto"}`}>
            {activeTab === "properties" ? (
              selectedSection ? (
                <div className="space-y-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
                      Selected Block
                    </span>
                    <h3 className="text-sm font-bold text-primary capitalize mt-0.5">
                      {selectedSection.type.replace(/_/g, " ")}
                    </h3>
                  </div>

                  {/* header form */}
                  {selectedSection.type === "header" && (() => {
                    const cfg = selectedSection.config as HeaderConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Company Name</label>
                          <input
                            type="text"
                            value={cfg.companyName}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, companyName: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Document Title</label>
                          <input
                            type="text"
                            value={cfg.documentTitle}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, documentTitle: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Tagline</label>
                          <input
                            type="text"
                            value={cfg.tagline || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, tagline: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* metadata grid form */}
                  {selectedSection.type === "metadata_grid" && (() => {
                    const cfg = selectedSection.config as MetadataGridConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Columns</label>
                          <div className="flex gap-2">
                            {([2, 3, 4] as const).map((num) => (
                              <button
                                key={num}
                                type="button"
                                onClick={() => updateSectionConfig(selectedSection.id, { ...cfg, columns: num })}
                                className={`flex-1 py-1 border rounded text-xs cursor-pointer ${
                                  cfg.columns === num ? "border-terracotta bg-surface-subtle font-bold" : "border-theme"
                                }`}
                              >
                                {num}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1.5">Fields</label>
                          <div className="space-y-2">
                            {(cfg.fields || []).map((f, idx) => (
                              <div key={idx} className="p-2 border border-theme rounded-md bg-surface-subtle space-y-1.5">
                                <div className="flex justify-between items-center">
                                  <span className="text-[10px] text-muted font-bold">Field #{idx + 1}</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextFields = cfg.fields.filter((_, i) => i !== idx);
                                      updateSectionConfig(selectedSection.id, { ...cfg, fields: nextFields });
                                    }}
                                    className="text-[10px] text-red-500 hover:underline cursor-pointer"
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
                                    updateSectionConfig(selectedSection.id, { ...cfg, fields: nextFields });
                                  }}
                                  className="w-full h-7 px-2 bg-surface border border-theme rounded text-[11px] focus:outline-none focus:border-terracotta"
                                />
                                <input
                                  type="text"
                                  value={f.value}
                                  placeholder="Value e.g. {{variable}}"
                                  onChange={(e) => {
                                    const nextFields = [...cfg.fields];
                                    nextFields[idx] = { ...nextFields[idx], value: e.target.value };
                                    updateSectionConfig(selectedSection.id, { ...cfg, fields: nextFields });
                                  }}
                                  className="w-full h-7 px-2 font-mono bg-surface border border-theme rounded text-[11px] focus:outline-none focus:border-terracotta text-terracotta"
                                />
                              </div>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              const nextFields = [...(cfg.fields || []), { label: "New Field", value: "{{custom_key}}" }];
                              updateSectionConfig(selectedSection.id, { ...cfg, fields: nextFields });
                            }}
                            className="mt-2 w-full py-1.5 border border-dashed border-theme hover:border-terracotta rounded text-xs text-primary font-medium cursor-pointer"
                          >
                            + Add Grid Field
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* items table form */}
                  {selectedSection.type === "items_table" && (() => {
                    const cfg = selectedSection.config as ItemsTableConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Data Key in JSON</label>
                          <input
                            type="text"
                            value={cfg.dataKey}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, dataKey: e.target.value })}
                            className="w-full h-8 px-2 font-mono bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Total Value Binding</label>
                          <input
                            type="text"
                            value={cfg.totalValue || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, totalValue: e.target.value })}
                            placeholder="{{grand_total}}"
                            className="w-full h-8 px-2 font-mono bg-surface-subtle border border-theme rounded-md text-terracotta text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* code verification form */}
                  {selectedSection.type === "code_verification" && (() => {
                    const cfg = selectedSection.config as CodeVerificationConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">QR Value / Verification URL</label>
                          <input
                            type="text"
                            value={cfg.value}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, value: e.target.value })}
                            placeholder="https://verify.domain.com/{{invoice_no}}"
                            className="w-full h-8 px-2 font-mono text-terracotta bg-surface-subtle border border-theme rounded-md text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Label</label>
                          <input
                            type="text"
                            value={cfg.label || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, label: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Caption</label>
                          <input
                            type="text"
                            value={cfg.caption || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, caption: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  {/* text block form */}
                  {selectedSection.type === "text_block" && (() => {
                    const cfg = selectedSection.config as TextBlockConfig;
                    return (
                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Heading</label>
                          <input
                            type="text"
                            value={cfg.heading || ""}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, heading: e.target.value })}
                            className="w-full h-8 px-2 bg-surface-subtle border border-theme rounded-md text-primary text-xs focus:outline-none focus:border-terracotta"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-primary mb-1">Content (Supports variables)</label>
                          <textarea
                            rows={4}
                            value={cfg.content}
                            onChange={(e) => updateSectionConfig(selectedSection.id, { ...cfg, content: e.target.value })}
                            className="w-full p-2 font-mono text-xs bg-surface-subtle border border-theme rounded-md text-primary focus:outline-none focus:border-terracotta"
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <div className="text-center py-10 text-muted text-xs">
                  Select a section block on the canvas or left panel to edit its properties.
                </div>
              )
            ) : (
              <div className="h-full flex flex-col gap-2 min-h-0">
                <div className="flex items-center justify-between shrink-0">
                  <span className="text-[11px] text-muted">
                    Test Variables (JSON):
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        const parsed = JSON.parse(sampleDataRaw);
                        setSampleDataRaw(JSON.stringify(parsed, null, 2));
                        setJsonError(null);
                      } catch (e: any) {
                        setJsonError("Cannot format invalid JSON");
                      }
                    }}
                    className="text-[10px] text-muted hover:text-primary font-medium px-2 py-0.5 rounded border border-theme bg-surface-subtle transition-colors cursor-pointer"
                  >
                    Format JSON
                  </button>
                </div>

                <textarea
                  value={sampleDataRaw}
                  onChange={(e) => handleJsonChange(e.target.value)}
                  spellCheck={false}
                  className={`flex-1 w-full p-3 font-mono text-xs leading-relaxed bg-surface-subtle border rounded-lg text-primary focus:outline-none resize-none transition-colors ${
                    jsonError ? "border-red-500" : "border-theme focus:border-terracotta"
                  }`}
                />

                {jsonError ? (
                  <p className="text-[11px] text-red-500 font-medium shrink-0">{jsonError}</p>
                ) : (
                  <p className="text-[10px] text-muted shrink-0">
                    Values update live on the canvas and persist when saving.
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
