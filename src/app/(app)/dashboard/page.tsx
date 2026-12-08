import Link from "next/link";
import { requireWorkspace } from "@/lib/workspace";
import { compactMoney, DOC_KIND_LABEL, money } from "@/lib/format";
import { KIND_COLOR, StatusPill } from "@/components/status";
import { AskBox } from "@/components/ask-box";
import { buildBriefing } from "@/lib/briefing";

export const metadata = { title: "Home" };

const CREATE = [
  { kind: "proposal", title: "Proposal" }, { kind: "quote", title: "Quote" }, { kind: "invoice", title: "Invoice" },
  { kind: "tender", title: "Tender" }, { kind: "projection", title: "Financial projection" }, { kind: "business_plan", title: "Business plan" },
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
  const briefing = await buildBriefing(supabase, ws);
  const sum = (rows: { totals: unknown }[] | null) => (rows ?? []).reduce((t, r) => t + Number((r.totals as { total?: number })?.total ?? 0), 0);
  const name = (user.user_metadata?.full_name as string | undefined)?.split(" ")[0];
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-7">
      <header className="relative overflow-hidden rounded-3xl bg-brand-ink px-5 py-6 text-white md:px-9 md:py-9">
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/brand/hero-bg.svg')] bg-cover bg-right opacity-25 md:opacity-50" />
        <div className="relative mx-auto flex max-w-3xl flex-col gap-4">
          <div>
            <p className="text-sm text-white/70 md:text-[15px]">{greet}{name ? `, ${name}` : ""} · {new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}</p>
            <h1 className="font-display text-[24px] font-extrabold leading-tight tracking-tight md:text-[32px]">What would you like DEARK AI to do for your business today?</h1>
          </div>
          <AskBox suggestions={briefing.suggestions} />
        </div>
      </header>

      <section aria-labelledby="brief-h" className="card flex flex-col gap-1 p-5 md:p-6">
        <h2 id="brief-h" className="section-title">Today&apos;s briefing</h2>
        {briefing.items.length ? (
          <ul className="mt-2 flex flex-col divide-y divide-line-2">
            {briefing.items.map((b, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <span aria-hidden="true" className={`h-2.5 w-2.5 flex-none rounded-full ${b.tone === "urgent" ? "bg-bad" : b.tone === "money" ? "bg-money" : "bg-brand"}`} />
                <span className="min-w-[220px] flex-1 text-[16px] leading-snug">{b.text}</span>
                <Link href={b.href} className="text-[15px] font-semibold text-brand">{b.action} →</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-muted">All clear — nothing is waiting on you. Ask for a proposal, research a client or set up a tender above.</p>
        )}
      </section>

      <nav aria-label="Start directly" className="flex flex-wrap items-center gap-2 text-[15px]">
        <span className="text-muted">Or start directly:</span>
        {CREATE.map((c) => (
          <Link key={c.kind} href={`/documents/new?kind=${c.kind}`} className="rounded-full border border-line bg-white px-3.5 py-1.5 font-semibold text-ink-2 hover:border-[#b3d1fb] hover:text-brand">{c.title}</Link>
        ))}
        <Link href="/research/new" className="rounded-full border border-line bg-white px-3.5 py-1.5 font-semibold text-ink-2 hover:border-[#b3d1fb] hover:text-brand">Research</Link>
      </nav>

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
          <section aria-labelledby="money-h" className="flex flex-col gap-4 rounded-2xl bg-[linear-gradient(160deg,#0066e6,#011d4d)] p-5 text-white">
            <h2 id="money-h" className="font-display text-lg font-bold">Money in motion</h2>
            <div><div className="text-sm text-white/75">Quotes awaiting reply</div><div className="font-display text-xl font-extrabold md:text-2xl md:text-3xl">{money(sum(openQuotes), ws.currency)}</div></div>
            <div className="rounded-xl bg-white/10 p-3"><div className="text-[13px] text-white/75">Invoices overdue</div><div className="text-xl font-bold text-[#fdba74]">{compactMoney(sum(overdue), ws.currency)}</div></div>
          </section>
          <section aria-labelledby="prof-h" className="card flex flex-col gap-3 p-5">
            <h2 id="prof-h" className="font-display text-lg font-bold">Business profile</h2>
            <p className="text-[15px] leading-relaxed text-muted">
              Drafts use <strong className="text-ink">{factCount ?? 0} confirmed facts</strong>.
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
