import Link from "next/link";
import { requireWorkspace } from "@/lib/workspace";
import { compactMoney, DOC_KIND_LABEL, money } from "@/lib/format";
import { KIND_COLOR, StatusPill } from "@/components/status";

export const metadata = { title: "Dashboard" };

const CREATE = [
  { kind: "proposal", title: "Proposal", body: "Win a client with scope, timeline and price.", bg: "bg-brand-soft" },
  { kind: "quote", title: "Quote or invoice", body: "Line items, tax and terms, from your price list.", bg: "bg-money-soft" },
  { kind: "projection", title: "Financial projections", body: "3-year P&L, cash flow and break-even.", bg: "bg-fin-soft" },
  { kind: "business_plan", title: "Business plan or deck", body: "For banks, grants and investors.", bg: "bg-plan-soft" },
  { kind: "tender", title: "Bid or tender", body: "Technical and commercial envelopes.", bg: "bg-bid-soft" },
];

export default async function Dashboard() {
  const { supabase, ws, user } = await requireWorkspace();
  const [{ data: docs }, { data: openQuotes }, { data: overdue }, { count: factCount }, { count: pendingFacts }] = await Promise.all([
    supabase.from("documents").select("id, title, kind, status, totals, updated_at, clients(name)").eq("workspace_id", ws.id).order("updated_at", { ascending: false }).limit(8),
    supabase.from("documents").select("totals").eq("workspace_id", ws.id).eq("kind", "quote").in("status", ["sent", "viewed"]),
    supabase.from("documents").select("totals").eq("workspace_id", ws.id).eq("kind", "invoice").eq("status", "overdue"),
    supabase.from("facts").select("id", { count: "exact", head: true }).eq("workspace_id", ws.id).eq("status", "confirmed"),
    supabase.from("facts").select("id", { count: "exact", head: true }).eq("workspace_id", ws.id).eq("status", "pending"),
  ]);
  const sum = (rows: { totals: unknown }[] | null) => (rows ?? []).reduce((t, r) => t + Number((r.totals as { total?: number })?.total ?? 0), 0);
  const name = (user.user_metadata?.full_name as string | undefined)?.split(" ")[0];
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-7">
      <header>
        <p className="text-sm text-muted md:text-[15px]">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="page-title">{greet}{name ? `, ${name}` : ""}</h1>
      </header>

      <section aria-labelledby="create-h" className="flex flex-col gap-3.5">
        <h2 id="create-h" className="section-title">What do you want to create?</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-3.5 lg:grid-cols-5">
          {CREATE.map((c) => (
            <Link key={c.kind} href={`/documents/new?kind=${c.kind}`} className="card flex flex-col gap-2 p-4 hover:border-[#c7ccf5] md:gap-2.5 md:p-5">
              <span className={`h-9 w-9 rounded-xl md:h-11 md:w-11 ${c.bg}`} aria-hidden />
              <span className="text-[15px] font-bold leading-snug md:text-lg">{c.title}</span>
              <span className="hidden text-[15px] leading-snug text-muted sm:block">{c.body}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-start gap-5">
        <section aria-labelledby="recent-h" className="card min-w-0 flex-[999_1_520px] pt-5 pb-2">
          <div className="flex items-center justify-between px-5 pb-3">
            <h2 id="recent-h" className="section-title">Recent documents</h2>
            <Link href="/documents" className="text-[15px] font-semibold text-brand">View all</Link>
          </div>
          {docs?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[15px]">
                <thead><tr className="text-left text-[13px] text-muted"><th className="px-5 py-2 font-semibold">Document</th><th className="px-2 font-semibold">Client</th><th className="px-2 text-right font-semibold">Value</th><th className="px-5 font-semibold">Status</th></tr></thead>
                <tbody>
                  {docs.map((d) => (
                    <tr key={d.id} className="border-t border-line-2">
                      <td className="px-5 py-3.5">
                        <Link href={`/documents/${d.id}`} className="flex items-center gap-3">
                          <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: KIND_COLOR[d.kind] }} />
                          <span className="flex flex-col"><span className="font-semibold">{d.title}</span><span className="text-[13px] text-muted">{DOC_KIND_LABEL[d.kind]}</span></span>
                        </Link>
                      </td>
                      <td className="px-2">{(d.clients as unknown as { name: string } | null)?.name ?? "—"}</td>
                      <td className="px-2 text-right font-semibold tabular-nums">{(d.totals as { total?: number })?.total ? money((d.totals as { total: number }).total, ws.currency) : "—"}</td>
                      <td className="px-5"><StatusPill status={d.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="px-5 pb-5 text-muted">No documents yet. Start with your business profile, then create your first proposal.</p>}
        </section>

        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-5">
          <section aria-labelledby="money-h" className="flex flex-col gap-4 rounded-2xl bg-ink p-5 text-white">
            <h2 id="money-h" className="font-display text-lg font-bold">Money in motion</h2>
            <div><div className="text-sm text-[#b9bccb]">Quotes awaiting reply</div><div className="font-display text-xl font-extrabold md:text-2xl md:text-3xl">{money(sum(openQuotes), ws.currency)}</div></div>
            <div className="rounded-xl bg-[#1f2130] p-3"><div className="text-[13px] text-[#b9bccb]">Invoices overdue</div><div className="text-xl font-bold text-[#fdba74]">{compactMoney(sum(overdue), ws.currency)}</div></div>
          </section>
          <section aria-labelledby="prof-h" className="card flex flex-col gap-3 p-5">
            <h2 id="prof-h" className="font-display text-lg font-bold">Business profile</h2>
            <p className="text-[15px] leading-relaxed text-muted">
              The AI uses <strong className="text-ink">{factCount ?? 0} confirmed facts</strong>.
              {(pendingFacts ?? 0) > 0 && <> {pendingFacts} more are waiting for your review.</>}
              {(factCount ?? 0) < 10 && " Add past projects, certifications and terms so drafts need fewer edits."}
            </p>
            <Link href="/profile" className="btn-soft self-start">Open profile</Link>
          </section>
        </div>
      </div>
    </div>
  );
}
