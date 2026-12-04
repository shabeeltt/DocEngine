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
  // when set, the user has to type this word before confirming
  requireVerificationText?: string;
  errorMessage?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

// small confirm dialog, optionally asks the user to type a word first
export default function ConfirmationDialog({
  isOpen,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  isLoading = false,
  requireVerificationText,
  errorMessage,
  onConfirm,
  onClose,
}: ConfirmationDialogProps) {
  const [typedText, setTypedText] = useState("");

  // clear the typed word each time the dialog opens
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setTypedText("");
  }

  // close on escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const canConfirm =
    !isLoading && (!requireVerificationText || typedText.trim() === requireVerificationText);

  const confirmStyle =
    variant === "danger" ? "bg-red-600 hover:bg-red-700 text-white" : "bg-nav-btn";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={() => !isLoading && onClose()}
    >
      <div
        className="w-full max-w-sm border border-theme bg-surface rounded-lg p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold text-primary">{title}</h3>
        <p className="text-xs text-muted mt-1.5 leading-relaxed break-words">{description}</p>

        {requireVerificationText && (
          <div className="mt-4">
            <label htmlFor="verification-input" className="block text-xs text-muted mb-1.5">
              Type <span className="font-mono font-semibold text-primary select-all">{requireVerificationText}</span> to confirm
            </label>
            <input
              id="verification-input"
              type="text"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && canConfirm && onConfirm()}
              autoFocus
              autoComplete="off"
              className="w-full h-8 px-2.5 text-xs font-mono bg-surface-subtle border border-theme rounded-md text-primary focus:outline-none focus:border-muted"
            />
          </div>
        )}

        {errorMessage && <p className="mt-3 text-xs text-red-600">{errorMessage}</p>}

        <div className="flex justify-end gap-2 mt-5">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="h-8 px-3 text-xs font-medium border border-theme bg-surface hover:bg-surface-subtle text-primary rounded-md cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!canConfirm}
            className={`h-8 px-3 text-xs font-medium rounded-md cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 ${confirmStyle}`}
          >
            <span>{confirmLabel}</span>
            {isLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          </button>
        </div>
      </div>
    </div>
  );
}
