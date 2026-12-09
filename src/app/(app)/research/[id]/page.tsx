import Link from "next/link";
import { notFound } from "next/navigation";
import { requireWorkspace, canEdit } from "@/lib/workspace";
import type { ResearchContent } from "@/lib/jobs/research";
import { RESEARCH_KINDS, type ResearchKind } from "@/lib/research-kinds";
import { JobProgress } from "@/components/job-progress";
import { ResearchWatch } from "@/components/research-watch";
import { deleteResearch, refreshResearch } from "../actions";
import { ConfirmSubmit } from "@/components/confirm-submit";

export const metadata = { title: "Research" };

function Cites({ nums, sources }: { nums: number[]; sources: Map<number, { url: string; title: string }> }) {
  if (!nums.length) return <span className="ml-1 rounded bg-warn-soft px-1 text-xs font-semibold text-warn" title="No source given for this point">unsourced</span>;
  return (
    <sup className="ml-0.5 whitespace-nowrap">
      {nums.map((n) => {
        const s = sources.get(n);
        return s ? <a key={n} href={s.url} target="_blank" rel="noopener noreferrer nofollow" title={s.title} className="mx-px font-semibold text-brand hover:underline">[{n}]</a> : null;
      })}
    </sup>
  );
}

export default async function ResearchBriefPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> }) {
  const { id } = await params;
  const { notice } = await searchParams;
  const { supabase, ws, role } = await requireWorkspace();
  const { data: r } = await supabase.from("research_briefs").select("*, clients(id, name)").eq("id", id).eq("workspace_id", ws.id).maybeSingle();
  if (!r) notFound();
  const c = (r.content ?? {}) as ResearchContent;
  const sources = new Map((c.sources ?? []).map((s) => [s.n, s]));
  const working = r.status === "queued" || r.status === "running";
  const { data: job } = working
    ? await supabase.from("ai_jobs").select("id").eq("research_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  const client = r.clients as unknown as { id: string; name: string } | null;
  const editable = canEdit(role);
  const date = r.refreshed_at ? new Date(r.refreshed_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      {working && <ResearchWatch id={id} />}
      <header className="flex flex-col gap-2">
        <Link href="/research" className="text-sm font-semibold text-brand">← Research</Link>
        <h1 className="page-title">{r.title}</h1>
        <p className="text-muted">
          {RESEARCH_KINDS[r.kind as ResearchKind]?.label}{r.region ? ` · ${r.region}` : ""}{client ? <> · <Link href={`/clients/${client.id}`} className="text-brand">{client.name}</Link></> : null}
          {date ? ` · Researched ${date}` : ""}
        </p>
        {r.focus && <p className="text-[15px] text-muted">Focus: {r.focus}</p>}
      </header>

      {notice && <div role="status" className="rounded-2xl border border-[#f5d48a] bg-warn-soft p-4 text-warn">{notice}</div>}
      {working && job && <JobProgress jobId={job.id} />}
      {r.status === "failed" && (
        <div role="alert" className="rounded-2xl border border-[#f5c2c2] bg-bad-soft p-4 text-bad">
          This research didn&apos;t finish{r.error ? `: ${r.error}` : "."} {editable && <>Try again with <strong>Refresh</strong>.</>}
        </div>
      )}

      {c.summary && (
        <section className="card flex flex-col gap-3 p-6" aria-labelledby="sum-h">
          <h2 id="sum-h" className="section-title">Summary</h2>
          <p className="text-[17px] leading-relaxed">{c.summary}</p>
        </section>
      )}

      {(c.sections ?? []).map((s, i) => (
        <section key={i} className="card flex flex-col gap-3 p-6">
          <h2 className="section-title">{s.heading}</h2>
          {s.paragraphs.map((p, j) => <p key={j} className="leading-relaxed">{p.text}<Cites nums={p.sources} sources={sources} /></p>)}
        </section>
      ))}

      {!!c.implications?.length && (
        <section className="card flex flex-col gap-3 border-brand/30 bg-brand-soft/40 p-6" aria-labelledby="imp-h">
          <h2 id="imp-h" className="section-title">What this means for you</h2>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            {c.implications.map((p, i) => <li key={i} className="leading-relaxed">{p.text}{p.sources.length ? <Cites nums={p.sources} sources={sources} /> : null}</li>)}
          </ul>
        </section>
      )}

      {!!c.gaps?.length && (
        <section className="card flex flex-col gap-2 p-6">
          <h2 className="section-title">Couldn&apos;t confirm</h2>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-muted">{c.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul>
        </section>
      )}

      {!!c.sources?.length && (
        <section className="card flex flex-col gap-3 p-6" aria-labelledby="src-h">
          <h2 id="src-h" className="section-title">Sources</h2>
          <ol className="flex flex-col gap-2">
            {c.sources.map((s) => (
              <li key={s.n} className="flex gap-2 text-[15px]">
                <span className="w-7 flex-none text-right font-semibold text-muted">{s.n}.</span>
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 break-words text-brand hover:underline">{s.title}<span className="block text-sm text-muted">{s.url.replace(/^https?:\/\//, "").slice(0, 90)}</span></a>
              </li>
            ))}
          </ol>
          <p className="hint">Findings come from public web pages as of the research date. Check anything you will rely on in a contract.</p>
        </section>
      )}

      {editable && !working && (
        <div className="flex flex-wrap gap-3">
          {r.status === "done" && <Link href={`/documents/new?kind=proposal&research=${id}${client ? `&client=${client.id}` : ""}`} className="btn-primary">Use in a proposal</Link>}
          <form action={async () => { "use server"; await refreshResearch(id); }}><button className="btn-secondary">Refresh (3 credits)</button></form>
          <form action={async () => { "use server"; await deleteResearch(id); }}><ConfirmSubmit label="Delete" className="btn border border-line text-bad" question="Delete this research brief?" confirmLabel="Yes, delete" /></form>
        </div>
      )}
    </div>
  );
}
