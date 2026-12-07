import Link from "next/link";
import { notFound } from "next/navigation";
import { requireWorkspace } from "@/lib/workspace";
import { DOC_KIND_LABEL, money, shortDate } from "@/lib/format";
import { StatusPill } from "@/components/status";
import { addContact, logActivity, updateClient } from "../../pipeline/actions";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, ws } = await requireWorkspace();
  const { data: client } = await supabase.from("clients").select("*").eq("id", id).eq("workspace_id", ws.id).maybeSingle();
  if (!client) notFound();
  const [{ data: contacts }, { data: deals }, { data: docs }, { data: acts }] = await Promise.all([
    supabase.from("contacts").select("*").eq("client_id", id).order("created_at"),
    supabase.from("deals").select("id, title, stage, value, probability").eq("client_id", id).order("updated_at", { ascending: false }),
    supabase.from("documents").select("id, title, kind, status, number, totals").eq("client_id", id).order("updated_at", { ascending: false }),
    supabase.from("activities").select("id, kind, summary, created_at").eq("client_id", id).order("created_at", { ascending: false }).limit(50),
  ]);
  const billed = (docs ?? []).filter((d) => d.kind === "invoice" && d.status === "paid").reduce((t, d) => t + Number((d.totals as { total?: number })?.total ?? 0), 0);

  return (
    <div className="mx-auto flex max-w-[1300px] flex-col gap-5">
      <Link href="/pipeline" className="text-[15px] font-semibold text-brand">← Pipeline</Link>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-extrabold md:text-2xl tracking-tight md:text-3xl">{client.name}</h1>
          <p className="text-muted">{[client.industry, client.address].filter(Boolean).join(" · ") || "Client"}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/research/new?kind=client&client=${client.id}&subject=${encodeURIComponent(client.name)}`} className="btn-secondary">Research this client</Link>
          <Link href={`/documents/new?client=${client.id}`} className="btn-primary">+ New document for this client</Link>
        </div>
      </header>

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4 lg:max-w-[340px]">
          <section className="card flex flex-col gap-3 p-5" aria-labelledby="ct-h">
            <h2 id="ct-h" className="font-display text-[17px] font-bold">Contacts</h2>
            {(contacts ?? []).map((c) => (
              <div key={c.id} className="flex flex-col"><span className="font-bold">{c.name}</span>
                <span className="text-sm text-muted">{[c.role, c.is_decision_maker ? "decision maker" : null].filter(Boolean).join(" · ")}</span>
                <span className="text-sm">{[c.phone, c.email].filter(Boolean).join(" · ")}</span></div>
            ))}
            <details className="rounded-xl border border-dashed border-[#b3d1fb] p-3">
              <summary className="cursor-pointer font-semibold text-brand-ink">+ Add contact</summary>
              <form action={addContact.bind(null, client.id)} className="mt-3 flex flex-col gap-2">
                <input name="name" className="input" placeholder="Name" required aria-label="Name" />
                <input name="role" className="input" placeholder="Role" aria-label="Role" />
                <input name="email" type="email" className="input" placeholder="Email" aria-label="Email" />
                <input name="phone" className="input" placeholder="Phone / WhatsApp" aria-label="Phone" />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="dm" className="h-5 w-5" />Decision maker</label>
                <button className="btn-primary btn-sm self-start">Save contact</button>
              </form>
            </details>
          </section>
          <section className="card flex flex-col gap-3 p-5" aria-labelledby="bd-h">
            <h2 id="bd-h" className="font-display text-[17px] font-bold">Billing details</h2>
            <form action={updateClient.bind(null, client.id)} className="flex flex-col gap-2 text-[15px]">
              <input name="name" defaultValue={client.name} className="input" aria-label="Company name" required />
              <input name="industry" defaultValue={client.industry ?? ""} className="input" placeholder="Industry" aria-label="Industry" />
              <input name="address" defaultValue={client.address ?? ""} className="input" placeholder="Address" aria-label="Address" />
              <input name="tin" defaultValue={client.tin ?? ""} className="input" placeholder="TIN" aria-label="TIN" />
              <input name="email" defaultValue={client.email ?? ""} className="input" placeholder="Billing email" aria-label="Billing email" />
              <input name="phone" defaultValue={client.phone ?? ""} className="input" placeholder="Phone" aria-label="Phone" />
              <button className="btn-secondary btn-sm self-start">Save</button>
            </form>
            <p className="text-sm text-muted">Lifetime paid: <strong className="text-ink">{money(billed, ws.currency)}</strong>. These details fill every quote and invoice.</p>
          </section>
        </div>

        <section className="card min-w-0 flex-[999_1_420px] p-5" aria-labelledby="tl-h">
          <h2 id="tl-h" className="mb-3 font-display text-[17px] font-bold">Activity</h2>
          <form action={logActivity.bind(null, client.id)} className="mb-4 flex flex-wrap gap-2">
            <select name="kind" className="input h-11 w-auto" aria-label="Activity type"><option value="call">Call</option><option value="meeting">Meeting</option><option value="note">Note</option></select>
            <input name="summary" className="input h-11 min-w-[200px] flex-1" placeholder="What happened?" aria-label="Summary" required />
            <button className="btn-secondary">Log</button>
          </form>
          <ol className="flex flex-col">
            {(acts ?? []).map((a) => (
              <li key={a.id} className="flex gap-3.5 pb-4">
                <span className="mt-1.5 h-3 w-3 flex-none rounded-full bg-brand" />
                <div><div className="font-semibold">{a.summary}</div><div className="text-sm text-muted">{shortDate(a.created_at)} · {a.kind}</div></div>
              </li>
            ))}
            {!acts?.length && <li className="text-muted">No activity yet.</li>}
          </ol>
        </section>

        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-4 lg:max-w-[340px]">
          <section className="card flex flex-col gap-3 p-5" aria-labelledby="dl-h">
            <h2 id="dl-h" className="font-display text-[17px] font-bold">Deals</h2>
            {(deals ?? []).map((d) => (
              <div key={d.id} className="rounded-xl border border-line p-3"><div className="font-bold">{d.title}</div><div className="text-sm text-muted">{d.stage} · {d.probability}% likely</div><div className="font-bold">{money(d.value, ws.currency)}</div></div>
            ))}
            {!deals?.length && <p className="text-muted">No deals yet.</p>}
          </section>
          <section className="card flex flex-col gap-2.5 p-5" aria-labelledby="dc-h">
            <h2 id="dc-h" className="font-display text-[17px] font-bold">Documents</h2>
            {(docs ?? []).map((d) => (
              <Link key={d.id} href={`/documents/${d.id}`} className="flex items-center justify-between gap-2 text-[15px] hover:text-brand">
                <span className="min-w-0 truncate">{d.number ? `${d.number} · ` : ""}{d.title} <span className="text-muted">({DOC_KIND_LABEL[d.kind]})</span></span><StatusPill status={d.status} />
              </Link>
            ))}
            {!docs?.length && <p className="text-muted">No documents yet.</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
