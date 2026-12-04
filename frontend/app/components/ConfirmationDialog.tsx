"use client";

import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";

interface ConfirmationDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "primary";
  isLoading?: boolean;
  requireVerificationText?: string; // e.g. "DELETE"
  verificationPrompt?: string;
  errorMessage?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

// reusable modal dialog with single or double confirmation for non-reversible actions
export default function ConfirmationDialog({
  isOpen,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  isLoading = false,
  requireVerificationText,
  verificationPrompt,
  errorMessage,
  onConfirm,
  onClose,
}: ConfirmationDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [typedText, setTypedText] = useState("");

  // reset state each time the modal opens
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setStep(1);
      setTypedText("");
    }
  }

  // dismiss on escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const isDoubleConfirm = Boolean(requireVerificationText);
  const isInputValid =
    !isDoubleConfirm ||
    typedText.trim() === requireVerificationText;

  const handleNextOrConfirm = () => {
    if (isDoubleConfirm && step === 1) {
      setStep(2);
      return;
    }
    onConfirm();
  };

  const handleClose = () => {
    setStep(1);
    setTypedText("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md border border-theme bg-surface rounded-xl p-6 shadow-2xl ring-1 ring-black/5 dark:ring-white/10">
        {step === 1 ? (
          <div>
            <h3 className="text-base font-bold text-primary tracking-tight">
              {title}
            </h3>
            <p className="text-xs text-muted mt-2 leading-relaxed">
              {description}
            </p>

            {errorMessage && (
              <div className="mt-3 p-2.5 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-500 font-medium">
                {errorMessage}
              </div>
            )}

            <div className="flex justify-end items-center gap-2.5 mt-6 pt-4 border-t border-theme">
              <button
                type="button"
                onClick={handleClose}
                disabled={isLoading}
                className="px-3.5 py-2 text-xs font-medium text-muted hover:text-primary transition-colors cursor-pointer disabled:opacity-50 border border-theme bg-surface-subtle hover:bg-surface rounded-lg"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={handleNextOrConfirm}
                disabled={isLoading}
                className={`px-4 py-2 font-semibold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50 shadow-xs flex items-center gap-1.5 ${
                  variant === "danger"
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "bg-nav-btn text-white"
                }`}
              >
                {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isLoading ? "Processing..." : isDoubleConfirm ? "Continue" : confirmLabel}</span>
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="text-[11px] font-bold text-red-500 uppercase tracking-wider mb-1.5">
              Non-Reversible Action
            </div>

            <h3 className="text-base font-bold text-primary tracking-tight mt-1">
              Final Confirmation
            </h3>
            <p className="text-xs text-muted mt-1.5 leading-relaxed">
              {verificationPrompt ||
                "This action cannot be undone. All layout blocks, variable mappings, and configurations for this template will be permanently destroyed."}
            </p>

            <div className="mt-4">
              <label
                htmlFor="verification-input"
                className="block text-xs font-semibold text-primary mb-1.5"
              >
                To confirm, type &apos;
                <span
                  className="font-mono text-red-500 font-bold select-all"
                  title="Click to select"
                >
                  {requireVerificationText}
                </span>
                &apos; below:
              </label>
              <input
                id="verification-input"
                type="text"
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                autoFocus
                placeholder={`Type ${requireVerificationText} to confirm`}
                className="w-full h-10 px-3 text-xs font-mono bg-surface-subtle border border-theme rounded-lg text-primary placeholder:text-muted focus:outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/30 transition-all"
              />
            </div>

            {errorMessage && (
              <div className="mt-3 p-2.5 rounded-lg border border-red-500/30 bg-red-500/10 text-xs text-red-500 font-medium">
                {errorMessage}
              </div>
            )}

            <div className="flex justify-end items-center gap-2.5 mt-6 pt-4 border-t border-theme">
              <button
                type="button"
                onClick={handleClose}
                disabled={isLoading}
                className="px-3.5 py-2 text-xs font-medium text-muted hover:text-primary transition-colors cursor-pointer disabled:opacity-50 border border-theme bg-surface-subtle hover:bg-surface rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleNextOrConfirm}
                disabled={!isInputValid || isLoading}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs flex items-center gap-1.5"
              >
                {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isLoading ? "Deleting..." : confirmLabel}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
