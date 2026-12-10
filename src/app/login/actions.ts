"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { LEGAL } from "@/lib/legal";

export type AuthState = { error?: string; message?: string };

const safeNext = (n: FormDataEntryValue | null) => {
  const s = String(n ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/dashboard";
};

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword({ email: String(form.get("email")), password: String(form.get("password")) });
  if (error) return { error: error.message };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  if (form.get("accept") !== "on") return { error: "Please agree to the Terms of service and Privacy policy to continue." };
  const supabase = await supabaseServer();
  const origin = process.env.APP_URL || (await headers()).get("origin") || "";
  const { data, error } = await supabase.auth.signUp({
    email: String(form.get("email")), password: String(form.get("password")),
    options: { emailRedirectTo: `${origin}/auth/callback?next=/onboarding`, data: { full_name: String(form.get("name") ?? ""), terms_accepted_at: new Date().toISOString(), terms_version: LEGAL.updated } },
  });
  if (error) return { error: error.message };
  if (data.session) redirect("/onboarding");
  return { message: "Check your email to confirm your account, then come back to sign in." };
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  // With the split setup, signing out returns to the public website.
  redirect(process.env.MARKETING_HOST ? `https://${process.env.MARKETING_HOST}` : "/");
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await supabaseServer();
  const origin = process.env.APP_URL || (await headers()).get("origin") || "";
  const email = String(form.get("email") ?? "").trim();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/callback?next=/reset-password` });
  // Same answer whether or not the address exists, so accounts can't be discovered this way.
  return { message: "If that email has an account, a reset link is on its way. Check your inbox." };
}

export async function setNewPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const supabase = await supabaseServer();
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== String(form.get("confirm") ?? "")) return { error: "The two passwords don't match." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect("/dashboard");
}
