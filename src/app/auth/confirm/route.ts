import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Email links (sign-up confirmation, password reset, email change, magic link) land here with a token hash.
 * Unlike the code flow, this works in any browser or email app, not just the one that asked for the email.
 * Supabase → Authentication → Email Templates must link to:
 *   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=<type>&next=<path>
 */
const TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const base = process.env.APP_URL || url.origin;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const nextParam = url.searchParams.get("next") ?? "";
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : type === "recovery" ? "/reset-password" : type === "signup" ? "/onboarding" : "/dashboard";
  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, base));
    console.error("[auth/confirm]", type, error.message);
  }
  return NextResponse.redirect(new URL(type === "recovery" ? "/login/forgot?expired=1" : "/login?expired=1", base));
}
