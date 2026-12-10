import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PLANS } from "@/lib/plans";
import * as ps from "./paystack";
import type { Interval, PaidPlan, Transaction } from "./paystack";

/**
 * Billing rules, all server-side.
 *
 *   Trial without card: 7 days of Enterprise, 25 credits (set by the database on sign-up).
 *   Add a card during the trial: a small check charge (refunded at once) saves the card, the trial
 *   becomes 30 days from sign-up with 150 credits, and the chosen plan is scheduled on Paystack to
 *   start when the trial ends. We email a reminder 3 days before that first charge.
 *   Choose a plan outside a no-card trial: pay now; the plan starts at once. Switching plans refunds
 *   the unused part of the old plan.
 *   Cancel: stops renewal; the plan runs to the end of the paid period (or trial), then Free.
 *
 * Every Paystack result is applied by `applyCharge` and the event handlers below, which are safe to
 * run more than once for the same payment (webhook retries and the return page both call them).
 */

export const TRIAL = { noCardDays: 7, noCardCredits: 25, cardDays: 30 } as const;
const DAY = 86_400_000;
/** The small card check during a trial, in the charge currency's smallest unit ($1, or ₦100 when charging in naira). */
const CARD_CHECK_MINOR = () => Number(process.env.PAYSTACK_CARD_CHECK_CENTS || (ps.CURRENCY() === "USD" ? 100 : 10000));
const GRACE_DAYS = 7;

type Db = SupabaseClient;
export type Sub = {
  workspace_id: string; plan: PaidPlan; interval: Interval; status: "trialing" | "active" | "past_due" | "cancelled";
  current_period_end: string | null; cancel_at_period_end: boolean; customer_code: string | null; subscription_code: string | null;
  email_token: string | null; authorization_code: string | null; card_brand: string | null; card_last4: string | null; card_exp: string | null;
  reminder_sent_at: string | null;
};
type Ws = { id: string; name?: string; plan: string; plan_source: string; trial_ends_at: string | null; monthly_ai_credits: number; created_at?: string };

const credits = (plan: string) => PLANS.find((p) => p.id === plan)?.credits ?? 5;
const meta = (tx: Transaction): Record<string, string> => {
  const m = typeof tx.metadata === "string" ? safeJson(tx.metadata) : tx.metadata;
  return (m && typeof m === "object" ? m : {}) as Record<string, string>;
};
const safeJson = (s: string) => { try { return JSON.parse(s); } catch { return {}; } };
const planNameOf = (tx: Transaction) => (typeof tx.plan === "object" && tx.plan ? tx.plan.name : undefined) ?? tx.plan_object?.name;
const addInterval = (from: number, interval: Interval) => {
  const d = new Date(from);
  if (interval === "annually") d.setUTCFullYear(d.getUTCFullYear() + 1); else d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString();
};
const card = (a?: ps.Authorization) => a ? {
  authorization_code: a.reusable ? a.authorization_code : null,
  card_brand: a.brand ?? a.card_type ?? null, card_last4: a.last4 ?? null,
  card_exp: a.exp_month && a.exp_year ? `${a.exp_month}/${String(a.exp_year).slice(-2)}` : null,
} : {};

export async function getSub(db: Db, workspaceId: string) {
  const { data } = await db.from("subscriptions").select("*").eq("workspace_id", workspaceId).maybeSingle();
  return (data as Sub | null) ?? null;
}

/** True while a workspace is in its first trial and hasn't added a card. */
export function inNoCardTrial(ws: Ws, sub: Sub | null, now = Date.now()) {
  return ws.plan_source === "trial" && !!ws.trial_ends_at && Date.parse(ws.trial_ends_at) > now && !(sub && sub.status === "trialing");
}

// ───────────────────────── Checkout ─────────────────────────

/** Start a Paystack checkout. Returns the page to send the customer to. */
export async function startCheckout(db: Db, args: { ws: Ws; email: string; userId: string; plan: PaidPlan; interval: Interval; appUrl: string }) {
  const { ws, plan, interval } = args;
  const sub = await getSub(db, ws.id);
  if (sub && sub.status === "active" && !sub.cancel_at_period_end && sub.plan === plan && sub.interval === interval) throw new ps.PaystackError("You're already on this plan.");
  // Card trial already running: just change which plan starts when it ends. Nothing is charged now.
  if (sub && sub.status === "trialing" && sub.authorization_code && sub.customer_code && ws.trial_ends_at && Date.parse(ws.trial_ends_at) > Date.now()) {
    if (sub.plan === plan && sub.interval === interval && !sub.cancel_at_period_end) return "/settings/plan";
    if (sub.subscription_code) {
      const token = sub.email_token ?? (await ps.fetchSubscription(sub.subscription_code)).email_token;
      await ps.disableSubscription(sub.subscription_code, token);
    }
    const s = await ps.createSubscription({ customer: sub.customer_code, plan: await ps.planCode(plan, interval), authorization: sub.authorization_code, start_date: ws.trial_ends_at });
    await db.from("subscriptions").update({ plan, interval, status: "trialing", cancel_at_period_end: false, subscription_code: s.subscription_code, email_token: s.email_token, reminder_sent_at: null, updated_at: new Date().toISOString() }).eq("workspace_id", ws.id);
    return "/settings/plan?done=rescheduled";
  }
  const cardTrial = inNoCardTrial(ws, sub);
  const kind = cardTrial ? "card_check" : "subscription";
  const reference = `dk_${cardTrial ? "card" : "sub"}_${ws.id.slice(0, 8)}_${randomBytes(6).toString("hex")}`;
  const metadata = { workspace_id: ws.id, user_id: args.userId, purpose: kind, plan, interval };
  const usdCents = cardTrial ? ps.toUsdCents(CARD_CHECK_MINOR()) : ps.priceCents(plan, interval);
  const amount = cardTrial ? CARD_CHECK_MINOR() : ps.chargeAmount(usdCents);

  await db.from("payments").insert({
    workspace_id: ws.id, workspace_name: ws.name ?? null, reference, kind, plan, interval, amount_cents: usdCents,
    currency: ps.CURRENCY(), status: "pending",
  });
  const init = await ps.initializeTransaction({
    email: args.email, amount, reference, metadata,
    callback_url: `${args.appUrl}/settings/plan/return`,
    ...(cardTrial ? { channels: ["card"] } : { plan: await ps.planCode(plan, interval) }),
  });
  return init.authorization_url;
}

// ───────────────────────── Applying payments ─────────────────────────

/** Apply a successful charge. Safe to call repeatedly for the same reference. */
export async function applyCharge(db: Db, tx: Transaction): Promise<{ workspaceId: string | null; outcome: string }> {
  if (tx.status !== "success") return { workspaceId: null, outcome: "not successful" };
  const m = meta(tx);
  let workspaceId: string | null = m.workspace_id ?? null;
  let sub: Sub | null = null;
  if (!workspaceId && tx.customer?.customer_code) {
    const { data } = await db.from("subscriptions").select("*").eq("customer_code", tx.customer.customer_code).maybeSingle();
    sub = data as Sub | null;
    workspaceId = sub?.workspace_id ?? null;
  }
  if (!workspaceId) return { workspaceId: null, outcome: "no workspace for this payment" };

  // Already applied? (pending rows are written at checkout; anything else means done)
  const { data: existing } = await db.from("payments").select("status").eq("reference", tx.reference).maybeSingle();
  if (existing && existing.status !== "pending") return { workspaceId, outcome: "already applied" };

  const { data: ws } = await db.from("workspaces").select("id, name, plan, plan_source, trial_ends_at, monthly_ai_credits, created_at").eq("id", workspaceId).maybeSingle();
  if (!ws) return { workspaceId, outcome: "workspace deleted" };
  sub ??= await getSub(db, workspaceId);
  const paidAt = tx.paid_at ? Date.parse(tx.paid_at) : Date.now();

  const fromName = ps.planFromName(planNameOf(tx));
  // Renewals carry no metadata: fall back to the plan Paystack names, then to the saved subscription.
  const plan = (m.plan as PaidPlan) || fromName?.plan || sub?.plan;
  const interval = (m.interval as Interval) || fromName?.interval || sub?.interval;
  const kind = m.purpose === "card_check" ? "card_check" : "subscription";

  await db.from("payments").upsert({
    workspace_id: workspaceId, workspace_name: ws.name, reference: tx.reference, kind, plan: plan ?? null, interval: interval ?? null,
    amount_cents: ps.toUsdCents(tx.amount, tx.currency), currency: tx.currency, status: "success", paystack_id: String(tx.id), paid_at: new Date(paidAt).toISOString(),
    note: tx.currency.toUpperCase() === "USD" ? null : `Charged ${tx.currency} ${(tx.amount / 100).toLocaleString("en")}`,
  }, { onConflict: "reference" });

  if (!plan || !interval) return { workspaceId, outcome: "payment recorded; plan unknown" };
  if (kind === "card_check") return { workspaceId, outcome: await applyCardCheck(db, ws as Ws, tx, plan, interval) };

  // A plan payment: a renewal of the current subscription, or a new checkout (first plan or a switch).
  const renewal = !m.purpose && !!sub && sub.plan === plan && sub.interval === interval;
  const oldCode = sub?.subscription_code ?? null;
  if (!renewal && sub && sub.status !== "cancelled" && oldCode) {
    await endOldPlan(db, ws as Ws, sub, paidAt).catch((e) => console.error("[billing] switching plans", e));
  }
  if (!renewal && sub) sub = { ...sub, subscription_code: null, email_token: null, current_period_end: null };
  const periodEnd = addInterval(paidAt, interval);
  await db.from("subscriptions").upsert({
    workspace_id: workspaceId, plan, interval, status: "active", cancel_at_period_end: false,
    current_period_end: sub?.current_period_end && Date.parse(sub.current_period_end) > Date.parse(periodEnd) ? sub.current_period_end : periodEnd,
    customer_code: tx.customer?.customer_code ?? sub?.customer_code ?? null,
    subscription_code: sub?.subscription_code ?? null, email_token: sub?.email_token ?? null,
    ...card(tx.authorization), reminder_sent_at: null, updated_at: new Date().toISOString(),
  }, { onConflict: "workspace_id" });
  await db.from("workspaces").update({ plan, monthly_ai_credits: credits(plan), plan_source: "paid" }).eq("id", workspaceId);
  if (!sub?.subscription_code && tx.customer?.id) await linkSubscription(db, workspaceId, tx.customer.id, plan, interval, oldCode).catch(() => undefined);
  return { workspaceId, outcome: `${plan} ${interval} active` };
}

/** Card added during the trial: extend to 30 days, schedule the plan, refund the check charge. */
async function applyCardCheck(db: Db, ws: Ws, tx: Transaction, plan: PaidPlan, interval: Interval) {
  const refundIt = async (why: string) => {
    await ps.refund(tx.reference, undefined, why).catch((e) => console.error("[billing] card-check refund", e));
    await db.from("payments").insert({
      workspace_id: ws.id, workspace_name: ws.name ?? null, reference: `${tx.reference}_refund`, kind: "refund",
      amount_cents: -ps.toUsdCents(tx.amount, tx.currency), currency: tx.currency, status: "refunded", note: why,
    }).then(() => undefined, () => undefined);
  };
  const auth = tx.authorization;
  if (!auth?.reusable || !tx.customer?.customer_code) {
    await refundIt("Card check refunded: this card can't be used for automatic payments");
    return "card can't be reused";
  }
  const created = ws.created_at ? Date.parse(ws.created_at) : Date.now();
  const trialEnd = new Date(Math.max(created + TRIAL.cardDays * DAY, Date.parse(ws.trial_ends_at ?? "") || 0, Date.now() + DAY)).toISOString();
  const s = await ps.createSubscription({ customer: tx.customer.customer_code, plan: await ps.planCode(plan, interval), authorization: auth.authorization_code, start_date: trialEnd });
  await db.from("subscriptions").upsert({
    workspace_id: ws.id, plan, interval, status: "trialing", cancel_at_period_end: false, current_period_end: trialEnd,
    customer_code: tx.customer.customer_code, subscription_code: s.subscription_code, email_token: s.email_token,
    ...card(auth), reminder_sent_at: null, updated_at: new Date().toISOString(),
  }, { onConflict: "workspace_id" });
  await db.from("workspaces").update({ trial_ends_at: trialEnd, monthly_ai_credits: credits("enterprise") }).eq("id", ws.id);
  await refundIt("Card check refunded");
  return `card saved; ${plan} ${interval} starts ${trialEnd.slice(0, 10)}`;
}

/** Stop the previous plan's subscription and refund what's left of its period. */
async function endOldPlan(db: Db, ws: Ws, sub: Sub, now: number) {
  if (sub.subscription_code && sub.email_token) await ps.disableSubscription(sub.subscription_code, sub.email_token);
  if (sub.status !== "active" || !sub.current_period_end) return;
  const { data: last } = await db.from("payments").select("reference, amount_cents, paid_at, currency")
    .eq("workspace_id", ws.id).eq("kind", "subscription").eq("status", "success").eq("plan", sub.plan)
    .order("paid_at", { ascending: false }).limit(1).maybeSingle();
  if (!last) return;
  const start = Date.parse(last.paid_at), end = Date.parse(sub.current_period_end);
  const unused = Math.floor(last.amount_cents * Math.max(0, Math.min(1, (end - now) / Math.max(1, end - start))));
  if (unused < 100) return;
  await ps.refund(last.reference, ps.chargeAmount(unused), "Unused part of previous plan");
  await db.from("payments").insert({
    workspace_id: ws.id, workspace_name: ws.name ?? null, reference: `${last.reference}_switch`, kind: "refund",
    plan: sub.plan, interval: sub.interval, amount_cents: -unused, currency: last.currency, status: "refunded", note: "Plan switch: unused part refunded",
  });
}

/** Find the Paystack subscription created by a plan checkout and remember its codes. */
async function linkSubscription(db: Db, workspaceId: string, customerId: number, plan: PaidPlan, interval: Interval, previous: string | null) {
  const { data: row } = await db.from("subscriptions").select("subscription_code").eq("workspace_id", workspaceId).maybeSingle();
  if (row?.subscription_code) return;
  const list = await ps.listSubscriptions(customerId);
  const match = list.find((s) => s.status === "active" && s.subscription_code !== previous && ps.planFromName(s.plan?.name)?.plan === plan && ps.planFromName(s.plan?.name)?.interval === interval);
  if (match) await db.from("subscriptions").update({ subscription_code: match.subscription_code, email_token: match.email_token, current_period_end: match.next_payment_date ?? undefined }).eq("workspace_id", workspaceId);
}

// ───────────────────────── Webhook events ─────────────────────────

type SubEvent = { subscription_code?: string; email_token?: string; next_payment_date?: string | null; status?: string; customer?: { customer_code?: string }; plan?: { name?: string }; subscription?: { subscription_code?: string; next_payment_date?: string | null }; paid?: boolean | number };

export async function handleEvent(db: Db, event: string, data: Record<string, unknown>) {
  switch (event) {
    case "charge.success": {
      const tx = data as unknown as Transaction;
      if (typeof tx.metadata === "object" || tx.plan || tx.customer) return (await applyCharge(db, tx)).outcome;
      return "ignored";
    }
    case "subscription.create": {
      const s = data as SubEvent;
      const code = s.customer?.customer_code; const p = ps.planFromName(s.plan?.name);
      if (!code || !p || !s.subscription_code) return "ignored";
      const { data: row } = await db.from("subscriptions").select("workspace_id, plan, interval, subscription_code").eq("customer_code", code).maybeSingle();
      if (!row || row.plan !== p.plan || row.interval !== p.interval) return "no matching workspace yet";
      if (row.subscription_code && row.subscription_code !== s.subscription_code) return "older subscription kept";
      await db.from("subscriptions").update({ subscription_code: s.subscription_code, email_token: s.email_token ?? null, ...(s.next_payment_date ? { current_period_end: s.next_payment_date } : {}), updated_at: new Date().toISOString() }).eq("workspace_id", row.workspace_id);
      return "linked";
    }
    case "subscription.not_renew":
    case "subscription.disable": {
      const s = data as SubEvent;
      if (!s.subscription_code) return "ignored";
      const { data: row } = await db.from("subscriptions").select("status").eq("subscription_code", s.subscription_code).maybeSingle();
      if (!row) return "unknown subscription";
      await db.from("subscriptions").update({ cancel_at_period_end: true, ...(row.status === "trialing" ? { status: "cancelled" } : {}), updated_at: new Date().toISOString() }).eq("subscription_code", s.subscription_code);
      return "will not renew";
    }
    case "subscription.enable": {
      const s = data as SubEvent;
      if (!s.subscription_code) return "ignored";
      await db.from("subscriptions").update({ cancel_at_period_end: false, updated_at: new Date().toISOString() }).eq("subscription_code", s.subscription_code);
      return "renewing";
    }
    case "invoice.payment_failed": {
      const code = (data as SubEvent).subscription?.subscription_code;
      if (!code) return "ignored";
      await db.from("subscriptions").update({ status: "past_due", updated_at: new Date().toISOString() }).eq("subscription_code", code);
      return "past due";
    }
    case "invoice.update": {
      const d = data as SubEvent;
      const code = d.subscription?.subscription_code;
      if (!code || !d.paid || !d.subscription?.next_payment_date) return "ignored";
      await db.from("subscriptions").update({ status: "active", current_period_end: d.subscription.next_payment_date, updated_at: new Date().toISOString() }).eq("subscription_code", code);
      return "period updated";
    }
    default:
      return "ignored";
  }
}

// ───────────────────────── Customer actions ─────────────────────────

export async function cancelPlan(db: Db, workspaceId: string) {
  const sub = await getSub(db, workspaceId);
  if (!sub || sub.status === "cancelled" || sub.cancel_at_period_end) return;
  if (sub.subscription_code) {
    let token = sub.email_token;
    if (!token) token = (await ps.fetchSubscription(sub.subscription_code)).email_token;
    await ps.disableSubscription(sub.subscription_code, token);
  }
  await db.from("subscriptions").update({ cancel_at_period_end: true, ...(sub.status === "trialing" ? { status: "cancelled" } : {}), updated_at: new Date().toISOString() }).eq("workspace_id", workspaceId);
}

export async function resumePlan(db: Db, workspaceId: string) {
  const sub = await getSub(db, workspaceId);
  if (!sub?.subscription_code || !sub.cancel_at_period_end) return;
  if (sub.current_period_end && Date.parse(sub.current_period_end) < Date.now()) return;
  const token = sub.email_token ?? (await ps.fetchSubscription(sub.subscription_code)).email_token;
  await ps.enableSubscription(sub.subscription_code, token);
  const wasTrial = sub.status === "cancelled";
  await db.from("subscriptions").update({ cancel_at_period_end: false, ...(wasTrial ? { status: "trialing" } : {}), updated_at: new Date().toISOString() }).eq("workspace_id", workspaceId);
}

/** Link where the customer can change the card on their subscription (hosted by Paystack). */
export async function updateCardLink(db: Db, workspaceId: string) {
  const sub = await getSub(db, workspaceId);
  if (!sub?.subscription_code) return null;
  return (await ps.manageLink(sub.subscription_code)).link;
}

// ───────────────────────── Keeping plans in step ─────────────────────────

/**
 * Run when a workspace is loaded: move it to Free once a trial, a cancelled plan or an unpaid plan has
 * run out. Returns the new plan fields when something changed.
 */
export async function settlePlan(db: Db, ws: Ws, now = Date.now()) {
  const toFree = async (source: string) => {
    const { data } = await db.from("workspaces").update({ plan: "free", monthly_ai_credits: credits("free"), plan_source: source })
      .eq("id", ws.id).neq("plan", "free").select("plan, monthly_ai_credits, plan_source").maybeSingle();
    return data;
  };
  if (ws.plan === "free") return null;
  if (ws.plan_source === "trial") {
    if (!ws.trial_ends_at || Date.parse(ws.trial_ends_at) > now) return null;
    const sub = await getSub(db, ws.id);
    // Card on file and the first charge is due: give Paystack two days to run it before downgrading.
    if (sub?.status === "trialing" && !sub.cancel_at_period_end && now < Date.parse(ws.trial_ends_at) + 2 * DAY) return null;
    if (sub?.status === "trialing") await db.from("subscriptions").update({ status: "cancelled" }).eq("workspace_id", ws.id);
    return toFree("trial");
  }
  if (ws.plan_source === "paid") {
    const sub = await getSub(db, ws.id);
    if (!sub?.current_period_end) return null;
    const end = Date.parse(sub.current_period_end);
    const lapsed = (sub.cancel_at_period_end && end < now) || (sub.status === "past_due" && end + GRACE_DAYS * DAY < now) || sub.status === "cancelled";
    if (!lapsed) return null;
    await db.from("subscriptions").update({ status: "cancelled" }).eq("workspace_id", ws.id);
    return toFree("manual");
  }
  return null;
}
