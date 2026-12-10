import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { PLANS, type PlanId } from "@/lib/plans";

/** Paystack, charged in US dollars. Amounts are in cents. */
const API = "https://api.paystack.co";

export type Interval = "monthly" | "annually";
export const PAID_PLANS = PLANS.filter((p) => p.monthly > 0).map((p) => p.id) as Exclude<PlanId, "free">[];
export type PaidPlan = (typeof PAID_PLANS)[number];

export const paystackEnabled = () => Boolean(process.env.PAYSTACK_SECRET_KEY) && (CURRENCY() === "USD" || usdRate() > 0);
/** Currency Paystack charges in. Prices are always set in USD; with another currency (e.g. NGN while USD
 *  isn't enabled on the Paystack account) the USD price is converted at PAYSTACK_USD_RATE (units per $1). */
export const CURRENCY = () => (process.env.PAYSTACK_CURRENCY || "USD").toUpperCase();
export const usdRate = () => (CURRENCY() === "USD" ? 1 : Number(process.env.PAYSTACK_USD_RATE || 0));
/** USD cents → the amount Paystack charges, in its smallest unit (kobo for NGN), rounded to whole units. */
export const chargeAmount = (usdCents: number) => (CURRENCY() === "USD" ? Math.round(usdCents) : Math.round((usdCents / 100) * usdRate()) * 100);
/** An amount Paystack charged (smallest unit) → USD cents, for receipts and reports. */
export const toUsdCents = (minor: number, currency = CURRENCY()) => (currency.toUpperCase() === "USD" ? minor : Math.round(minor / (usdRate() || 1)));
/** "₦75,950" for showing what a USD price is charged as. Null when charging in USD. */
export function chargeLabel(usdCents: number) {
  if (CURRENCY() === "USD") return null;
  try { return new Intl.NumberFormat("en", { style: "currency", currency: CURRENCY(), maximumFractionDigits: 0 }).format(chargeAmount(usdCents) / 100); }
  catch { return `${CURRENCY()} ${(chargeAmount(usdCents) / 100).toLocaleString("en")}`; }
}

export class PaystackError extends Error {}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new PaystackError("Payments are not set up yet (PAYSTACK_SECRET_KEY is missing).");
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
  if (!res.ok || !json.status) throw new PaystackError(json.message || `Paystack ${method} ${path} failed (${res.status})`);
  return json.data as T;
}

/** Price of a plan in cents for the chosen billing period. */
export function priceCents(plan: PaidPlan, interval: Interval) {
  const p = PLANS.find((x) => x.id === plan)!;
  return (interval === "annually" ? p.annual : p.monthly) * 100;
}

/** Paystack plan name for a DEARK plan, e.g. "DEARK AI Pro · monthly". Parsed back by `planFromName`. */
export const planName = (plan: PaidPlan, interval: Interval) => `DEARK AI ${PLANS.find((x) => x.id === plan)!.name} · ${interval}`;

export function planFromName(name: string | undefined | null): { plan: PaidPlan; interval: Interval } | null {
  const m = /^DEARK AI (\w+) · (monthly|annually)$/.exec(name ?? "");
  if (!m) return null;
  const plan = PLANS.find((p) => p.name === m[1] && p.monthly > 0);
  return plan ? { plan: plan.id as PaidPlan, interval: m[2] as Interval } : null;
}

type PaystackPlan = { plan_code: string; name: string; amount: number; interval: string; currency: string };
let planCache: Map<string, string> | null = null;

/**
 * The Paystack plan code for a DEARK plan. Plans are created on Paystack the first time they're needed,
 * so prices only live in src/lib/plans.ts. A price change creates a new Paystack plan; existing
 * subscribers stay on the old one until they change plan.
 */
export async function planCode(plan: PaidPlan, interval: Interval): Promise<string> {
  const name = planName(plan, interval);
  const amount = chargeAmount(priceCents(plan, interval));
  const key = `${name}|${amount}|${CURRENCY()}`;
  if (!planCache) {
    const list = await call<PaystackPlan[]>("GET", "/plan?perPage=100");
    planCache = new Map(list.map((p) => [`${p.name}|${p.amount}|${p.currency}`, p.plan_code]));
  }
  const hit = planCache.get(key);
  if (hit) return hit;
  const created = await call<PaystackPlan>("POST", "/plan", { name, amount, interval, currency: CURRENCY() });
  planCache.set(key, created.plan_code);
  return created.plan_code;
}

export type Authorization = { authorization_code: string; reusable: boolean; card_type?: string; brand?: string; last4?: string; exp_month?: string; exp_year?: string };
export type Transaction = {
  id: number; reference: string; status: string; amount: number; currency: string; paid_at?: string;
  metadata?: Record<string, unknown> | string | null; plan?: string | { plan_code?: string; name?: string } | null;
  plan_object?: { plan_code?: string; name?: string };
  customer?: { id?: number; customer_code?: string; email?: string }; authorization?: Authorization;
};

export function initializeTransaction(body: {
  email: string; amount: number; reference: string; callback_url: string; plan?: string;
  metadata: Record<string, unknown>; channels?: string[];
}) {
  return call<{ authorization_url: string; reference: string }>("POST", "/transaction/initialize", { currency: CURRENCY(), ...body });
}

export const verifyTransaction = (reference: string) => call<Transaction>("GET", `/transaction/verify/${encodeURIComponent(reference)}`);

export const createSubscription = (body: { customer: string; plan: string; authorization: string; start_date?: string }) =>
  call<{ subscription_code: string; email_token: string; next_payment_date?: string; status: string }>("POST", "/subscription", body);

export const fetchSubscription = (code: string) =>
  call<{ subscription_code: string; email_token: string; next_payment_date?: string | null; status: string; plan?: { name?: string } }>("GET", `/subscription/${encodeURIComponent(code)}`);

export const listSubscriptions = (customerId: number) =>
  call<{ subscription_code: string; email_token: string; next_payment_date?: string | null; status: string; plan?: { name?: string } }[]>("GET", `/subscription?customer=${customerId}&perPage=50`);

export const disableSubscription = (code: string, token: string) => call<unknown>("POST", "/subscription/disable", { code, token });
export const enableSubscription = (code: string, token: string) => call<unknown>("POST", "/subscription/enable", { code, token });
export const manageLink = (code: string) => call<{ link: string }>("GET", `/subscription/${encodeURIComponent(code)}/manage/link`);

export const refund = (transaction: string, amount?: number, note?: string) =>
  call<{ transaction?: { reference?: string }; amount?: number; status?: string }>("POST", "/refund", { transaction, ...(amount ? { amount } : {}), ...(note ? { merchant_note: note } : {}) });

/** Paystack signs webhooks with HMAC-SHA512 of the raw body, keyed with the secret key. */
export function validSignature(raw: string, signature: string | null, key = process.env.PAYSTACK_SECRET_KEY) {
  if (!key || !signature) return false;
  const expected = createHmac("sha512", key).update(raw).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
