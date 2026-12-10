import Link from "next/link";
import { requireWorkspace, trialDaysLeft } from "@/lib/workspace";
import { creditStatus } from "@/lib/credits";
import { CREDIT_NOTE, KIND_LABEL, planById, planFor, type DocKind } from "@/lib/plans";
import { PricingCards } from "@/components/pricing-cards";

export const metadata = { title: "Plan" };

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ need?: string }> }) {
  const { need } = await searchParams;
  const { supabase, ws } = await requireWorkspace();
  const credits = await creditStatus(supabase, ws);
  const current = planById(ws.plan);
  const trialDays = trialDaysLeft(ws);
  const trialEnded = ws.plan_source === "trial" && !trialDays && ws.plan === "free";
  const needKind = need && need in KIND_LABEL ? (need as DocKind) : null;
  const pct = credits.total ? Math.min(100, Math.round((credits.used / credits.total) * 100)) : 0;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header>
        <Link href="/settings" className="text-sm font-semibold text-brand">← Brand &amp; settings</Link>
        <h1 className="page-title mt-1">Plan</h1>
      </header>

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

      {trialDays ? (
        <div role="status" className="rounded-2xl border border-[#b3d1fb] bg-brand-soft p-5 text-brand-ink">
          <strong>You&apos;re on a free 30-day Enterprise trial — {trialDays} day{trialDays === 1 ? "" : "s"} left.</strong> Every feature is on. When it ends you move to the Free plan unless you upgrade; your documents stay.
        </div>
      ) : trialEnded ? (
        <div role="status" className="rounded-2xl border border-[#f5d48a] bg-warn-soft p-5 text-warn">
          <strong>Your Enterprise trial has ended</strong> and you&apos;re now on Free. Your documents, clients and research are all still here. Upgrade to keep drafting, researching and bidding.
        </div>
      ) : null}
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

      <PricingCards current={current.id} mode="contact" />
      <p className="text-center text-sm text-muted">Online upgrades and local payments are coming soon. Until then, contact the DEARK AI team to upgrade.</p>
    </div>
  );
}
