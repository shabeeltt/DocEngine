import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "../../utils/supabase/server";
import TemplateEditorStudio from "./TemplateEditorStudio";
import { TemplateModel } from "../../utils/templateTypes";

interface EditorContentProps {
  paramsPromise: Promise<{ id: string }>;
}

export default async function EditorContent({ paramsPromise }: EditorContentProps) {
  await connection();
  const { id } = await paramsPromise;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/signin?redirectedFrom=/editor/${id}`);
  }

  // fetch template from supabase
  const { data: templateRecord, error } = await supabase
    .from("templates")
    .select("*")
    .eq("id", id)
    .single();

  if (error || !templateRecord) {
    notFound();
  }

  const templateModel: TemplateModel & { id: string } = {
    id: templateRecord.id,
    name: templateRecord.name,
    description: templateRecord.description || "",
    pageSize: templateRecord.page_size || "A4",
    orientation: templateRecord.orientation || "portrait",
    fontFamily: templateRecord.schema_json?.fontFamily || "sans",
    primaryColor: templateRecord.schema_json?.primaryColor || "#2A3B5F",
    accentColor: templateRecord.schema_json?.accentColor || "#D98F56",
    sections: templateRecord.schema_json?.sections || [],
    sampleData: templateRecord.sample_data || {},
  };

  return <TemplateEditorStudio initialTemplate={templateModel} userId={user.id} />;
}
