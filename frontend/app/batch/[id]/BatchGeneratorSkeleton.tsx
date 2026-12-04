// placeholder with the same layout as the batch page while it loads
export default function BatchGeneratorSkeleton() {
  return (
    <div className="min-h-screen bg-page flex flex-col">
      <header className="h-12 border-b border-theme bg-surface px-4 sm:px-6 flex items-center justify-between">
        <div className="h-4 w-48 bg-surface-subtle animate-pulse rounded" />
        <div className="h-8 w-24 bg-surface-subtle animate-pulse rounded-md" />
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-4">
        <div className="h-24 bg-surface border border-theme rounded-lg animate-pulse" />
        <div className="h-72 bg-surface border border-theme rounded-lg animate-pulse" />
      </main>
    </div>
  );
}
