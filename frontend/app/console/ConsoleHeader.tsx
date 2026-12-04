"use client";

import { useState } from "react";
import Link from "next/link";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import ConfirmationDialog from "../components/ConfirmationDialog";

interface ConsoleHeaderProps {
  userName?: string;
  userEmail: string;
}

export default function ConsoleHeader({ userName, userEmail }: ConsoleHeaderProps) {
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = () => {
    setIsSigningOut(true);
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/auth/signout";
    document.body.appendChild(form);
    form.submit();
  };

  return (
    <>
      <header className="h-12 border-b border-theme bg-surface px-6 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 text-primary">
            <Logo size={24} />
            <span className="font-bold text-sm tracking-tight">DocEngine</span>
            <span className="text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded bg-surface-subtle border border-theme text-muted">
              Console
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <Link
            href="/docs"
            className="text-muted hover:text-primary transition-colors px-2 py-1"
          >
            API Docs
          </Link>

          <ThemeToggle />

          <div className="h-4 w-[1px] bg-theme" />

          <div className="flex items-center gap-2">
            <span
              className="text-muted font-medium text-[11px] max-w-[160px] truncate"
              title={userEmail}
            >
              {userName || userEmail}
            </span>
            <button
              type="button"
              onClick={() => setShowConfirm(true)}
              className="px-2.5 py-1 text-[11px] font-medium text-muted hover:text-red-500 hover:bg-surface-subtle rounded transition-colors cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* reusable sign out confirmation dialog */}
      <ConfirmationDialog
        isOpen={showConfirm}
        title="Sign out of DocEngine"
        description="Are you sure you want to end your session? You will need to sign in again to access your templates."
        confirmLabel="Confirm Sign Out"
        cancelLabel="Cancel"
        variant="danger"
        isLoading={isSigningOut}
        onConfirm={handleSignOut}
        onClose={() => setShowConfirm(false)}
      />
    </>
  );
}
