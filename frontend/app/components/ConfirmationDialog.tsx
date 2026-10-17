"use client";

import { useState, useEffect } from "react";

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
  onConfirm,
  onClose,
}: ConfirmationDialogProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [typedText, setTypedText] = useState("");

  // reset state when modal opens or closes
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setTypedText("");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isDoubleConfirm = Boolean(requireVerificationText);
  const isInputValid =
    !isDoubleConfirm ||
    typedText.trim().toUpperCase() === requireVerificationText?.toUpperCase();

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
      <div className="w-full max-w-sm border border-theme bg-surface rounded-lg p-5 shadow-2xl">
        {step === 1 ? (
          <div>
            <h3 className="text-sm font-bold text-primary tracking-tight">
              {title}
            </h3>
            <p className="text-xs text-muted mt-1.5 leading-normal">
              {description}
            </p>

            <div className="flex justify-end items-center gap-2 mt-5">
              <button
                type="button"
                onClick={handleClose}
                disabled={isLoading}
                className="px-3 py-1.5 text-xs font-medium text-muted hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={handleNextOrConfirm}
                disabled={isLoading}
                className={`px-3.5 py-1.5 font-semibold text-xs rounded-md transition-colors cursor-pointer disabled:opacity-50 shadow-xs ${
                  variant === "danger"
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "bg-nav-btn text-white"
                }`}
              >
                {isDoubleConfirm ? "Continue" : confirmLabel}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-2 text-red-500 font-bold text-xs uppercase tracking-wider">
              <span>Non-Reversible Action</span>
            </div>

            <h3 className="text-sm font-bold text-primary tracking-tight mt-1.5">
              Final Confirmation
            </h3>
            <p className="text-xs text-muted mt-1 leading-normal">
              {verificationPrompt ||
                "This action cannot be undone. All layout blocks, variable mappings, and configurations for this template will be permanently destroyed."}
            </p>

            <div className="mt-4">
              <label
                htmlFor="verification-input"
                className="block text-[11px] font-semibold text-primary mb-1"
              >
                To confirm, type <span className="font-mono text-red-500 font-bold">{requireVerificationText}</span> below:
              </label>
              <input
                id="verification-input"
                type="text"
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                autoFocus
                placeholder={`Type ${requireVerificationText} to confirm`}
                className="w-full h-8 px-2.5 text-xs font-mono bg-surface border border-theme rounded-md text-primary placeholder:text-muted focus:outline-none focus:border-red-500 transition-colors"
              />
            </div>

            <div className="flex justify-end items-center gap-2 mt-5">
              <button
                type="button"
                onClick={handleClose}
                disabled={isLoading}
                className="px-3 py-1.5 text-xs font-medium text-muted hover:text-primary transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleNextOrConfirm}
                disabled={!isInputValid || isLoading}
                className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs"
              >
                {isLoading ? "Deleting..." : confirmLabel}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
