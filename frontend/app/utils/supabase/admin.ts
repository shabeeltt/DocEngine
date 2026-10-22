import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createServerCookieClient } from "./server";

// server-only supabase admin client using service-role key or security-definer rpc
export function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured.");
  }

  if (serviceRoleKey) {
    return createSupabaseClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  return null;
}

// verifies an api key hash from server endpoints without requiring a browser session cookie
export async function validateApiKeyRecord(
  keyHash: string
): Promise<{ id: string; user_id: string } | null> {
  const adminClient = getAdminClient();

  // 1. if service role key is present, execute direct privileged lookup
  if (adminClient) {
    const { data: keyRecord, error } = await adminClient
      .from("api_keys")
      .select("id, user_id")
      .eq("key_hash", keyHash)
      .single();

    if (error || !keyRecord) {
      return null;
    }

    // update last used timestamp asynchronously
    adminClient
      .from("api_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", keyRecord.id)
      .then(() => {});

    return keyRecord;
  }

  // 2. fallback to postgres security definer function validate_api_key
  const cookieClient = await createServerCookieClient();
  const { data: rpcData, error: rpcError } = await cookieClient.rpc("validate_api_key", {
    p_key_hash: keyHash,
  });

  if (!rpcError && rpcData && Array.isArray(rpcData) && rpcData.length > 0) {
    return { id: rpcData[0].id, user_id: rpcData[0].user_id };
  }

  if (!rpcError && rpcData && !Array.isArray(rpcData) && rpcData.id) {
    return { id: rpcData.id, user_id: rpcData.user_id };
  }

  return null;
}

// fetches a template verifying user ownership, works with session cookies, admin client, or security-definer rpc
export async function getTemplateForUser(
  templateId: string,
  userId: string
): Promise<{ data: any; error: any }> {
  const adminClient = getAdminClient();

  if (adminClient) {
    return await adminClient
      .from("templates")
      .select("*")
      .eq("id", templateId)
      .eq("user_id", userId)
      .single();
  }

  const cookieClient = await createServerCookieClient();

  // fallback for server-to-server calls without session cookies or service-role key
  const { data: rpcData, error: rpcError } = await cookieClient.rpc(
    "get_template_for_api_user",
    {
      p_template_id: templateId,
      p_user_id: userId,
    }
  );

  if (!rpcError && rpcData && Array.isArray(rpcData) && rpcData.length > 0) {
    return { data: rpcData[0], error: null };
  }

  // fallback to standard cookie client (for browser sessions)
  return await cookieClient
    .from("templates")
    .select("*")
    .eq("id", templateId)
    .single();
}

// asynchronously records a generation log entry for audit and usage tracking
export async function recordGenerationLog(params: {
  userId: string;
  templateId?: string | null;
  source: "api" | "excel_batch" | "preview";
  status: "success" | "failed";
  durationMs: number;
}) {
  try {
    const adminClient = getAdminClient();
    if (adminClient) {
      await adminClient.from("generation_logs").insert({
        user_id: params.userId,
        template_id: params.templateId || null,
        source: params.source,
        status: params.status,
        duration_ms: params.durationMs,
      });
      return;
    }

    const cookieClient = await createServerCookieClient();
    await cookieClient.from("generation_logs").insert({
      user_id: params.userId,
      template_id: params.templateId || null,
      source: params.source,
      status: params.status,
      duration_ms: params.durationMs,
    });
  } catch (err) {
    console.error("failed to record generation log:", err);
  }
}

