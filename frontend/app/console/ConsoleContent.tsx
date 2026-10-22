import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "../utils/supabase/server";
import ConsoleHeader from "./ConsoleHeader";
import ConsoleClient from "./ConsoleClient";
import { TemplateRow } from "./TemplateList";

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
    .select("id, name, description, page_size, orientation, schema_json, created_at, updated_at")
    .order("created_at", { ascending: false });

  // fetch api keys for current user
  const { data: apiKeys } = await supabase
    .from("api_keys")
    .select("id, user_id, name, key_prefix, created_at, last_used_at")
    .order("created_at", { ascending: false });

  return (
    <div className="min-h-screen bg-page flex flex-col font-sans">
      <ConsoleHeader
        userName={user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0]}
        userEmail={user.email || "User"}
      />
      <main className="flex-1 w-full px-6 lg:px-10 py-6">
        <ConsoleClient
          initialTemplates={(templates as TemplateRow[]) || []}
          initialApiKeys={(apiKeys as any[]) || []}
          userId={user.id}
        />
      </main>
    </div>
  );
}
