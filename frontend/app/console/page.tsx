import { Suspense } from "react";
import ConsoleContent from "./ConsoleContent";
import ConsoleSkeleton from "./ConsoleSkeleton";

// root console page with suspense streaming for dynamic auth and database query
export default function ConsolePage() {
  return (
    <Suspense fallback={<ConsoleSkeleton />}>
      <ConsoleContent />
    </Suspense>
  );
}
