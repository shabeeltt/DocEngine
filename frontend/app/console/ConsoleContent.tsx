import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "../utils/supabase/server";
import ConsoleHeader from "./ConsoleHeader";
import ConsoleClient from "./ConsoleClient";
import { TemplateRow } from "./TemplateList";
import { GenerationLogRow } from "./GenerationLogList";
import { ApiKeyRow } from "../utils/apiKeyHelpers";

// how many recent logs the console loads
const LOG_LIMIT = 500;

export default async function ConsoleContent() {
  await connection();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/signin");
  }

  // fetch templates for current user
  const { data: templates } = await supabase
    .from("templates")
    .select("id, name, description, page_size, orientation, schema_json, sample_data, created_at, updated_at")
    .order("created_at", { ascending: false });

  // fetch api keys for current user
  const { data: apiKeys } = await supabase
    .from("api_keys")
    .select("id, user_id, name, key_prefix, created_at, last_used_at")
    .order("created_at", { ascending: false });

  // latest logs in one request, plus the true total. "*" so it works with or without
  // the optional error_message column. paging and filters then run in the
  // browser, so switching pages never hits the database again.
  const { data: logsData, count: totalLogCount } = await supabase
    .from("generation_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(LOG_LIMIT);

  // map template names for quick lookup
  const templateMap = new Map<string, string>();
  ((templates as TemplateRow[]) || []).forEach((t) => {
    templateMap.set(t.id, t.name);
  });

  const formattedLogs: GenerationLogRow[] = ((logsData as GenerationLogRow[]) || []).map((l) => ({
    ...l,
    template_name: l.template_id ? templateMap.get(l.template_id) || null : null,
  }));

  return (
    <div className="min-h-screen bg-page flex flex-col font-sans">
      <ConsoleHeader
        userName={user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0]}
        userEmail={user.email || "User"}
      />
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-10 py-4">
        <ConsoleClient
          initialTemplates={(templates as TemplateRow[]) || []}
          initialApiKeys={(apiKeys as ApiKeyRow[]) || []}
          initialLogs={formattedLogs}
          totalLogCount={totalLogCount ?? formattedLogs.length}
          userId={user.id}
        />
      </main>
    </div>
  );
}
