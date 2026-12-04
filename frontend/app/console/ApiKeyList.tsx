"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../utils/supabase/client";
import { ApiKeyRow, generateRawKey, hashApiKey, maskKeyPrefix } from "../utils/apiKeyHelpers";
import ConfirmationDialog from "../components/ConfirmationDialog";
import SecretKeyDisplayModal from "./SecretKeyDisplayModal";
import { getErrorMessage } from "../utils/errorHelpers";

interface ApiKeyListProps {
  apiKeys: ApiKeyRow[];
  onOpenCreate: () => void;
}

export default function ApiKeyList({
  apiKeys,
  onOpenCreate,
}: ApiKeyListProps) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [keyToRevoke, setKeyToRevoke] = useState<ApiKeyRow | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [keyToRegenerate, setKeyToRegenerate] = useState<ApiKeyRow | null>(null);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [newKeyDisplay, setNewKeyDisplay] = useState<{
    rawKey: string;
    keyName: string;
    isRegenerated: boolean;
  } | null>(null);

  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [regenerateError, setRegenerateError] = useState<string | null>(null);

  // handle key revocation
  const handleConfirmRevoke = async () => {
    if (!keyToRevoke) return;
    setIsRevoking(true);
    setRevokeError(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("api_keys").delete().eq("id", keyToRevoke.id);
      if (error) {
        throw error;
      }
      // close the dialog in the same render that removes the row
      startRefresh(() => {
        router.refresh();
        setKeyToRevoke(null);
        setIsRevoking(false);
      });
    } catch (err) {
      console.error("Failed to revoke API key:", err);
      setRevokeError(getErrorMessage(err, "Failed to revoke API key. Please try again."));
      setIsRevoking(false);
    }
  };

  // handle key regeneration with confirmation and loader
  const handleConfirmRegenerate = async () => {
    if (!keyToRegenerate) return;
    setIsRegenerating(true);
    setRegenerateError(null);
    try {
      const rawKey = generateRawKey();
      const keyHash = await hashApiKey(rawKey);
      const keyPrefix = maskKeyPrefix(rawKey);

      const supabase = createClient();
      const { data: updatedRows, error } = await supabase
        .from("api_keys")
        .update({
          key_prefix: keyPrefix,
          key_hash: keyHash,
          last_used_at: null,
        })
        .eq("id", keyToRegenerate.id)
        .select();

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error("Key update rejected by database permissions. Ensure RLS update policy is active in Supabase.");
      }

      const keyName = keyToRegenerate.name;
      startRefresh(() => {
        router.refresh();
        setKeyToRegenerate(null);
        setIsRegenerating(false);
        setNewKeyDisplay({ rawKey, keyName, isRegenerated: true });
      });
    } catch (err) {
      console.error("Failed to regenerate API key:", err);
      setRegenerateError(getErrorMessage(err, "Failed to regenerate API key. Please check database permissions."));
      setIsRegenerating(false);
    }
  };

  if (apiKeys.length === 0) {
    return (
      <div className="border border-dashed border-theme rounded-xl p-8 text-center bg-surface flex flex-col items-center justify-center">
        <h3 className="text-sm font-bold text-primary tracking-tight">
          No API keys found
        </h3>
        <p className="text-xs text-muted mt-1 max-w-sm leading-normal">
          Create a key to call the PDF API from your backend or scripts.
        </p>
        <button
          type="button"
          onClick={onOpenCreate}
          className="mt-4 px-4 py-2 bg-nav-btn font-semibold text-xs rounded-lg transition-colors cursor-pointer shadow-sm"
        >
          Generate First API Key
        </button>
      </div>
    );
  }

  return (
    <div className="border border-theme bg-surface rounded-xl overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-theme bg-surface-subtle text-muted uppercase text-[10px] tracking-wider">
              <th className="py-2 px-4 font-medium">Key Name</th>
              <th className="py-2 px-4 font-medium">Key</th>
              <th className="py-2 px-4 font-medium">Created</th>
              <th className="py-2 px-4 font-medium">Last Used</th>
              <th className="py-2 px-4 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-theme">
            {apiKeys.map((key) => {
              const createdDate = new Date(key.created_at).toLocaleDateString(undefined, {
                year: "numeric",
                month: "short",
                day: "numeric",
              });
              const lastUsed = key.last_used_at
                ? new Date(key.last_used_at).toLocaleDateString(undefined, {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })
                : "Never used";

              return (
                <tr key={key.id} className="hover:bg-surface-subtle/40 transition-colors">
                  <td className="py-2.5 px-4">
                    <span className="font-semibold text-primary text-xs tracking-tight">
                      {key.name}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-terracotta">
                    <span className="px-2 py-1 rounded bg-surface-subtle border border-theme">
                      {key.key_prefix}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-muted text-xs">
                    {createdDate}
                  </td>
                  <td className="py-2.5 px-4 text-muted text-xs">
                    {lastUsed}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRegenerateError(null);
                          setKeyToRegenerate(key);
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold border border-theme bg-surface-subtle hover:bg-surface text-primary rounded-lg transition-colors cursor-pointer"
                        title="Regenerate this key and replace it with a fresh secret"
                      >
                        Regenerate
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRevokeError(null);
                          setKeyToRevoke(key);
                        }}
                        className="px-2.5 py-1 text-[11px] font-medium text-muted hover:text-red-500 transition-colors cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* regenerate confirmation dialog with loader */}
      <ConfirmationDialog
        isOpen={Boolean(keyToRegenerate)}
        title="Regenerate API Secret Key"
        description={`Are you sure you want to regenerate "${keyToRegenerate?.name}"? Your existing secret key will immediately stop working, and you will receive a brand new key to replace it in your backend services.`}
        confirmLabel="Regenerate Key"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isRegenerating || isRefreshing}
        errorMessage={regenerateError}
        onConfirm={handleConfirmRegenerate}
        onClose={() => {
          if (!isRegenerating) {
            setKeyToRegenerate(null);
            setRegenerateError(null);
          }
        }}
      />

      {/* revoke confirmation dialog */}
      <ConfirmationDialog
        isOpen={Boolean(keyToRevoke)}
        title="Revoke API Key"
        description={`Are you sure you want to revoke the key "${keyToRevoke?.name}"? Any service or script using this key will immediately be denied access.`}
        confirmLabel="Revoke Key"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isRevoking || isRefreshing}
        errorMessage={revokeError}
        onConfirm={handleConfirmRevoke}
        onClose={() => {
          if (!isRevoking) {
            setKeyToRevoke(null);
            setRevokeError(null);
          }
        }}
      />

      {/* modal displaying newly generated/regenerated secret key once */}
      <SecretKeyDisplayModal
        isOpen={Boolean(newKeyDisplay)}
        rawKey={newKeyDisplay?.rawKey || null}
        keyName={newKeyDisplay?.keyName || ""}
        isRegenerated={Boolean(newKeyDisplay?.isRegenerated)}
        onClose={() => setNewKeyDisplay(null)}
      />
    </div>
  );
}
