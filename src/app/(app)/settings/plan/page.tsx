import Link from "next/link";
import { requireWorkspace, trialDaysLeft } from "@/lib/workspace";
import { creditStatus } from "@/lib/credits";
import { CREDIT_NOTE, KIND_LABEL, planById, planFor, type DocKind } from "@/lib/plans";
import { PricingCards } from "@/components/pricing-cards";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { chargeLabel, CURRENCY, PAID_PLANS as PAID, paystackEnabled, priceCents } from "@/lib/billing/paystack";
import { TRIAL } from "@/lib/billing";
import { cancel, changeCard, resume } from "./actions";

export const metadata = { title: "Plan" };

type Status = { plan: "plus" | "pro" | "enterprise"; interval: "monthly" | "annually"; status: "trialing" | "active" | "past_due" | "cancelled"; current_period_end: string | null; cancel_at_period_end: boolean; card_brand: string | null; card_last4: string | null; has_card: boolean };
type Payment = { reference: string; kind: string; plan: string | null; interval: string | null; amount_cents: number; currency: string; status: string; paid_at: string; note: string | null };

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const money = (cents: number) => `${cents < 0 ? "−" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
const planLabel = (plan: string, interval: string) => `${planById(plan).name} · ${interval === "annually" ? "yearly" : "monthly"}`;

const DONE: Record<string, [tone: "ok" | "warn", text: string]> = {
  paid: ["ok", "Payment received. Your new plan is active."],
  card: ["ok", "Card added. Your trial now runs for 30 days with 150 credits, and the check charge has been refunded."],
  cancelled: ["ok", "Cancelled. You keep your plan until the end of the current period, then move to Free. Your documents stay."],
  resumed: ["ok", "Your plan will renew as normal."],
  rescheduled: ["ok", "Done. Your new plan starts when the trial ends, and nothing is charged before then."],
  pending: ["warn", "We're still confirming your payment with Paystack. This page will update within a few minutes."],
  abandoned: ["warn", "Payment wasn't completed, so nothing was charged."],
  failed: ["warn", "The payment didn't go through, so nothing was charged. Try again or use another card."],
};
const ERROR: Record<string, string> = {
  unavailable: "Online payments aren't switched on yet. Contact support@deark.ai to upgrade.",
  paystack: "Paystack couldn't start the payment. Please try again in a moment.",
  unknown: "Something went wrong starting the payment. Please try again.",
  cancel: "We couldn't cancel right now. Please try again, or email support@deark.ai and we'll do it for you.",
  resume: "We couldn't turn renewal back on. Please try again.",
  card: "We couldn't open the card page. Please try again.",
};

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ need?: string; done?: string; error?: string; reason?: string }> }) {
  const { need, done, error, reason } = await searchParams;
  const { supabase, ws, role } = await requireWorkspace();
  const [credits, { data: statusRows }, { data: payments }] = await Promise.all([
    creditStatus(supabase, ws),
    supabase.rpc("billing_status", { ws: ws.id }),
    supabase.from("payments").select("reference, kind, plan, interval, amount_cents, currency, status, paid_at, note").eq("workspace_id", ws.id).neq("status", "pending").order("paid_at", { ascending: false }).limit(24),
  ]);
  const sub = ((statusRows as Status[] | null) ?? [])[0] ?? null;
  const current = planById(ws.plan);
  const trialDays = trialDaysLeft(ws);
  const cardTrial = !!trialDays && sub?.status === "trialing";
  const noCardTrial = !!trialDays && !cardTrial;
  const trialEnded = ws.plan_source === "trial" && !trialDays && ws.plan === "free";
  const needKind = need && need in KIND_LABEL ? (need as DocKind) : null;
  const pct = credits.total ? Math.min(100, Math.round((credits.used / credits.total) * 100)) : 0;
  const owner = role === "owner";
  const online = paystackEnabled();
  const doneMsg = done ? DONE[done] : null;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header>
        <Link href="/settings" className="text-sm font-semibold text-brand">← Brand &amp; settings</Link>
        <h1 className="page-title mt-1">Plan</h1>
      </header>

      {doneMsg && <div role="status" className={`rounded-2xl border p-5 ${doneMsg[0] === "ok" ? "border-[#a7e3c4] bg-money-soft text-money-ink" : "border-[#f5d48a] bg-warn-soft text-warn"}`}>{doneMsg[1]}</div>}
      {error && ERROR[error] && <div role="alert" className="rounded-2xl border border-[#f3b4b4] bg-bad-soft p-5 text-bad">{ERROR[error]}{reason && <span className="mt-1 block text-sm">Paystack said: “{reason}”</span>}</div>}
      {need === "research" && (
        <div role="status" className="rounded-2xl border border-[#f5d48a] bg-warn-soft p-5 text-warn">
          <strong>Research briefs are on the Plus plan and above.</strong> Upgrade to research clients, markets and tenders with sources.
        </div>
      )}
      {needKind && (
        <div role="status" className="rounded-2xl border border-[#f5d48a] bg-warn-soft p-5 text-warn">
          <strong>{KIND_LABEL[needKind]}s are on the {planFor(needKind).name} plan and above.</strong> Upgrade to create one.
        </div>
      )}

      {noCardTrial ? (
        <div role="status" className="rounded-2xl border border-[#b3d1fb] bg-brand-soft p-5 text-brand-ink">
          <strong>Free Enterprise trial — {trialDays} day{trialDays === 1 ? "" : "s"} left, {ws.monthly_ai_credits} credits.</strong>{" "}
          {online && owner
            ? <>Choose a plan below and add a card to get the full {TRIAL.cardDays}-day trial with 150 credits. Nothing is charged until {fmtDate(new Date(Date.parse(ws.created_at) + TRIAL.cardDays * 86_400_000).toISOString())}; we email you 3 days before, and you can cancel in one click.</>
            : <>When it ends you move to the Free plan unless you upgrade; your documents stay.</>}
        </div>
      ) : cardTrial && sub ? (
        <div role="status" className="rounded-2xl border border-[#b3d1fb] bg-brand-soft p-5 text-brand-ink">
          <strong>Free Enterprise trial until {fmtDate(ws.trial_ends_at!)}.</strong>{" "}
          Then {planLabel(sub.plan, sub.interval)} starts at {money(priceCents(sub.plan, sub.interval))}{chargeLabel(priceCents(sub.plan, sub.interval)) ? ` (${chargeLabel(priceCents(sub.plan, sub.interval))})` : ""}. We&apos;ll email you 3 days before. Cancel any time before then and you won&apos;t be charged.
        </div>
      ) : trialEnded ? (
        <div role="status" className="rounded-2xl border border-[#f5d48a] bg-warn-soft p-5 text-warn">
          <strong>Your Enterprise trial has ended</strong> and you&apos;re now on Free. Your documents, clients and research are all still here. Upgrade to keep drafting, researching and bidding.
        </div>
      ) : null}
      {sub?.status === "past_due" && (
        <div role="alert" className="rounded-2xl border border-[#f3b4b4] bg-bad-soft p-5 text-bad">
          <strong>Your last payment didn&apos;t go through.</strong> Update your card to keep {current.name}; otherwise you&apos;ll move to Free 7 days after the payment date.
        </div>
      )}

      <section className="card flex flex-wrap items-center gap-6 p-6" aria-label="Current plan">
        <div className="min-w-48">
          <div className="text-sm text-muted">Current plan</div>
          <div className="font-display text-2xl font-extrabold">{current.name}{trialDays ? <span className="pill ml-2 bg-brand-soft align-middle text-brand-ink">Trial</span> : null}{credits.plan.beta && <span className="pill ml-2 bg-brand-soft align-middle text-brand-ink">Beta: all features on</span>}</div>
        </div>
        <div className="min-w-64 flex-1">
          <div className="flex justify-between text-sm"><span className="font-semibold">{credits.plan.creditsPeriod === "once" ? "Free credits" : "Credits this month"}</span><span className="tabular-nums text-muted">{credits.used} of {credits.total} used</span></div>
          <div className="mt-2 h-2 rounded-full bg-line-2"><div className="h-2 rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
          <p className="mt-2 text-sm text-muted">{CREDIT_NOTE}</p>
        </div>
      </section>

      {sub && sub.status !== "cancelled" && (
        <section className="card flex flex-wrap items-start justify-between gap-5 p-6" aria-label="Billing">
          <div className="flex flex-col gap-1">
            <div className="text-sm text-muted">Billing</div>
            <div className="text-lg font-bold">{planLabel(sub.plan, sub.interval)} · {money(priceCents(sub.plan, sub.interval))}{chargeLabel(priceCents(sub.plan, sub.interval)) ? ` (${chargeLabel(priceCents(sub.plan, sub.interval))})` : ""}{sub.interval === "annually" ? " a year" : " a month"}</div>
            <div className="text-[15px] text-muted">
              {sub.cancel_at_period_end
                ? <>Cancelled — {sub.status === "trialing" ? "trial" : "plan"} ends {sub.current_period_end ? fmtDate(sub.current_period_end) : "at the end of this period"}, then Free.</>
                : sub.current_period_end ? <>{sub.status === "trialing" ? "First charge" : "Renews"} {fmtDate(sub.current_period_end)}</> : null}
              {sub.card_last4 && <> · {sub.card_brand ? sub.card_brand[0].toUpperCase() + sub.card_brand.slice(1) : "Card"} ending {sub.card_last4}</>}
            </div>
          </div>
          {owner && (
            <div className="flex flex-wrap gap-2">
              {sub.has_card && <form action={changeCard}><button className="btn-soft">Change card</button></form>}
              {sub.cancel_at_period_end
                ? <form action={resume}><button className="btn-primary">Keep my plan</button></form>
                : <form action={cancel}><ConfirmSubmit className="btn border border-line bg-white text-bad hover:bg-bad-soft" label="Cancel plan" confirmLabel="Yes, cancel" question={sub.status === "trialing" ? "Cancel? You keep the trial until it ends and won't be charged." : "Cancel? You keep your plan until this period ends, then move to Free."} /></form>}
            </div>
          )}
        </section>
      )}

      {owner && online
        ? <PricingCards current={ws.plan_source === "paid" || cardTrial ? (cardTrial ? sub!.plan : current.id) : undefined} currentInterval={ws.plan_source === "paid" || cardTrial ? sub?.interval : undefined} mode="checkout"
            currentLabel={cardTrial ? "Starts after your trial" : undefined}
            charged={CURRENCY() === "USD" ? undefined : Object.fromEntries(PAID.flatMap((pl) => (["monthly", "annually"] as const).map((i) => [`${pl}:${i}`, chargeLabel(priceCents(pl, i)) ?? ""])))}
            startsOn={noCardTrial || cardTrial ? new Date(cardTrial ? Date.parse(ws.trial_ends_at!) : Date.parse(ws.created_at) + TRIAL.cardDays * 86_400_000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : undefined} />
        : <PricingCards current={current.id} mode="contact" />}
      <p className="text-center text-sm text-muted">
        {!owner ? "Only the workspace owner can change the plan." : !online ? "Online payments are being switched on. Until then, contact support@deark.ai to upgrade." : CURRENCY() === "USD" ? "Prices in USD. Card payments are handled securely by Paystack." : `Prices in USD, paid in ${CURRENCY() === "NGN" ? "naira" : CURRENCY()} through Paystack at ${chargeLabel(100)} per $1. Card payments are handled securely by Paystack.`}{" "}
        <Link href="/cancellation" target="_blank" className="font-semibold text-brand hover:underline">Cancellation and refunds</Link>
      </p>

      {owner && (payments as Payment[] | null)?.length ? (
        <section className="card overflow-x-auto p-6" aria-labelledby="hist-h">
          <h2 id="hist-h" className="text-lg font-bold">Billing history</h2>
          <table className="mt-3 w-full min-w-[520px] text-left text-[15px]">
            <thead className="text-sm text-muted"><tr><th className="py-2 font-semibold">Date</th><th className="font-semibold">Description</th><th className="text-right font-semibold">Amount</th><th className="pl-4 font-semibold">Status</th></tr></thead>
            <tbody>
              {(payments as Payment[]).map((p) => (
                <tr key={p.reference} className="border-t border-line">
                  <td className="py-2.5 tabular-nums">{fmtDate(p.paid_at)}</td>
                  <td>{p.kind === "card_check" ? "Card check" : p.kind === "refund" ? (p.note ?? "Refund") : p.plan && p.interval ? planLabel(p.plan, p.interval) : "Payment"}</td>
                  <td className="text-right tabular-nums">{money(p.amount_cents)}</td>
                  <td className="pl-4">{p.status === "success" ? "Paid" : p.status === "refunded" ? "Refunded" : "Failed"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
}
