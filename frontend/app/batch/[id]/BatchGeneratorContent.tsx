import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "../../utils/supabase/server";
import BatchGeneratorStudio from "./BatchGeneratorStudio";
import { templateRecordToModel } from "../../utils/templateRecord";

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

  const templateModel = templateRecordToModel(templateRecord);

  return <BatchGeneratorStudio template={templateModel} userId={user.id} />;
}
