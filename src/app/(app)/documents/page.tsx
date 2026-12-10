import Link from "next/link";
import { requireWorkspace } from "@/lib/workspace";
import { DOC_KIND_LABEL, money, shortDate } from "@/lib/format";
import { KIND_COLOR, StatusPill } from "@/components/status";

export const metadata = { title: "Documents" };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ kind?: string; view?: string }> }) {
  const { kind, view } = await searchParams;
  const followUp = view === "follow-up";
  const { supabase, ws } = await requireWorkspace();
  let q = supabase.from("documents").select("id, title, kind, status, number, totals, updated_at, clients(name)").eq("workspace_id", ws.id).order("updated_at", { ascending: false }).limit(200);
  if (kind && DOC_KIND_LABEL[kind]) q = q.eq("kind", kind);
  // Sent or viewed with no answer yet, and overdue invoices.
  if (followUp) q = q.in("kind", ["proposal", "quote", "invoice", "tender", "commercial_proposal"]).in("status", ["sent", "viewed", "overdue"]).order("updated_at", { ascending: true });
  const { data: docs } = await q;
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="page-title">Documents</h1>
        <Link href="/documents/new" className="btn-primary">+ New document</Link>
      </header>
      <nav aria-label="Filter by type" className="flex flex-wrap gap-2">
        <Link href="/documents" className={`btn-sm btn ${!kind && !followUp ? "bg-ink text-white" : "border border-line bg-white"}`}>All</Link>
        <Link href="/documents?view=follow-up" className={`btn-sm btn ${followUp ? "bg-ink text-white" : "border border-line bg-white"}`}>Needs follow-up</Link>
        {Object.entries(DOC_KIND_LABEL).map(([k, l]) => (
          <Link key={k} href={`/documents?kind=${k}`} className={`btn-sm btn ${kind === k ? "bg-ink text-white" : "border border-line bg-white"}`}>{l}</Link>
        ))}
      </nav>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-[15px]">
          <thead><tr className="bg-[#fafbfd] text-left text-[13px] text-muted"><th className="px-5 py-2.5 font-semibold">Document</th><th className="px-2 font-semibold">Client</th><th className="px-2 text-right font-semibold">Value</th><th className="px-2 font-semibold">Updated</th><th className="px-5 font-semibold">Status</th></tr></thead>
          <tbody>
            {(docs ?? []).map((d) => (
              <tr key={d.id} className="border-t border-line-2">
                <td className="px-5 py-3"><Link href={`/documents/${d.id}`} className="flex items-center gap-3"><span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: KIND_COLOR[d.kind] }} /><span><span className="font-semibold">{d.title}</span><span className="block text-[13px] text-muted">{DOC_KIND_LABEL[d.kind]}{d.number ? ` · ${d.number}` : ""}</span></span></Link></td>
                <td className="px-2">{(d.clients as unknown as { name: string } | null)?.name ?? "—"}</td>
                <td className="px-2 text-right font-semibold tabular-nums">{(d.totals as { total?: number })?.total ? money((d.totals as { total: number }).total, ws.currency) : "—"}</td>
                <td className="px-2 text-muted">{shortDate(d.updated_at)}</td>
                <td className="px-5"><StatusPill status={d.status} /></td>
              </tr>
            ))}
            {!docs?.length && <tr><td colSpan={5} className="px-5 py-8 text-muted">Nothing here yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
