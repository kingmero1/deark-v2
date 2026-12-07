import Link from "next/link";
import { requireWorkspace } from "@/lib/workspace";
import { RESEARCH_KINDS, type ResearchKind } from "@/lib/research-kinds";

export const metadata = { title: "Research" };

const STATUS: Record<string, [string, string]> = {
  queued: ["Queued", "bg-[#eef1f6] text-ink-2"], running: ["Researching", "bg-brand-soft text-brand-ink"],
  done: ["Ready", "bg-money-soft text-money-ink"], failed: ["Failed", "bg-bad-soft text-bad"],
};

export default async function ResearchPage() {
  const { supabase, ws } = await requireWorkspace();
  const { data: briefs } = await supabase.from("research_briefs")
    .select("id, kind, title, status, refreshed_at, created_at, content, clients(name)")
    .eq("workspace_id", ws.id).order("created_at", { ascending: false }).limit(100);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Research</h1>
          <p className="mt-1 text-[17px] text-muted">Clients, markets, competitors and tenders, researched on the web with a source for every finding.</p>
        </div>
        <Link href="/research/new" className="btn-primary">+ New research</Link>
      </header>

      {!briefs?.length ? (
        <section className="card flex flex-col items-start gap-3 p-8">
          <h2 className="section-title">Start with your next client or tender</h2>
          <p className="max-w-2xl text-muted">Research a prospect before you pitch, size up a market, see who else is bidding, or get the background on a tender. Every brief lists its sources and you can use it in any proposal or tender.</p>
          <Link href="/research/new" className="btn-primary">Research something</Link>
        </section>
      ) : (
        <ul className="card divide-y divide-line-2 p-0">
          {briefs.map((b) => {
            const [label, cls] = STATUS[b.status] ?? STATUS.queued;
            const n = ((b.content as { sources?: unknown[] })?.sources ?? []).length;
            const client = (b.clients as unknown as { name: string } | null)?.name;
            return (
              <li key={b.id}>
                <Link href={`/research/${b.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-canvas">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{b.title}</span>
                    <span className="block text-sm text-muted">
                      {RESEARCH_KINDS[b.kind as ResearchKind]?.label ?? b.kind}{client ? ` · ${client}` : ""}
                      {b.status === "done" ? ` · ${n} source${n === 1 ? "" : "s"} · ${new Date(b.refreshed_at ?? b.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}
                    </span>
                  </span>
                  <span className={`pill ${cls}`}>{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
