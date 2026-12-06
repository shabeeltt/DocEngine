import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "../../utils/supabase/server";
import TemplateEditorStudio from "./TemplateEditorStudio";
import CanvasEditorStudio from "./canvas/CanvasEditorStudio";
import { templateRecordToModel } from "../../utils/templateRecord";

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

  const templateModel = templateRecordToModel(templateRecord);

  // free designs open in the canvas editor, everything else in the block editor
  if (templateModel.layout === "canvas") {
    return <CanvasEditorStudio initialTemplate={templateModel} />;
  }

  return <TemplateEditorStudio initialTemplate={templateModel} />;
}
