import Link from "next/link";
import { notFound } from "next/navigation";
import { requireWorkspace, canEdit } from "@/lib/workspace";
import { DOC_KIND_LABEL, money, compactMoney, shortDate } from "@/lib/format";
import { StatusPill } from "@/components/status";
import { ContentEditor, type Section } from "@/components/content-editor";
import { LinesEditor } from "@/components/lines-editor";
import { NoahEditBar } from "@/components/noah-edit-bar";
import { DEFAULT_COST_SETTINGS } from "@/lib/calc/costing";
import { DraftProgress } from "@/components/draft-progress";
import { SendPanel } from "@/components/send-panel";
import { ShareButtons } from "@/components/share-buttons";
import { QualityPanel } from "@/components/quality-panel";
import { qualityFor } from "@/lib/quality/load";
import { Uploader } from "@/components/uploader";
import { countGaps, findPrices, sectionsText } from "@/lib/export/render";
import { ProjectionView } from "@/components/projection-view";
import { tenderSum } from "@/lib/calc/totals";
import { addRequirement, convertDocument, deleteDocument, newRevision, regenerate, saveTender, setDocumentFields, updateRequirement } from "../actions";
import { ConfirmSubmit } from "@/components/confirm-submit";

export default async function DocumentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; notice?: string }> }) {
  const { id } = await params;
  const { tab, notice } = await searchParams;
  const { supabase, ws, role } = await requireWorkspace();
  const { data: doc } = await supabase.from("documents").select("*, clients(id, name, email)").eq("id", id).eq("workspace_id", ws.id).maybeSingle();
  if (!doc) notFound();
  const editable = canEdit(role);
  const client = doc.clients as unknown as { id: string; name: string; email: string | null } | null;
  const [{ data: lines }, { data: catalog }, { data: facts }, { data: clients }] = await Promise.all([
    supabase.from("line_items").select("*").eq("document_id", id).order("position"),
    supabase.from("catalog_items").select("id, name, description, unit, price, taxable").eq("workspace_id", ws.id).eq("active", true).order("name"),
    supabase.from("facts").select("id, text").eq("workspace_id", ws.id).eq("status", "confirmed").limit(500),
    supabase.from("clients").select("id, name").eq("workspace_id", ws.id).order("name"),
  ]);
  const factNames = Object.fromEntries((facts ?? []).map((f) => [f.id, f.text.slice(0, 80)]));
  const sections = ((doc.content as { sections?: Section[] })?.sections ?? []) as Section[];
  const gaps = countGaps(doc.content);
  const hasText = ["proposal", "business_plan", "pitch_deck", "tender", "company_profile", "commercial_proposal"].includes(doc.kind);
  const priced = doc.kind === "quote" || doc.kind === "invoice" || doc.kind === "commercial_proposal";
  const generating = doc.status === "generating";
  const { data: lastJob } = await supabase.from("ai_jobs").select("status, error").eq("document_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  // The score is advisory: if it fails, show the document without it rather than an error page.
  const quality = generating ? null : await qualityFor(supabase, ws, id).catch((e) => { console.error("quality check failed", id, e); return null; });
  // Internal costing: editors only, quotes and invoices only. Matched to lines by description, then position.
  const costing = editable && priced
    ? await supabase.from("quote_costing").select("settings, lines").eq("document_id", id).maybeSingle().then(({ data }) => {
        const saved = ((data?.lines ?? []) as { description: string; purchase: number; other: number }[]);
        const used = new Set<number>();
        const aligned = (lines ?? []).map((l, i) => {
          let k = saved.findIndex((c, j) => !used.has(j) && c.description === l.description);
          if (k < 0 && saved[i] && !used.has(i)) k = i;
          if (k < 0) return { purchase: 0, other: 0 };
          used.add(k); return { purchase: Number(saved[k].purchase) || 0, other: Number(saved[k].other) || 0 };
        });
        return { settings: { ...DEFAULT_COST_SETTINGS, ...((data?.settings ?? {}) as object) }, lines: aligned };
      })
    : undefined;

  return (
    <div className="mx-auto flex max-w-[1360px] flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href="/documents" className="text-sm font-semibold text-brand">← Documents</Link>
          <h1 className="mt-1 font-display text-[22px] font-extrabold leading-tight tracking-tight md:text-[28px]">{doc.title}</h1>
          <p className="text-[15px] text-muted">{DOC_KIND_LABEL[doc.kind]}{doc.number ? ` · ${doc.number}` : ""}{doc.revision ? ` Rev ${doc.revision}` : ""}{client ? <> · <Link className="hover:text-brand" href={`/clients/${client.id}`}>{client.name}</Link></> : ""} · Updated {shortDate(doc.updated_at)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={doc.status} />
          {editable && (doc.kind === "proposal") && <form action={convertDocument.bind(null, id, "quote")}><button className="btn-secondary">Make quote from this</button></form>}
          {editable && doc.kind === "quote" && ["sent", "viewed", "declined", "accepted"].includes(doc.status) && <form action={newRevision.bind(null, id)}><button className="btn-secondary">New revision</button></form>}
          {editable && doc.kind === "quote" && <Link href={`/documents/new?kind=commercial_proposal&quote=${id}${client ? `&client=${client.id}` : ""}&title=${encodeURIComponent(doc.title)}`} className="btn-secondary">Make commercial proposal</Link>}
          {editable && doc.kind === "quote" && <form action={convertDocument.bind(null, id, "invoice")}><button className="btn-secondary">Convert to invoice</button></form>}
          {editable && hasText && !generating && doc.kind !== "tender" && <form action={async () => { "use server"; await regenerate(id); }}><button className="btn-secondary">Regenerate</button></form>}
        </div>
      </header>

      {notice && <div role="alert" className="rounded-xl bg-warn-soft px-4 py-3 text-warn">{notice.slice(0, 200)} Your brief is saved — use Regenerate when you&apos;re ready.</div>}
      {generating && <DraftProgress docId={id} />}
      {lastJob?.status === "failed" && !generating && sections.length === 0 && (
        <div role="alert" className="rounded-xl bg-bad-soft px-4 py-3 text-bad">The draft could not be generated: {lastJob.error?.slice(0, 200)}. Your brief is saved — try Regenerate.</div>
      )}

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_640px] flex-col gap-5">
          {editable && !generating && ["proposal", "business_plan", "pitch_deck", "company_profile", "commercial_proposal", "quote", "invoice"].includes(doc.kind) && <NoahEditBar docId={id} kind={doc.kind} />}
          {(doc.kind === "proposal" || doc.kind === "business_plan" || doc.kind === "pitch_deck" || doc.kind === "company_profile" || doc.kind === "commercial_proposal") && !(generating && sections.length === 0) && (
            <ContentEditor key={`${doc.updated_at}`} docId={id} initial={sections} readOnly={!editable || generating} serif={doc.kind !== "pitch_deck"} factNames={factNames} />
          )}
          {doc.kind === "business_plan" && doc.brief?.projectionId && <p className="text-sm text-muted">Financial tables come from the linked <Link className="text-brand" href={`/documents/${doc.brief.projectionId}`}>projection</Link> and appear in the export.</p>}

          {doc.kind === "commercial_proposal" && <h2 className="mt-2 font-display text-xl font-bold">Price schedule</h2>}
          {priced && (
            <LinesEditor key={`${doc.updated_at}`} docId={id} mode="quote" initial={(lines ?? []).map(toRow)} catalog={(catalog ?? []).map((c) => ({ ...c, price: Number(c.price) }))}
              vatRate={Number(ws.vat_rate)} taxLabel={ws.tax_label} currency={doc.currency} discountPct={Number(doc.discount_pct)} terms={doc.terms} dueDate={doc.due_date} readOnly={!editable}
              extras={doc.kind === "quote" || doc.kind === "commercial_proposal" ? { incoterm: doc.incoterm ?? null, delivery_place: doc.delivery_place ?? null, lead_time: doc.lead_time ?? null, warranty: doc.warranty ?? null } : undefined}
              costing={costing} />
          )}

          {doc.kind === "projection" && <ProjectionView docId={id} editable={editable} currency={doc.currency}
            saved={await supabase.from("financial_models").select("assumptions, scenario").eq("document_id", id).maybeSingle().then(({ data }) => data)} />}

          {doc.kind === "tender" && (
            <TenderView docId={id} wsId={ws.id} tab={tab === "commercial" ? "commercial" : "technical"} editable={editable} sections={sections} factNames={factNames}
              lines={(lines ?? []).map(toRow)} generating={generating} content={doc.content} currency={doc.currency} />
          )}
        </div>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4 lg:max-w-[380px]">
          {quality && <QualityPanel q={quality} />}
          <section className="card flex flex-col gap-3 p-5" aria-labelledby="exp-h">
            <h2 id="exp-h" className="font-display text-lg font-bold">Export</h2>
            {editable && (
              <form action={setDocumentFields.bind(null, id)} className="flex flex-col gap-2">
                <label className="label">Template
                  <select name="template" defaultValue={doc.template} className="input"><option value="modern">Modern — colour header band</option><option value="classic">Classic — serif, formal tenders</option><option value="minimal">Minimal — white space, thin rules</option><option value="bold">Bold — big cover, strong colour</option></select>
                </label>
                {ws.logo_path ? (
                  <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
                    <input type="hidden" name="logo_choice" value="1" />
                    <input type="checkbox" name="show_logo" defaultChecked={doc.show_logo !== false} className="size-5 accent-brand" />
                    Show company logo
                  </label>
                ) : (
                  <p className="hint">No company logo yet. <a href="/settings" className="font-semibold text-brand">Add one in Settings</a></p>
                )}
                {ws.letterhead_path && (
                  <label className="flex min-h-11 items-center gap-3 text-[15px] font-semibold">
                    <input type="hidden" name="letterhead_choice" value="1" />
                    <input type="checkbox" name="use_letterhead" defaultChecked={doc.use_letterhead !== false} className="size-5 accent-brand" />
                    Print on our letterhead
                  </label>
                )}
                {doc.kind !== "projection" && (
                  <label className="label">Client
                    <select name="client_id" defaultValue={client?.id ?? ""} className="input"><option value="">— None —</option>{(clients ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  </label>
                )}
                <button className="btn-secondary btn-sm self-start">Apply</button>
              </form>
            )}
            <div className="flex flex-wrap gap-2">
              {doc.kind === "tender" ? (
                <>
                  <a className="btn-soft btn-sm" href={`/documents/${id}/export?format=pdf&envelope=technical`}>Technical PDF</a>
                  <a className="btn-soft btn-sm" href={`/documents/${id}/export?format=pdf&envelope=commercial`}>Commercial PDF</a>
                  <a className="btn-secondary btn-sm" href={`/documents/${id}/export?format=boq`}>BOQ Excel</a>
                </>
              ) : (
                <>
                  <a className="btn-soft btn-sm" href={`/documents/${id}/export?format=pdf`}>PDF</a>
                  <a className="btn-secondary btn-sm" href={`/documents/${id}/export?format=doc`}>Word</a>
                  <a className="btn-secondary btn-sm" href={`/documents/${id}/export?format=html`} target="_blank" rel="noreferrer">Preview</a>
                  {(doc.kind === "projection" || (doc.kind === "business_plan" && doc.brief?.projectionId)) && <a className="btn-secondary btn-sm" href={`/documents/${id}/export?format=xlsx`}>Excel model</a>}
                  {doc.kind === "business_plan" && !generating && <a className="btn-soft btn-sm" href={`/documents/${id}/export?format=package`} title="The plan, its financial model in Excel and a one-page summary">Full package (ZIP)</a>}
                </>
              )}
              {doc.kind !== "tender" && !generating && (
                <ShareButtons
                  pdfUrl={`/documents/${id}/export?format=pdf`}
                  fileName={`${doc.number ?? ""} ${doc.title}`.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 80) || "document"}
                  title={doc.title}
                  link={doc.kind !== "projection" && doc.share_token && process.env.APP_URL ? `${process.env.APP_URL}/d/${doc.share_token}` : null}
                />
              )}
            </div>
          </section>

          {editable && doc.kind !== "projection" && doc.kind !== "tender" && (
            <SendPanel docId={id} gaps={gaps} blockers={quality?.criticals.map((c) => c.text) ?? []} defaultTo={client?.email ?? ""}
              defaultMessage={`Dear ${client?.name ?? "Sir/Madam"},\n\nPlease find our ${DOC_KIND_LABEL[doc.kind].toLowerCase()} “${doc.title}”${doc.number ? ` (${doc.number})` : ""}. You can read it, download it and accept it online from the link below.\n\nKind regards,\n${ws.name}`} />
          )}

          {editable && (
            <section className="card flex flex-col gap-3 p-5">
              <form action={setDocumentFields.bind(null, id)} className="flex items-end gap-2">
                <label className="label flex-1">Status
                  <select name="status" defaultValue={doc.status} className="input">{["draft", "in_review", "sent", "viewed", "accepted", "declined", "paid", "overdue", "submitted"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select>
                </label>
                <button className="btn-secondary">Set</button>
              </form>
              <form action={deleteDocument.bind(null, id)}><ConfirmSubmit label="Delete document" question="Delete this document for good? This can't be undone." confirmLabel="Yes, delete" /></form>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Whole days from now until a date (server-rendered, so evaluated once per request). */
function daysUntil(d: string) {
  return Math.ceil((new Date(d).getTime() - new Date().getTime()) / 864e5);
}

function toRow(l: Record<string, unknown>) {
  return {
    section: (l.section as string) ?? null, ref_no: (l.ref_no as string) ?? null, description: String(l.description ?? ""), note: (l.note as string) ?? null,
    unit: String(l.unit ?? "each"), qty: Number(l.qty), unit_price: Number(l.unit_price), unit_price_usd: Number(l.unit_price_usd ?? 0),
    taxable: l.taxable !== false, catalog_item_id: (l.catalog_item_id as string) ?? null,
  };
}

// ───────────────────────── Projection ─────────────────────────
// ───────────────────────── Tender ─────────────────────────
async function TenderView({ docId, wsId, tab, editable, sections, factNames, lines, generating, content, currency }: {
  docId: string; wsId: string; tab: "technical" | "commercial"; editable: boolean; sections: Section[]; factNames: Record<string, string>;
  lines: ReturnType<typeof toRow>[]; generating: boolean; content: unknown; currency: string;
}) {
  const { supabase } = await requireWorkspace();
  const [{ data: t }, { data: reqs }] = await Promise.all([
    supabase.from("tenders").select("*").eq("document_id", docId).maybeSingle(),
    supabase.from("requirements").select("*").eq("document_id", docId).order("created_at"),
  ]);
  const tech = (reqs ?? []).filter((r) => r.envelope === "technical");
  const com = (reqs ?? []).filter((r) => r.envelope === "commercial");
  const met = (list: typeof tech) => (list.length ? Math.round((list.filter((r) => r.status === "met" || r.status === "not_applicable").length / list.length) * 100) : 0);
  const prices = findPrices(sectionsText(content as { sections?: Section[] }));
  const sum = tenderSum(lines, Number(t?.fx_rate ?? 1));
  const showUsd = currency !== "USD";
  const days = t?.closing_at ? daysUntil(t.closing_at) : null;
  const matrix = tab === "technical" ? tech : com;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        {t?.closing_at && <span className={`pill ${days !== null && days <= 7 ? "bg-bad-soft text-bad" : "bg-bid-soft text-bid-ink"}`}>Closes {shortDate(t.closing_at)}{days !== null ? ` · ${days} day${days === 1 ? "" : "s"}` : ""}</span>}
        <nav aria-label="Envelope" className="flex rounded-xl bg-[#e9ebf2] p-1">
          <Link href={`/documents/${docId}`} aria-current={tab === "technical" ? "page" : undefined} className={`flex min-h-11 items-center gap-2 rounded-[9px] px-4 font-semibold ${tab === "technical" ? "bg-white shadow-sm" : "text-ink-2"}`}>Technical envelope <span className="pill bg-bid-soft text-bid-ink">{met(tech)}%</span></Link>
          <Link href={`/documents/${docId}?tab=commercial`} aria-current={tab === "commercial" ? "page" : undefined} className={`flex min-h-11 items-center gap-2 rounded-[9px] px-4 font-semibold ${tab === "commercial" ? "bg-white shadow-sm" : "text-ink-2"}`}>Commercial envelope <span className="pill bg-warn-soft text-warn">{met(com)}%</span></Link>
        </nav>
      </div>

      {editable && tab === "technical" && (
        <Uploader workspaceId={wsId} purpose="requirements" documentId={docId} title="Upload the tender documents"
          body="ITT, scope of work and addenda (PDF or Word). Every requirement is read into the compliance matrix below." button="Upload tender documents" />
      )}

      <section className="card overflow-hidden" aria-labelledby="cm-h">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
          <h2 id="cm-h" className="font-display text-lg font-bold">Compliance matrix · {tab}</h2>
          <span className="text-sm text-muted">{matrix.length} requirements · check every line against the tender document</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-[15px]">
            <thead><tr className="bg-[#fafbfd] text-left text-[13px] text-muted"><th className="w-16 px-5 py-2 font-semibold">Clause</th><th className="px-2 font-semibold">Requirement</th><th className="w-[38%] px-2 font-semibold">Our response</th><th className="w-44 px-5 font-semibold">Status</th></tr></thead>
            <tbody>
              {matrix.map((r) => (
                <tr key={r.id} className="border-t border-line-2 align-top">
                  <td className="px-5 py-3 font-semibold text-[#3a3e4d]">{r.clause ?? "—"}</td>
                  <td className="px-2 py-3 leading-snug">{r.text}{r.source_page && <span className="block text-xs text-muted">Page {r.source_page}{r.mandatory ? " · mandatory" : ""}</span>}</td>
                  <td className="px-2 py-3" colSpan={2}>
                    <form action={updateRequirement.bind(null, r.id, docId)} className="flex gap-2">
                      <input name="response" defaultValue={r.response ?? ""} placeholder="Where we answer it, e.g. Section 3 · Methodology" className="h-10 flex-1 rounded-lg border border-[#d5d9e4] px-2 text-sm" aria-label="Our response" disabled={!editable} />
                      <select name="status" defaultValue={r.status} className="h-10 rounded-lg border border-[#d5d9e4] px-2 text-sm" aria-label="Status" disabled={!editable}>
                        <option value="gap">Gap</option><option value="in_review">In review</option><option value="met">Met</option><option value="not_applicable">N/A</option>
                      </select>
                      {editable && <button className="btn-secondary btn-sm">Save</button>}
                    </form>
                  </td>
                </tr>
              ))}
              {!matrix.length && <tr><td colSpan={4} className="px-5 py-6 text-muted">{tab === "technical" ? "Upload the tender documents to fill this in." : "Commercial requirements (bonds, validity, pricing format) appear here after upload."}</td></tr>}
            </tbody>
          </table>
        </div>
        {editable && (
          <form action={addRequirement.bind(null, docId)} className="flex flex-wrap gap-2 border-t border-line-2 px-5 py-3">
            <input type="hidden" name="envelope" value={tab} />
            <input name="clause" placeholder="Clause" className="h-10 w-24 rounded-lg border border-[#d5d9e4] px-2 text-sm" aria-label="Clause" />
            <input name="text" placeholder="Add a requirement by hand" className="h-10 min-w-[240px] flex-1 rounded-lg border border-[#d5d9e4] px-2 text-sm" aria-label="Requirement" required />
            <button className="btn-secondary btn-sm">Add</button>
          </form>
        )}
      </section>

      {tab === "technical" ? (
        <>
          <section className={`card flex flex-wrap items-center justify-between gap-3 p-5 ${prices.length ? "border-[#f5c2c2] bg-bad-soft" : ""}`}>
            <div>
              <h2 className="font-display text-lg font-bold">Envelope guard</h2>
              <p className="text-[15px]">{prices.length ? <>Prices found in the technical envelope: <strong>{prices.slice(0, 4).join(", ")}</strong>. Remove them — export is blocked until you do.</> : "No prices found in the technical envelope."}</p>
            </div>
            {editable && !generating && (
              <form action={async () => { "use server"; await regenerate(docId); }}>
                <button className="btn-primary" disabled={!tech.length}>{sections.length ? "Redraft technical proposal" : "Draft technical proposal"}</button>
              </form>
            )}
          </section>
          {editable && !generating && sections.length > 0 && <NoahEditBar docId={docId} kind="tender" />}
          {(sections.length > 0 || generating) && <ContentEditor key={`${sections.length}-${generating}-${JSON.stringify(sections).length}`} docId={docId} initial={sections} readOnly={!editable || generating} factNames={factNames} />}
        </>
      ) : (
        <>
          <form action={saveTender.bind(null, docId)} className="card grid grid-cols-2 gap-3 p-5 md:grid-cols-5">
            <label className="label">Reference<input name="reference" defaultValue={t?.reference ?? ""} className="input" disabled={!editable} /></label>
            <label className="label">Issuer<input name="issuer" defaultValue={t?.issuer ?? ""} className="input" disabled={!editable} /></label>
            <label className="label">{currency} per USD<input name="fx_rate" type="number" step="any" defaultValue={Number(t?.fx_rate ?? 1)} className="input" disabled={!editable} /></label>
            <label className="label">Min. local content %<input name="min_lc" type="number" step="any" defaultValue={t?.min_local_content_pct ?? ""} className="input" disabled={!editable} /></label>
            {editable && <div className="flex items-end"><button className="btn-secondary w-full">Save</button></div>}
            <input type="hidden" name="closing_at" value={t?.closing_at ? new Date(t.closing_at).toISOString().slice(0, 16) : ""} />
          </form>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="card p-4"><div className="text-sm text-muted">Tender sum{showUsd ? ` (${currency} equiv.)` : ""}</div><div className="font-display text-xl font-extrabold md:text-2xl">{compactMoney(sum.localEquivalent, currency)}</div></div>
            <div className="card p-4"><div className="text-sm text-muted">{showUsd ? "USD part" : "Currency"}</div><div className="font-display text-xl font-extrabold md:text-2xl">{showUsd ? money(sum.usd, "USD") : currency}</div></div>
            <div className="card p-4"><div className="text-sm text-muted">Lines priced</div><div className="font-display text-xl font-extrabold md:text-2xl">{lines.filter((l) => l.unit_price > 0 || l.unit_price_usd > 0).length} / {lines.length}</div></div>
          </div>
          {editable && <Uploader workspaceId={wsId} purpose="boq" documentId={docId} title="Import the client's BOQ" body="Upload their BOQ template (.xlsx). Lines are read in their own order and numbering, ready to price." button="Upload BOQ" />}
          <LinesEditor key={lines.length} docId={docId} mode="tender" initial={lines} catalog={[]} vatRate={0} currency={currency} discountPct={0} terms={null} dueDate={null} fxRate={Number(t?.fx_rate ?? 1)} readOnly={!editable} />
        </>
      )}
    </div>
  );
}
