"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { PLANS, type PlanId } from "@/lib/plans";
import { checkout } from "@/app/(app)/settings/plan/actions";

type Props = {
  /** Highlights the workspace's current plan (in-app). */
  current?: PlanId;
  /** Where the Free card's button goes. */
  freeHref?: string;
  /** Paid buttons: "signup" on public pages; "checkout" in-app; "contact" when online payments are off. */
  mode?: "signup" | "contact" | "checkout";
  /** In-app, during a trial without a card: choosing a plan adds a card and starts the plan on this date. */
  startsOn?: string;
  /** In-app: the current paid billing period, so the same plan on the other period can be chosen. */
  currentInterval?: "monthly" | "annually";
  /** Text on the current plan's card (default "Your current plan"). */
  currentLabel?: string;
  /** In-app, when Paystack charges in another currency: what each plan is charged, keyed "plan:monthly"/"plan:annually". */
  charged?: Record<string, string>;
};

const check = "M20 6 9 17l-5-5";

export function PricingCards({ current, freeHref = "/login?mode=signup", mode = "signup", startsOn, currentInterval, currentLabel, charged }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [annual, setAnnual] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-center gap-1 self-center rounded-full border border-line bg-white p-1" role="radiogroup" aria-label="Billing period">
        {[false, true].map((a) => (
          <button key={String(a)} type="button" role="radio" aria-checked={annual === a} onClick={() => setAnnual(a)}
            className={`min-h-10 rounded-full px-4 text-[15px] font-semibold ${annual === a ? "bg-brand-ink text-white" : "text-ink-2 hover:bg-canvas"}`}>
            {a ? <>Yearly <span className={annual ? "text-[#7fbcff]" : "text-money"}>· 2 months free</span></> : "Monthly"}
          </button>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PLANS.map((p) => {
          const isCurrent = current === p.id && (!currentInterval || currentInterval === (annual ? "annually" : "monthly"));
          const price = annual ? Math.round(p.annual / 12) : p.monthly;
          return (
            <div key={p.id} className={`card relative flex flex-col gap-4 p-6 ${p.highlight ? "border-2 border-brand shadow-[0_12px_32px_rgba(0,102,230,.12)]" : ""}`}>
              {p.highlight && <span className="pill absolute -top-3 left-6 bg-brand text-white">Most popular</span>}
              <div>
                <h3 className="font-display text-xl font-extrabold">{p.name}</h3>
                <p className="mt-1 min-h-10 text-sm text-muted">{p.forWho}</p>
              </div>
              <div>
                <span className="font-display text-4xl font-extrabold tracking-tight">${price}</span>
                <span className="text-muted">{p.monthly ? " / month" : ""}</span>
                <p className="mt-1 min-h-5 text-sm text-muted">
                  {p.monthly ? (annual ? `$${p.annual} billed yearly` : `or $${p.annual} a year`) : "No card needed"}
                </p>
                {p.monthly > 0 && charged?.[`${p.id}:${annual ? "annually" : "monthly"}`] && (
                  <p className="text-sm font-semibold text-ink-2">Charged {charged[`${p.id}:${annual ? "annually" : "monthly"}`]}{annual ? " a year" : " a month"}</p>
                )}
              </div>
              {isCurrent ? (
                <span className="btn border border-line bg-canvas text-ink-2">{currentLabel ?? "Your current plan"}</span>
              ) : p.id === "free" ? (
                mode !== "signup" ? <span className="btn border border-line text-muted">Free forever</span> : <Link href={freeHref} className="btn-secondary">Start free</Link>
              ) : mode === "checkout" ? (
                <form action={checkout} className="flex flex-col gap-1.5">
                  <input type="hidden" name="plan" value={p.id} />
                  <input type="hidden" name="interval" value={annual ? "annually" : "monthly"} />
                  <CheckoutButton primary={!!p.highlight} locked={busy !== null && busy !== p.id} onPending={(on) => setBusy((b) => (on ? p.id : b === p.id ? null : b))}
                    label={current === p.id ? `Switch to ${annual ? "yearly" : "monthly"}` : current ? `Switch to ${p.name}` : `Choose ${p.name}`} />
                  {startsOn && <span className="text-center text-xs text-muted">Free until {startsOn}</span>}
                </form>
              ) : mode === "signup" ? (
                <Link href="/login?mode=signup" className={p.highlight ? "btn-primary" : "btn-soft"}>Start free trial</Link>
              ) : (
                <span className={`${p.highlight ? "btn-primary" : "btn-soft"} pointer-events-none opacity-70`} aria-disabled="true">Online upgrade coming soon</span>
              )}
              <ul className="flex flex-col gap-2 text-[15px]">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <svg className="mt-1 flex-none text-money" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={check} /></svg>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Checkout button that shows it was pressed: a spinner and "Opening Paystack…", and no second click. */
function CheckoutButton({ label, primary, locked, onPending }: { label: string; primary: boolean; locked: boolean; onPending: (on: boolean) => void }) {
  const { pending } = useFormStatus();
  useEffect(() => { onPending(pending); }, [pending, onPending]);
  return (
    <button disabled={pending || locked} aria-busy={pending}
      className={`${primary ? "btn-primary" : "btn-soft"} w-full whitespace-nowrap px-3 transition active:scale-[0.97] disabled:cursor-wait disabled:opacity-60`}>
      {pending ? (
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          Opening Paystack…
        </span>
      ) : label}
    </button>
  );
}
