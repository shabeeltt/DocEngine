"use client";

import { useState, useEffect } from "react";
import { Copy, Check, AlertTriangle } from "lucide-react";

interface SecretKeyDisplayModalProps {
  isOpen: boolean;
  rawKey: string | null;
  keyName: string;
  isRegenerated?: boolean;
  onClose: () => void;
}

// modal showing the full secret api key exactly once upon generation
export default function SecretKeyDisplayModal({
  isOpen,
  rawKey,
  keyName,
  isRegenerated = false,
  onClose,
}: SecretKeyDisplayModalProps) {
  const [copied, setCopied] = useState(false);

  // dismiss on escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !rawKey) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy key to clipboard:", err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-lg border border-theme bg-surface rounded-xl p-6 shadow-2xl ring-1 ring-black/5 dark:ring-white/10">
        <div className="flex items-center justify-between pb-3 border-b border-theme">
          <div>
            <h2 className="text-base font-bold text-primary tracking-tight">
              {isRegenerated ? "API Secret Key Regenerated" : "API Secret Key Generated"}
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Key name: <span className="text-primary font-semibold">{keyName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted hover:text-primary text-xs font-semibold px-2 py-1 cursor-pointer transition-colors"
          >
            ✕
          </button>
        </div>

        <div className="my-5 space-y-4">
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-terracotta/10 border border-terracotta/30 text-terracotta text-xs leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-terracotta" />
            <div>
              {isRegenerated ? (
                <>
                  <span className="font-bold">Your previous key has been deactivated.</span> Please copy and replace it in your backend services now. For your security, this key will never be displayed again.
                </>
              ) : (
                <>
                  <span className="font-bold">Save this secret key somewhere safe.</span> For your security, this key will never be displayed again after closing this window.
                </>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-muted uppercase tracking-wider mb-1.5">
              Secret API Key
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={rawKey}
                className="flex-1 h-10 px-3 text-xs font-mono bg-surface-subtle border border-theme rounded-lg text-primary select-all focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="h-10 px-4 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-xs flex items-center gap-1.5 shrink-0"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-green-500" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-muted" />
                    <span>Copy Key</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-3 border-t border-theme">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-theme bg-surface-subtle hover:bg-surface text-primary font-semibold text-xs rounded-lg transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
