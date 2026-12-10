import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") ?? "/dashboard";
  const base = process.env.APP_URL || url.origin;
  // Supabase sends errors back on the link (e.g. an expired or already-used link).
  if (url.searchParams.get("error") || url.searchParams.get("error_code")) {
    return NextResponse.redirect(new URL(next.startsWith("/reset-password") ? "/login/forgot?expired=1" : "/login?expired=1", base));
  }
  if (code) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    // The code only works in the browser that asked for the email; say so instead of a silent bounce to sign-in.
    if (error) {
      console.error("[auth/callback]", error.message);
      return NextResponse.redirect(new URL(next.startsWith("/reset-password") ? "/login/forgot?expired=1" : "/login?expired=1", base));
    }
  }
  return NextResponse.redirect(new URL(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard", base));
}
