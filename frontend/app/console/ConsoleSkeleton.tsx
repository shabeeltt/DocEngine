export default function ConsoleSkeleton() {
  return (
    <div className="min-h-screen bg-page flex flex-col font-sans">
      <header className="h-14 border-b border-theme bg-surface px-6 flex items-center justify-between" />
      <main className="flex-1 w-full px-6 lg:px-10 py-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 w-48 bg-surface-subtle rounded-md" />
          <div className="h-4 w-72 bg-surface-subtle rounded-md" />
          <div className="h-48 border border-theme bg-surface rounded-xl mt-6" />
        </div>
      </main>
    </div>
  );
}
