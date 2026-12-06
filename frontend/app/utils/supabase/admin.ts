import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createServerCookieClient } from "./server";
import { TemplateSection, TemplateData } from "../templateTypes";

// a row from the templates table
export interface TemplateRecord {
  id: string;
  user_id: string;
  name: string;
  page_size: "A4" | "Letter" | null;
  orientation: "portrait" | "landscape" | null;
  schema_json: {
    sections?: TemplateSection[];
    fontFamily?: "sans" | "serif" | "mono";
    primaryColor?: string;
    accentColor?: string;
  } | null;
  sample_data: TemplateData | null;
}

// server-only supabase client using the service role key (bypasses rls)
export function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return null;
  }

  return createSupabaseClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// looks up an api key by its hash. needs the service role key, since api calls have no session cookie
export async function validateApiKeyRecord(
  keyHash: string
): Promise<{ id: string; user_id: string } | null> {
  const admin = getAdminClient();
  if (!admin) {
    console.error("SUPABASE_SERVICE_ROLE_KEY is not set. api key requests are disabled.");
    return null;
  }

  const { data, error } = await admin
    .from("api_keys")
    .select("id, user_id")
    .eq("key_hash", keyHash)
    .single();

  if (error || !data) {
    return null;
  }

  // update last used time without blocking the request
  admin
    .from("api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id)
    .then(() => {});

  return data;
}

// fetches a template owned by the given user
export async function getTemplateForUser(
  templateId: string,
  userId: string
): Promise<{ data: TemplateRecord | null; error: unknown }> {
  const admin = getAdminClient();
  if (admin) {
    return await admin
      .from("templates")
      .select("*")
      .eq("id", templateId)
      .eq("user_id", userId)
      .single();
  }

  // without the service role key, fall back to the session cookie (rls limits rows to the owner)
  const cookieClient = await createServerCookieClient();
  return await cookieClient
    .from("templates")
    .select("*")
    .eq("id", templateId)
    .eq("user_id", userId)
    .single();
}

// writes a generation log entry. only the server writes logs, so it needs the service role key
export async function recordGenerationLog(params: {
  userId: string;
  templateId?: string | null;
  source: "api" | "excel_batch" | "preview";
  status: "success" | "failed";
  durationMs: number;
  errorMessage?: string;
}) {
  const admin = getAdminClient();
  if (!admin) {
    console.error("SUPABASE_SERVICE_ROLE_KEY is not set. generation log skipped.");
    return;
  }

  try {
    const row = {
      user_id: params.userId,
      template_id: params.templateId || null,
      source: params.source,
      status: params.status,
      duration_ms: params.durationMs,
    };
    let { error } = await admin
      .from("generation_logs")
      .insert({ ...row, error_message: params.errorMessage?.slice(0, 500) || null });
    // projects that have not run add-log-error-message.sql yet: save the log without the message
    if (error) ({ error } = await admin.from("generation_logs").insert(row));
    if (error) console.error("failed to record generation log:", error.message);
  } catch (err) {
    console.error("failed to record generation log:", err);
  }
}

// how many pdfs a user made in the last minute, counted from the shared logs, so the limit holds
// across every server copy. returns null when it cannot be counted, and the caller lets the request through.
export async function countRecentGenerations(
  userId: string,
  sources: Array<"api" | "excel_batch" | "preview">,
  windowMs = 60_000
): Promise<number | null> {
  const admin = getAdminClient();
  if (!admin) return null;
  // never throws: the caller may return early without waiting for this
  try {
    const { count, error } = await admin
      .from("generation_logs")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("source", sources)
      .gte("created_at", new Date(Date.now() - windowMs).toISOString());
    if (error) {
      console.error("could not count recent generations:", error.message);
      return null;
    }
    return count ?? 0;
  } catch (err) {
    console.error("could not count recent generations:", err);
    return null;
  }
}
