import { NextResponse } from "next/server";
import { createClient } from "../../utils/supabase/server";

// handles email verification and oauth exchange with open-redirect protection
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next");

  // validate redirect destination: must be relative path starting with single /
  const next = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/console";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  // return to signin on error
  return NextResponse.redirect(`${origin}/signin?error=auth_failed`);
}
