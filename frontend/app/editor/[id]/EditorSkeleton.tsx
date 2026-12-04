// placeholder with the same layout as the editor while it loads
export default function EditorSkeleton() {
  return (
    <div className="h-screen max-h-screen overflow-hidden bg-page flex flex-col select-none">
      <header className="h-12 border-b border-theme bg-surface px-4 flex items-center justify-between">
        <div className="h-4 w-48 bg-surface-subtle animate-pulse rounded" />
        <div className="h-8 w-32 bg-surface-subtle animate-pulse rounded-md" />
      </header>
      <div className="flex-1 flex overflow-hidden">
        <aside className="hidden lg:block w-60 border-r border-theme bg-surface shrink-0 p-2 space-y-1">
          <div className="h-8 bg-surface-subtle animate-pulse rounded-md" />
          <div className="h-8 bg-surface-subtle animate-pulse rounded-md" />
          <div className="h-8 bg-surface-subtle animate-pulse rounded-md" />
        </aside>
        <main className="flex-1 p-4 sm:p-6 lg:p-10 flex justify-center bg-page">
          <div className="w-full max-w-[720px] bg-white rounded-md border border-[#DCDCDA] min-h-[800px]" />
        </main>
        <aside className="hidden lg:block w-80 border-l border-theme bg-surface shrink-0 p-4 space-y-3">
          <div className="h-4 w-24 bg-surface-subtle animate-pulse rounded" />
          <div className="h-8 bg-surface-subtle animate-pulse rounded-md" />
          <div className="h-8 bg-surface-subtle animate-pulse rounded-md" />
        </aside>
      </div>
    </div>
  );
}
