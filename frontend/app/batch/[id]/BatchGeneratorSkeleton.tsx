export default function BatchGeneratorSkeleton() {
  return (
    <div className="min-h-screen bg-canvas text-primary flex flex-col">
      <header className="h-14 border-b border-theme bg-surface px-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="h-4 w-20 bg-surface-subtle animate-pulse rounded" />
          <div className="h-5 w-40 bg-surface-subtle animate-pulse rounded" />
        </div>
        <div className="h-8 w-28 bg-surface-subtle animate-pulse rounded-lg" />
      </header>

      <main className="flex-1 p-6 max-w-6xl w-full mx-auto space-y-6">
        <div className="h-32 bg-surface border border-theme rounded-xl animate-pulse" />
        <div className="h-64 bg-surface border border-theme rounded-xl animate-pulse" />
      </main>
    </div>
  );
}
