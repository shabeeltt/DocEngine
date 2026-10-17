import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// creates a supabase client for use in server components and server actions
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // the setall method was called from a server component
            // this can be ignored if you have middleware refreshing user sessions
          }
        },
      },
    }
  );
}
