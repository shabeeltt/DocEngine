import { NextResponse } from "next/server";
import { createClient } from "../../utils/supabase/server";

// sign out endpoint terminating session and redirecting to sign in
export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const url = new URL(request.url);
  return NextResponse.redirect(`${url.origin}/signin`, { status: 302 });
}
