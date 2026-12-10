import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/workspace";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { billingReport, isAdmin } from "@/lib/billing/report";
import { planById } from "@/lib/plans";

export const metadata = { title: "Payments report" };
export const dynamic = "force-dynamic";

const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
const usd2 = (cents: number) => `${cents < 0 ? "−" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
const monthName = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

export default async function BillingReportPage() {
  const { user } = await requireWorkspace();
  if (!isAdmin(user.email)) notFound();
  const r = await billingReport(supabaseAdmin());
  const maxNet = Math.max(1, ...r.months.map((m) => m.net));

  const tiles: [string, string, string?][] = [
    ["Monthly recurring revenue", usd(r.mrr), `${usd(r.arr)} a year`],
    ["Paying workspaces", String(r.paying), r.cancelling ? `${r.cancelling} cancelling` : undefined],
    ["Trials running", String(r.trials.total), `${r.trials.withCard} with card · ${r.trials.noCard} without`],
    ["Last 30 days", usd(r.last30.gross - r.last30.refunds), `${usd(r.last30.refunds)} refunded · ${r.last30.failed} failed`],
  ];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-muted">DEARK AI team</p>
          <h1 className="page-title">Payments report</h1>
        </div>
        <a href="/admin/billing/export" className="btn-soft">Download CSV</a>
      </header>
      {r.pastDue > 0 && <div role="alert" className="rounded-2xl border border-[#f3b4b4] bg-bad-soft p-4 text-bad"><strong>{r.pastDue} workspace{r.pastDue === 1 ? "" : "s"} with a failed renewal.</strong> They move to Free 7 days after the payment date unless the card is updated.</div>}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Summary">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className="card p-5">
            <div className="text-sm text-muted">{label}</div>
            <div className="mt-1 font-display text-3xl font-extrabold tabular-nums">{value}</div>
            {sub && <div className="mt-1 text-sm text-muted">{sub}</div>}
          </div>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <section className="card p-6" aria-labelledby="plans-h">
          <h2 id="plans-h" className="text-lg font-bold">Paying workspaces by plan</h2>
          <table className="mt-3 w-full text-[15px]">
            <thead className="text-left text-sm text-muted"><tr><th className="py-2 font-semibold">Plan</th><th className="text-right font-semibold">Monthly</th><th className="text-right font-semibold">Yearly</th></tr></thead>
            <tbody>{r.byPlan.map((b) => <tr key={b.plan} className="border-t border-line"><td className="py-2.5">{planById(b.plan).name}</td><td className="text-right tabular-nums">{b.monthly}</td><td className="text-right tabular-nums">{b.annually}</td></tr>)}</tbody>
          </table>
        </section>
        <section className="card p-6" aria-labelledby="months-h">
          <h2 id="months-h" className="text-lg font-bold">Net revenue by month</h2>
          <ul className="mt-4 flex flex-col gap-2.5">
            {r.months.map((m) => (
              <li key={m.month} className="grid grid-cols-[88px_1fr_88px] items-center gap-3 text-[15px]">
                <span className="text-muted">{monthName(m.month)}</span>
                <span className="h-3 rounded-full bg-line-2"><span className="block h-3 rounded-full bg-brand" style={{ width: `${Math.max(0, (m.net / maxNet) * 100)}%` }} /></span>
                <span className="text-right tabular-nums">{usd(m.net)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">Payments received minus refunds. Card checks for trials are left out.</p>
        </section>
      </div>

      <section className="card overflow-x-auto p-6" aria-labelledby="pay-h">
        <h2 id="pay-h" className="text-lg font-bold">Recent payments</h2>
        {r.payments.length === 0 ? <p className="mt-2 text-muted">No payments yet.</p> : (
          <table className="mt-3 w-full min-w-[720px] text-left text-[15px]">
            <thead className="text-sm text-muted"><tr><th className="py-2 font-semibold">Date</th><th className="font-semibold">Workspace</th><th className="font-semibold">What</th><th className="text-right font-semibold">Amount</th><th className="pl-4 font-semibold">Status</th></tr></thead>
            <tbody>
              {r.payments.map((p) => (
                <tr key={p.reference} className="border-t border-line">
                  <td className="py-2.5 tabular-nums">{p.paid_at.slice(0, 10)}</td>
                  <td>{p.workspace_name ?? "—"}</td>
                  <td>{p.kind === "card_check" ? "Trial card check" : p.kind === "refund" ? (p.note ?? "Refund") : `${planById(p.plan).name} · ${p.interval === "annually" ? "yearly" : "monthly"}`}</td>
                  <td className="text-right tabular-nums">{usd2(p.amount_cents)}</td>
                  <td className="pl-4">{p.status === "success" ? "Paid" : p.status === "refunded" ? "Refunded" : "Failed"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
