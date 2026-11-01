import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "../../utils/supabase/server";
import BatchGeneratorStudio from "./BatchGeneratorStudio";
import { TemplateModel } from "../../utils/templateTypes";

interface BatchGeneratorContentProps {
  paramsPromise: Promise<{ id: string }>;
}

export default async function BatchGeneratorContent({
  paramsPromise,
}: BatchGeneratorContentProps) {
  await connection();
  const { id } = await paramsPromise;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/signin?redirectedFrom=/batch/${id}`);
  }

  // fetch template record from supabase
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

  return <BatchGeneratorStudio template={templateModel} userId={user.id} />;
}
