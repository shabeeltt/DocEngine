import { Suspense } from "react";
import BatchGeneratorContent from "./BatchGeneratorContent";
import BatchGeneratorSkeleton from "./BatchGeneratorSkeleton";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function BatchGeneratorPage({ params }: PageProps) {
  return (
    <Suspense fallback={<BatchGeneratorSkeleton />}>
      <BatchGeneratorContent paramsPromise={params} />
    </Suspense>
  );
}
