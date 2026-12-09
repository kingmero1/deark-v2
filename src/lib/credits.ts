import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { effectivePlan } from "./plans";

export const currentMonth = () => new Date().toISOString().slice(0, 8) + "01";

/** Credits used against the workspace's allowance: this month, or ever for one-time (Free) allowances. */
export async function creditStatus(db: SupabaseClient, ws: { id: string; plan: string; monthly_ai_credits: number; trial_ends_at?: string | null }) {
  const plan = effectivePlan(ws.plan, ws.monthly_ai_credits);
  let used = 0;
  if (plan.creditsPeriod === "once") {
    // After a trial, the one-time Free allowance counts only what's used after the trial month.
    let q = db.from("usage").select("ai_credits_used").eq("workspace_id", ws.id);
    if (ws.trial_ends_at) q = q.gt("month", ws.trial_ends_at.slice(0, 8) + "01");
    const { data } = await q;
    used = (data ?? []).reduce((t, r) => t + (r.ai_credits_used ?? 0), 0);
  } else {
    const { data } = await db.from("usage").select("ai_credits_used").eq("workspace_id", ws.id).eq("month", currentMonth()).maybeSingle();
    used = data?.ai_credits_used ?? 0;
  }
  return { plan, used, total: plan.credits, left: Math.max(0, plan.credits - used) };
}
