"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "../utils/supabase/client";
import type { User } from "@supabase/supabase-js";

// hero call-to-action buttons that react to login status
export default function HeroCallToAction() {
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
    <div className="mt-8 flex flex-wrap items-center gap-3">
      <Link
        href={user ? "/console" : "/signup"}
        className="px-5 py-2.5 bg-terracotta text-white text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity shadow-sm"
      >
        {user ? "Open Console" : "Start Building Free"}
      </Link>
      <a
        href="#features"
        className="px-5 py-2.5 border border-theme bg-surface-subtle text-primary text-xs font-medium rounded-lg hover:border-terracotta transition-colors"
      >
        How It Works
      </a>
    </div>
  );
}
