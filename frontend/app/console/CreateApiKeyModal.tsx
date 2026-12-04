"use client";

import { useState, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../utils/supabase/client";
import { generateRawKey, hashApiKey, maskKeyPrefix } from "../utils/apiKeyHelpers";
import { getErrorMessage } from "../utils/errorHelpers";

interface CreateApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onCreated: (rawKey: string, keyName: string) => void;
}

// modal to enter name and create a new secret api key
export default function CreateApiKeyModal({
  isOpen,
  onClose,
  userId,
  onCreated,
}: CreateApiKeyModalProps) {
  const [name, setName] = useState("");
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [isRefreshing, startRefresh] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // dismiss on escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading && !isRefreshing) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, isRefreshing, onClose]);

  // reset form each time the modal opens
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setName("");
      setError(null);
    }
  }

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim() || "Default API Key";
    setLoading(true);
    setError(null);

    try {
      const rawKey = generateRawKey();
      const keyHash = await hashApiKey(rawKey);
      const keyPrefix = maskKeyPrefix(rawKey);

      const supabase = createClient();
      const { error: insertError } = await supabase.from("api_keys").insert({
        user_id: userId,
        name: trimmedName,
        key_prefix: keyPrefix,
        key_hash: keyHash,
      });

      if (insertError) {
        throw insertError;
      }

      startRefresh(() => {
        router.refresh();
        setLoading(false);
        onClose();
        onCreated(rawKey, trimmedName);
      });
    } catch (err) {
      setError(getErrorMessage(err, "Failed to generate API key."));
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-lg border border-theme bg-surface rounded-xl p-6 shadow-2xl ring-1 ring-black/5 dark:ring-white/10">
        <div className="flex items-center justify-between pb-3 border-b border-theme">
          <h2 className="text-base font-bold text-primary tracking-tight">
            Create API Key
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-muted hover:text-primary text-xs font-semibold px-2 py-1 cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-primary mb-1.5">
              Key Name / Description
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Production backend, Local dev"
              autoFocus
              className="w-full h-10 px-3 text-xs bg-surface-subtle border border-theme rounded-lg text-primary placeholder:text-muted focus:outline-none focus:border-terracotta transition-colors"
            />
            <p className="text-[11px] text-muted mt-1 leading-normal">
              A recognizable label to identify where this key is being used.
            </p>
          </div>

          {error && <p className="text-xs text-red-500 font-medium">{error}</p>}

          <div className="flex justify-end items-center gap-2.5 pt-3 border-t border-theme">
            <button
              type="button"
              onClick={onClose}
              disabled={loading || isRefreshing}
              className="px-3.5 py-2 text-xs font-medium text-muted hover:text-primary transition-colors cursor-pointer disabled:opacity-50 border border-theme bg-surface-subtle hover:bg-surface rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || isRefreshing}
              className="px-4 py-2 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
            >
              {loading || isRefreshing ? "Generating..." : "Create Secret Key"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
