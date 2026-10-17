import { Suspense } from "react";
import EditorContent from "./EditorContent";
import EditorSkeleton from "./EditorSkeleton";

interface PageProps {
  params: Promise<{ id: string }>;
}

// root editor page wrapped in suspense for next.js 16 partial prerendering
export default function EditorPage({ params }: PageProps) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <EditorContent paramsPromise={params} />
    </Suspense>
  );
}
