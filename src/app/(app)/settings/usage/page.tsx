import Link from "next/link";
import { requireWorkspace } from "@/lib/workspace";
import { shortDate } from "@/lib/format";
import { StatusPill } from "@/components/status";

export const metadata = { title: "Usage & costs" };

const KIND_LABEL: Record<string, string> = {
  draft_document: "Document drafts", extract_facts: "Fact extraction", extract_requirements: "Tender reading",
  import_boq: "BOQ imports", revise_section: "Section rewrites",
};
const usd = (n: number) => `$${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 4 : 2 })}`;

export default async function UsagePage() {
  const { supabase, ws } = await requireWorkspace();
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const month = monthStart.toISOString().slice(0, 10);
  const [{ data: jobs }, { data: use }, { data: recent }] = await Promise.all([
    supabase.from("ai_jobs").select("kind, status, tokens_in, tokens_out, cost_usd, latency_ms").eq("workspace_id", ws.id).gte("created_at", monthStart.toISOString()).limit(5000),
    supabase.from("usage").select("ai_credits_used").eq("workspace_id", ws.id).eq("month", month).maybeSingle(),
    supabase.from("ai_jobs").select("id, kind, status, cost_usd, latency_ms, error, message, created_at, document_id").eq("workspace_id", ws.id).order("created_at", { ascending: false }).limit(25),
  ]);
  const all = jobs ?? [];
  const totalCost = all.reduce((t, j) => t + Number(j.cost_usd), 0);
  const tokens = all.reduce((t, j) => t + j.tokens_in + j.tokens_out, 0);
  const failed = all.filter((j) => j.status === "failed").length;
  const byKind = Object.entries(all.reduce<Record<string, { n: number; cost: number; ms: number; done: number }>>((acc, j) => {
    const a = (acc[j.kind] ??= { n: 0, cost: 0, ms: 0, done: 0 });
    a.n++; a.cost += Number(j.cost_usd); if (j.status === "done") { a.done++; a.ms += j.latency_ms ?? 0; }
    return acc;
  }, {})).sort((a, b) => b[1].cost - a[1].cost);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header>
        <Link href="/settings" className="text-sm font-semibold text-brand">← Brand &amp; settings</Link>
        <h1 className="page-title mt-1">Usage &amp; costs</h1>
        <p className="mt-1 text-muted">This month, from {shortDate(monthStart)}. AI costs are estimates from token counts.</p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-4"><div className="text-sm text-muted">AI credits used</div><div className="font-display text-xl font-extrabold md:text-2xl">{use?.ai_credits_used ?? 0} / {ws.monthly_ai_credits}</div></div>
        <div className="card p-4"><div className="text-sm text-muted">AI tasks run</div><div className="font-display text-xl font-extrabold md:text-2xl">{all.length}</div></div>
        <div className="card p-4"><div className="text-sm text-muted">Estimated AI cost</div><div className="font-display text-xl font-extrabold md:text-2xl">{usd(totalCost)}</div></div>
        <div className="card p-4"><div className="text-sm text-muted">Failed tasks</div><div className={`font-display text-xl font-extrabold md:text-2xl ${failed ? "text-bad" : ""}`}>{failed}</div></div>
      </div>

      <section className="card overflow-x-auto" aria-labelledby="kind-h">
        <h2 id="kind-h" className="px-5 py-4 font-display text-lg font-bold">By type</h2>
        <table className="w-full min-w-[560px] text-[15px] tabular-nums">
          <thead><tr className="bg-[#fafbfd] text-left text-[13px] text-muted"><th className="px-5 py-2 font-semibold">Type</th><th className="px-2 text-right font-semibold">Runs</th><th className="px-2 text-right font-semibold">Avg. time</th><th className="px-2 text-right font-semibold">Cost</th><th className="px-5 text-right font-semibold">Cost per run</th></tr></thead>
          <tbody>
            {byKind.map(([k, v]) => (
              <tr key={k} className="border-t border-line-2">
                <td className="px-5 py-2.5">{KIND_LABEL[k] ?? k}</td><td className="px-2 text-right">{v.n}</td>
                <td className="px-2 text-right">{v.done ? `${Math.round(v.ms / v.done / 1000)}s` : "—"}</td>
                <td className="px-2 text-right">{usd(v.cost)}</td><td className="px-5 text-right">{usd(v.cost / v.n)}</td>
              </tr>
            ))}
            {!byKind.length && <tr><td colSpan={5} className="px-5 py-6 text-muted">No AI tasks this month yet.</td></tr>}
          </tbody>
        </table>
        <p className="px-5 py-3 text-sm text-muted">{tokens.toLocaleString("en")} tokens this month.</p>
      </section>

      <section className="card overflow-x-auto" aria-labelledby="recent-h">
        <h2 id="recent-h" className="px-5 py-4 font-display text-lg font-bold">Recent AI tasks</h2>
        <table className="w-full min-w-[640px] text-[15px]">
          <thead><tr className="bg-[#fafbfd] text-left text-[13px] text-muted"><th className="px-5 py-2 font-semibold">When</th><th className="px-2 font-semibold">Type</th><th className="px-2 font-semibold">Status</th><th className="px-2 text-right font-semibold">Time</th><th className="px-5 text-right font-semibold">Cost</th></tr></thead>
          <tbody>
            {(recent ?? []).map((j) => (
              <tr key={j.id} className="border-t border-line-2 align-top">
                <td className="px-5 py-2.5 text-muted">{shortDate(j.created_at)} {new Date(j.created_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</td>
                <td className="px-2 py-2.5">{j.document_id ? <Link className="hover:text-brand" href={`/documents/${j.document_id}`}>{KIND_LABEL[j.kind] ?? j.kind}</Link> : KIND_LABEL[j.kind] ?? j.kind}
                  {j.status === "failed" && j.error && <div className="text-sm text-bad">{j.error.slice(0, 160)}</div>}</td>
                <td className="px-2 py-2.5"><StatusPill status={j.status} /></td>
                <td className="px-2 py-2.5 text-right tabular-nums">{j.latency_ms ? `${Math.round(j.latency_ms / 1000)}s` : "—"}</td>
                <td className="px-5 py-2.5 text-right tabular-nums">{usd(Number(j.cost_usd))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
