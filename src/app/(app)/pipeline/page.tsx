import Link from "next/link";
import { requireWorkspace } from "@/lib/workspace";
import { compactMoney, money } from "@/lib/format";
import { createClientRecord, createDeal, moveDeal } from "./actions";

export const metadata = { title: "Clients & deals" };

const STAGES = [["lead", "Lead"], ["qualified", "Qualified"], ["proposal", "Proposal / bid out"], ["negotiation", "Negotiation"], ["won", "Won"]] as const;

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  const { supabase, ws } = await requireWorkspace();
  let q = supabase.from("deals").select("id, title, value, stage, probability, next_step, kind, client_id, clients(name)").eq("workspace_id", ws.id).neq("stage", "lost").order("updated_at", { ascending: false });
  if (kind === "direct" || kind === "tender") q = q.eq("kind", kind);
  const [{ data: deals }, { data: clients }] = await Promise.all([q, supabase.from("clients").select("id, name").eq("workspace_id", ws.id).order("name")]);
  const open = (deals ?? []).filter((d) => d.stage !== "won");
  const pipeline = open.reduce((t, d) => t + Number(d.value), 0);
  const weighted = open.reduce((t, d) => t + Number(d.value) * d.probability / 100, 0);

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">Pipeline</h1>
          <p className="text-muted">Every deal links to its proposals, quotes and bids.</p>
        </div>
        <nav aria-label="Deal type" className="flex rounded-xl bg-[#e9ebf2] p-1">
          {[["", "All"], ["direct", "Direct sales"], ["tender", "Tenders"]].map(([k, l]) => (
            <Link key={k} href={k ? `/pipeline?kind=${k}` : "/pipeline"} aria-current={(kind ?? "") === k ? "page" : undefined}
              className={`flex min-h-10 items-center rounded-[9px] px-4 font-semibold ${(kind ?? "") === k ? "bg-white shadow-sm" : "text-[#3a3e4d]"}`}>{l}</Link>
          ))}
        </nav>
      </header>
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="card p-4"><div className="text-sm text-muted">Open pipeline</div><div className="font-display text-xl font-extrabold md:text-2xl">{compactMoney(pipeline, ws.currency)}</div></div>
        <div className="card p-4"><div className="text-sm text-muted">Weighted forecast</div><div className="font-display text-xl font-extrabold md:text-2xl">{compactMoney(weighted, ws.currency)}</div></div>
        <div className="card p-4"><div className="text-sm text-muted">Open deals</div><div className="font-display text-xl font-extrabold md:text-2xl">{open.length}</div></div>
        <div className="card p-4"><div className="text-sm text-muted">Clients</div><div className="font-display text-xl font-extrabold md:text-2xl">{clients?.length ?? 0}</div></div>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="grid min-w-[1060px] grid-cols-5 gap-3">
          {STAGES.map(([stage, label]) => {
            const list = (deals ?? []).filter((d) => d.stage === stage);
            return (
              <section key={stage} className="flex flex-col gap-2.5 rounded-2xl bg-[#eef0f5] p-2.5" aria-label={label}>
                <div className="flex items-baseline justify-between px-1.5 pt-1">
                  <h2 className="text-[15px] font-bold">{label} <span className="font-medium text-muted">{list.length}</span></h2>
                  <span className="text-[13px] font-semibold text-[#3a3e4d]">{compactMoney(list.reduce((t, d) => t + Number(d.value), 0), ws.currency)}</span>
                </div>
                {list.map((d) => (
                  <article key={d.id} className="flex flex-col gap-1.5 rounded-xl bg-white p-3 shadow-sm">
                    {d.client_id ? <Link href={`/clients/${d.client_id}`} className="text-[13px] text-muted hover:text-brand">{(d.clients as unknown as { name: string } | null)?.name}</Link> : <span className="text-[13px] text-muted">No client</span>}
                    <span className="text-[15px] font-bold leading-snug">{d.title}</span>
                    <span className="font-bold tabular-nums">{money(d.value, ws.currency)}</span>
                    {d.kind === "tender" && <span className="pill self-start bg-bid-soft text-bid-ink">Tender</span>}
                    {d.next_step && <span className="text-[13px] text-[#3a3e4d]">Next: {d.next_step}</span>}
                    <form action={moveDeal.bind(null, d.id)} className="flex gap-1.5">
                      <label className="sr-only" htmlFor={`st-${d.id}`}>Stage</label>
                      <select id={`st-${d.id}`} name="stage" defaultValue={d.stage} className="h-9 flex-1 rounded-lg border border-line px-2 text-sm">
                        {[...STAGES, ["lost", "Lost"]].map(([s, l]) => <option key={s} value={s}>{l}</option>)}
                      </select>
                      <button className="btn-secondary btn-sm">Move</button>
                    </form>
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <form action={createDeal} className="card flex flex-col gap-3 p-5">
          <h2 className="font-display text-lg font-bold">New deal</h2>
          <label className="label">Title<input name="title" className="input" required /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">Client
              <select name="client_id" className="input"><option value="">— None —</option>{(clients ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </label>
            <label className="label">Value ({ws.currency})<input name="value" type="number" min="0" className="input" /></label>
            <label className="label">Stage<select name="stage" className="input">{STAGES.map(([s, l]) => <option key={s} value={s}>{l}</option>)}</select></label>
            <label className="label">Type<select name="kind" className="input"><option value="direct">Direct sale</option><option value="tender">Tender</option></select></label>
          </div>
          <label className="label">Next step <span className="hint">Optional</span><input name="next_step" className="input" /></label>
          <button className="btn-primary self-start">Add deal</button>
        </form>
        <form action={createClientRecord} className="card flex flex-col gap-3 p-5">
          <h2 className="font-display text-lg font-bold">New client</h2>
          <label className="label">Company name<input name="name" className="input" required /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">Industry<input name="industry" className="input" /></label>
            <label className="label">Phone<input name="phone" className="input" /></label>
            <label className="label">Email<input name="email" type="email" className="input" /></label>
            <label className="label">Address<input name="address" className="input" /></label>
          </div>
          <button className="btn-primary self-start">Add client</button>
        </form>
      </div>
      {!!clients?.length && (
        <section className="card p-5">
          <h2 className="mb-3 font-display text-lg font-bold">All clients</h2>
          <ul className="flex flex-wrap gap-2">{clients.map((c) => <li key={c.id}><Link href={`/clients/${c.id}`} className="btn-secondary btn-sm">{c.name}</Link></li>)}</ul>
        </section>
      )}
    </div>
  );
}
