"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { createClient } from "../utils/supabase/client";
import type { User } from "@supabase/supabase-js";

// top navigation bar component with reactive auth state
export default function Navbar() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return (
    <header className="h-16 border-b border-theme bg-surface px-6 lg:px-12 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-8">
        <Link href="/" className="flex items-center gap-2.5 text-primary">
          <Logo size={28} />
          <span className="font-bold text-base tracking-tight">DocEngine</span>
        </Link>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-muted">
          <Link href="/#features" className="hover:text-primary transition-colors">
            Features
          </Link>
          <Link href="/#templates" className="hover:text-primary transition-colors">
            Templates
          </Link>
          <Link href="/docs" className="hover:text-primary transition-colors">
            Documentation
          </Link>
          {user && (
            <Link href="/console" className="hover:text-primary transition-colors font-semibold text-terracotta">
              Console
            </Link>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-3 text-xs font-medium">
        <ThemeToggle />
        {user ? (
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-muted hidden sm:inline max-w-[140px] truncate">
              {user.email}
            </span>
            <Link
              href="/console"
              className="px-4 py-2 bg-nav-btn font-semibold rounded-lg transition-colors shadow-sm"
            >
              Open Console
            </Link>
          </div>
        ) : (
          <>
            <Link
              href="/signin"
              className="text-muted hover:text-primary transition-colors px-3 py-1.5"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="px-4 py-2 bg-nav-btn font-semibold rounded-lg transition-colors shadow-sm"
            >
              Sign up
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
