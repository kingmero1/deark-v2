import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";

export type Workspace = {
  id: string; name: string; currency: string; vat_rate: number; tax_label: string; brand_color: string;
  logo_path: string | null; letterhead_path: string | null; letterhead_footer_path: string | null; plan: string; monthly_ai_credits: number; country: string;
  address: string | null; phone: string | null; email: string | null; website: string | null;
  trial_ends_at: string | null; plan_source: "trial" | "paid" | "manual"; created_at: string;
};

/** Days left in a running trial, or null when there's no trial running. */
export function trialDaysLeft(ws: Pick<Workspace, "plan_source" | "trial_ends_at">, now = Date.now()) {
  if (ws.plan_source !== "trial" || !ws.trial_ends_at) return null;
  const ms = Date.parse(ws.trial_ends_at) - now;
  return ms > 0 ? Math.ceil(ms / 86_400_000) : null;
}

/** Signed-in user + their current workspace. Redirects when either is missing. */
export async function requireWorkspace() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: rows } = await supabase
    .from("members")
    .select("role, workspaces(id, name, currency, vat_rate, tax_label, brand_color, logo_path, letterhead_path, letterhead_footer_path, plan, monthly_ai_credits, country, address, phone, email, website, trial_ends_at, plan_source, created_at)")
    .eq("user_id", auth.user.id);
  const list = (rows ?? []).flatMap((r) =>
    r.workspaces ? [{ role: r.role as string, ws: r.workspaces as unknown as Workspace }] : [],
  );
  if (list.length === 0) redirect("/onboarding");

  const wanted = (await cookies()).get("ws")?.value;
  const current = list.find((m) => m.ws.id === wanted) ?? list[0];
  await settle(current.ws);
  return { supabase, user: auth.user, ws: current.ws, role: current.role, workspaces: list.map((m) => m.ws) };
}

export const canEdit = (role: string) => role === "owner" || role === "editor";

/** Move the workspace to Free once its trial, a cancelled plan or an unpaid plan has run out (server-side only). */
async function settle(ws: Workspace) {
  if (ws.plan === "free" || ws.plan_source === "manual") return;
  if (ws.plan_source === "trial" && ws.trial_ends_at && Date.parse(ws.trial_ends_at) > Date.now()) return;
  try {
    const [{ supabaseAdmin }, { settlePlan }] = await Promise.all([import("./supabase/admin"), import("./billing")]);
    const changed = await settlePlan(supabaseAdmin(), ws);
    if (changed) Object.assign(ws, changed);
  } catch (e) {
    console.error("[billing] settle", e);
  }
}
