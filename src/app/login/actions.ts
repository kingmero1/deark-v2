"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { emailLinkClient } from "@/lib/supabase/email-links";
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
  const origin = process.env.APP_URL || (await headers()).get("origin") || "";
  const { data, error } = await emailLinkClient().auth.signUp({
    email: String(form.get("email")), password: String(form.get("password")),
    options: { emailRedirectTo: `${origin}/auth/finish?next=/onboarding`, data: { full_name: String(form.get("name") ?? ""), terms_accepted_at: new Date().toISOString(), terms_version: LEGAL.updated } },
  });
  if (error) return { error: error.message };
  if (data.session) {
    await (await supabaseServer()).auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    redirect("/onboarding");
  }
  return { message: "Check your email to confirm your account, then come back to sign in." };
}

export async function signOut() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  // With the split setup, signing out returns to the public website.
  redirect(process.env.MARKETING_HOST ? `https://${process.env.MARKETING_HOST}` : "/");
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const origin = process.env.APP_URL || (await headers()).get("origin") || "";
  const email = String(form.get("email") ?? "").trim();
  await emailLinkClient().auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/finish?next=/reset-password` });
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

/**
 * Delete the signed-in person's account (app stores require this in-app). Workspaces they own are
 * deleted with all their documents and files, and any paid plan is cancelled first; workspaces they
 * were only invited to are left alone. Payment records are kept for tax law (unlinked from the workspace).
 */
export async function deleteAccount(form: FormData) {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  if (String(form.get("confirm") ?? "").trim().toUpperCase() !== "DELETE") redirect("/settings?error=confirm-delete#delete-account");
  const { supabaseAdmin } = await import("@/lib/supabase/admin");
  const { cancelPlan } = await import("@/lib/billing");
  const admin = supabaseAdmin();
  const { data: owned } = await admin.from("members").select("workspace_id").eq("user_id", data.user.id).eq("role", "owner");
  for (const { workspace_id } of owned ?? []) {
    await cancelPlan(admin, workspace_id).catch((e) => console.error("[delete account] cancel", e));
    const folder = async (prefix: string): Promise<string[]> => {
      const { data: items } = await admin.storage.from("files").list(prefix, { limit: 1000 });
      const out: string[] = [];
      for (const it of items ?? []) out.push(...(it.id ? [`${prefix}/${it.name}`] : await folder(`${prefix}/${it.name}`)));
      return out;
    };
    const paths = await folder(workspace_id).catch(() => []);
    for (let i = 0; i < paths.length; i += 100) await admin.storage.from("files").remove(paths.slice(i, i + 100));
    await admin.from("workspaces").delete().eq("id", workspace_id);
  }
  await supabase.auth.signOut();
  const { error } = await admin.auth.admin.deleteUser(data.user.id);
  if (error) console.error("[delete account]", error.message);
  redirect(process.env.MARKETING_HOST ? `https://${process.env.MARKETING_HOST}/?deleted=1` : "/login?deleted=1");
}
