"use client";

import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";

// small messages in the bottom corner, like "Saved". call showToast() from anywhere.

interface Toast {
  id: number;
  message: string;
  tone: "default" | "error";
  action?: { label: string; onClick: () => void };
}

let toasts: Toast[] = [];
const listeners = new Set<() => void>();
const NO_TOASTS: Toast[] = [];
let nextId = 1;

function emit() {
  listeners.forEach((listener) => listener());
}

function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function showToast(
  message: string,
  options: { tone?: "default" | "error"; action?: Toast["action"] } = {}
) {
  const id = nextId++;
  // keep at most three on screen
  toasts = [...toasts, { id, message, tone: options.tone || "default", action: options.action }].slice(-3);
  emit();
  // toasts with a button stay a little longer so there is time to click it
  setTimeout(() => dismissToast(id), options.action ? 5000 : 2500);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export default function Toaster() {
  const list = useSyncExternalStore(subscribe, () => toasts, () => NO_TOASTS);

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col items-end gap-2 pointer-events-none">
      <AnimatePresence initial={false}>
        {list.map((toast) => (
          <motion.div
            key={toast.id}
            layout="position"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.16 }}
            role="status"
            className="pointer-events-auto flex items-center gap-3 pl-3 pr-2 h-9 rounded-md border border-theme bg-surface shadow-lg text-xs"
          >
            <span className={toast.tone === "error" ? "text-red-600" : "text-primary"}>{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.onClick();
                  dismissToast(toast.id);
                }}
                className="h-6 px-2 rounded text-primary font-medium hover:bg-surface-subtle cursor-pointer"
              >
                {toast.action.label}
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
