import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  text?: React.ReactNode;
  // optional button, primary for "create" actions
  action?: { label: string; onClick: () => void; primary?: boolean };
}

// centered message for empty lists, fills the rest of the screen so the page never looks unfinished
export default function EmptyState({ icon: Icon, title, text, action }: EmptyStateProps) {
  return (
    <div className="min-h-[calc(100dvh-11rem)] px-6 flex flex-col items-center justify-center text-center">
      <div className="w-12 h-12 rounded-xl border border-theme bg-surface flex items-center justify-center">
        <Icon className="w-5 h-5 text-muted" strokeWidth={1.75} />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-primary">{title}</h3>
      {text && <p className="mt-1 text-xs text-muted max-w-xs break-words">{text}</p>}
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className={`mt-5 h-8 px-3 text-xs font-medium rounded-md cursor-pointer transition-colors ${
            action.primary ? "bg-nav-btn" : "border border-theme bg-surface hover:bg-surface-subtle text-primary"
          }`}
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
