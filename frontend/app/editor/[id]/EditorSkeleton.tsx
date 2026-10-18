export default function EditorSkeleton() {
  return (
    <div className="h-screen max-h-screen overflow-hidden bg-page flex flex-col font-sans select-none animate-pulse">
      <header className="h-14 border-b border-theme bg-surface px-5 flex items-center justify-between" />
      <div className="flex-1 flex overflow-hidden">
        <aside className="w-64 border-r border-theme bg-surface shrink-0 p-4 space-y-3">
          <div className="h-4 w-28 bg-surface-subtle rounded" />
          <div className="h-10 bg-surface-subtle rounded-md" />
          <div className="h-10 bg-surface-subtle rounded-md" />
        </aside>
        <main className="flex-1 p-8 flex justify-center bg-page">
          <div className="w-full max-w-[720px] bg-white rounded-lg border border-[#DCDCDA] p-8 min-h-[800px]" />
        </main>
        <aside className="w-80 border-l border-theme bg-surface shrink-0 p-4 space-y-3">
          <div className="h-4 w-32 bg-surface-subtle rounded" />
          <div className="h-20 bg-surface-subtle rounded-md" />
        </aside>
      </div>
    </div>
  );
}
