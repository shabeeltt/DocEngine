// shown while the console loads. the sidebar uses the same css width as the real one
export default function ConsoleSkeleton() {
  return (
    <div className="min-h-dvh flex bg-page">
      <aside className="app-sidebar hidden md:block shrink-0 h-dvh border-r border-theme bg-surface">
        <div className="h-12 border-b border-theme" />
        <div className="p-2 space-y-1.5 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-8 rounded-md bg-surface-subtle" />
          ))}
        </div>
      </aside>
      <div className="flex-1 min-w-0">
        <header className="h-12 border-b border-theme bg-surface" />
        <main className="px-4 sm:px-6 py-4 animate-pulse space-y-4">
          <div className="h-20 border border-theme bg-surface rounded-lg" />
          <div className="h-64 border border-theme bg-surface rounded-lg" />
        </main>
      </div>
    </div>
  );
}
