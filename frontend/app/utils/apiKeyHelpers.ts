// api key cryptographic utilities for generation, hashing, and prefix masking

export interface ApiKeyRow {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
}

// compute sha-256 hex hash using standard web crypto api
export async function hashApiKey(rawKey: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(rawKey);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

// generate random high-entropy api secret key
export function generateRawKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `doc_live_${hex}`;
}

// mask key for safe storage and preview
export function maskKeyPrefix(rawKey: string): string {
  const suffix = rawKey.slice(-4);
  return `doc_live_••••••••${suffix}`;
}
