"use client";

import { useEffect, useState } from "react";
import { Keyboard } from "lucide-react";
import { isTyping } from "../utils/keyboard";

interface ShortcutHelpProps {
  shortcuts: { keys: string; action: string }[];
}

// small keyboard button that lists the page's shortcuts. "?" opens it, escape closes it.
export default function ShortcutHelp({ shortcuts }: ShortcutHelpProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
      if (e.key === "?" && !isTyping(e)) setIsOpen((open) => !open);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="h-8 w-8 inline-flex items-center justify-center rounded-md text-muted hover:text-primary hover:bg-surface-subtle cursor-pointer"
        title="Keyboard shortcuts (?)"
        aria-label="Keyboard shortcuts"
      >
        <Keyboard className="w-4 h-4" />
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => setIsOpen(false)}>
          <div
            className="w-full max-w-sm border border-theme bg-surface rounded-lg p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-primary">Keyboard shortcuts</h3>
            <ul className="mt-3 divide-y divide-theme text-xs">
              {shortcuts.map((s) => (
                <li key={s.keys} className="flex items-center justify-between py-2">
                  <span className="text-muted">{s.action}</span>
                  <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded border border-theme bg-surface-subtle text-primary">
                    {s.keys}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
