import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { priceCents, type Interval, type PaidPlan } from "./paystack";

/** Who can see the payment report: emails listed in ADMIN_EMAILS (comma-separated). */
export const isAdmin = (email: string | null | undefined) =>
  !!email && (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean).includes(email.toLowerCase());

export type ReportPayment = { reference: string; workspace_name: string | null; kind: string; plan: string | null; interval: string | null; amount_cents: number; currency: string; status: string; paid_at: string; note: string | null };

const DAY = 86_400_000;

/** Payment and subscription figures for the team. Amounts in cents. */
export async function billingReport(db: SupabaseClient, now = Date.now()) {
  const since = new Date(now - 180 * DAY).toISOString();
  const [{ data: subs }, { data: pays }, { data: ws }] = await Promise.all([
    db.from("subscriptions").select("plan, interval, status, cancel_at_period_end, current_period_end"),
    db.from("payments").select("reference, workspace_name, kind, plan, interval, amount_cents, currency, status, paid_at, note").gte("paid_at", since).neq("status", "pending").order("paid_at", { ascending: false }),
    db.from("workspaces").select("plan, plan_source, trial_ends_at"),
  ]);
  const s = (subs ?? []) as { plan: PaidPlan; interval: Interval; status: string; cancel_at_period_end: boolean; current_period_end: string | null }[];
  const p = (pays ?? []) as ReportPayment[];
  const w = (ws ?? []) as { plan: string; plan_source: string; trial_ends_at: string | null }[];

  const paying = s.filter((x) => x.status === "active" || x.status === "past_due");
  const monthly = (x: { plan: PaidPlan; interval: Interval }) => x.interval === "annually" ? priceCents(x.plan, x.interval) / 12 : priceCents(x.plan, x.interval);
  const mrr = Math.round(paying.filter((x) => !x.cancel_at_period_end).reduce((t, x) => t + monthly(x), 0));
  const byPlan = (["plus", "pro", "enterprise"] as const).map((plan) => ({
    plan,
    monthly: paying.filter((x) => x.plan === plan && x.interval === "monthly").length,
    annually: paying.filter((x) => x.plan === plan && x.interval === "annually").length,
  }));

  const activeTrial = w.filter((x) => x.plan_source === "trial" && x.trial_ends_at && Date.parse(x.trial_ends_at) > now);
  const cardTrials = s.filter((x) => x.status === "trialing" && !x.cancel_at_period_end).length;
  const money = p.filter((x) => x.kind !== "card_check");
  const inWindow = (days: number) => money.filter((x) => Date.parse(x.paid_at) > now - days * DAY);
  const gross = (list: ReportPayment[]) => list.filter((x) => x.status === "success").reduce((t, x) => t + x.amount_cents, 0);
  const refunds = (list: ReportPayment[]) => -list.filter((x) => x.kind === "refund").reduce((t, x) => t + x.amount_cents, 0);

  const months: { month: string; gross: number; refunds: number; net: number; payments: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i);
    const key = d.toISOString().slice(0, 7);
    const list = money.filter((x) => x.paid_at.startsWith(key));
    const g = gross(list), r = refunds(list);
    months.push({ month: key, gross: g, refunds: r, net: g - r, payments: list.filter((x) => x.status === "success" && x.kind === "subscription").length });
  }

  return {
    mrr, arr: mrr * 12, byPlan,
    paying: paying.length,
    pastDue: s.filter((x) => x.status === "past_due").length,
    cancelling: paying.filter((x) => x.cancel_at_period_end).length,
    trials: { total: activeTrial.length, withCard: cardTrials, noCard: Math.max(0, activeTrial.length - cardTrials) },
    last30: { gross: gross(inWindow(30)), refunds: refunds(inWindow(30)), failed: inWindow(30).filter((x) => x.status === "failed").length },
    months,
    payments: p.slice(0, 200),
  };
}

export function paymentsCsv(rows: ReportPayment[]) {
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Date", "Workspace", "Type", "Plan", "Billing", "Amount (USD)", "Status", "Reference", "Note"];
  return [head.map(q).join(","), ...rows.map((r) => [r.paid_at, r.workspace_name, r.kind, r.plan, r.interval, (r.amount_cents / 100).toFixed(2), r.status, r.reference, r.note].map(q).join(","))].join("\n");
}
