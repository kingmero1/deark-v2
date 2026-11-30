"use client";
import { useState, useTransition } from "react";
import { reviseSection, saveContent } from "@/app/(app)/documents/actions";
import { cleanSection } from "@/lib/ai/cleanup";

type Para = { text: string; sources: string[] };
export type Section = { id: string; heading: string; paragraphs: Para[]; bullets: Para[]; gaps: string[] };

function Highlighted({ text }: { text: string }) {
  const parts = text.split(/(\[needs info[^\]]*\])/gi);
  return <>{parts.map((p, i) => (/^\[needs info/i.test(p) ? <mark key={i} className="needs-info">{p}</mark> : <span key={i}>{p}</span>))}</>;
}

export function ContentEditor({ docId, initial, readOnly, serif = true, factNames }: {
  docId: string; initial: Section[]; readOnly?: boolean; serif?: boolean; factNames: Record<string, string>;
}) {
  const [sections, setSections] = useState<Section[]>(initial.map((s) => cleanSection({ ...s, bullets: s.bullets ?? [], gaps: s.gaps ?? [] })));
  const [editing, setEditing] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const gaps = sections.reduce((t, s) => t + [...s.paragraphs, ...s.bullets].filter((p) => /\[needs info/i.test(p.text)).length, 0);

  const update = (sid: string, fn: (s: Section) => Section) => { setSections((all) => all.map((s) => (s.id === sid ? fn(s) : s))); setDirty(true); };
  const save = () => start(async () => { await saveContent(docId, JSON.stringify({ sections })); setDirty(false); setMsg("Saved"); setTimeout(() => setMsg(null), 2000); });
  const revise = (sid: string, instruction: string) => {
    if (dirty) { setMsg("Save your edits first."); return; }
    setBusy(sid);
    start(async () => {
      try { const s = await reviseSection(docId, sid, instruction); setSections((all) => all.map((x) => (x.id === sid ? { ...x, ...s } : x))); }
      catch (e) { setMsg(e instanceof Error ? e.message : "Something went wrong. Please try again."); }
      finally { setBusy(null); }
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {!readOnly && (
        <div className="sticky top-[68px] z-10 flex flex-wrap md:top-0 items-center justify-between gap-3 rounded-xl border border-line bg-white/95 px-4 py-2.5 backdrop-blur">
          <span className="text-[15px]">{gaps > 0 ? <><mark className="needs-info">{gaps} gap{gaps === 1 ? "" : "s"}</mark> to fill before sending</> : <span className="font-semibold text-money-ink">No gaps — ready to review</span>}</span>
          <div className="flex items-center gap-3">{msg && <span role="status" className="text-sm text-muted">{msg}</span>}
            <button type="button" onClick={save} disabled={!dirty || pending} className="btn-primary btn-sm">{pending && !busy ? "Saving…" : dirty ? "Save changes" : "Saved"}</button></div>
        </div>
      )}
      <article className={`rounded-md bg-white px-4 py-6 shadow-[0_1px_3px_rgba(18,19,26,.08),0_8px_24px_rgba(18,19,26,.06)] sm:px-8 md:px-14 md:py-10 ${serif ? "font-serif" : ""} text-[16px] leading-[1.6] md:text-[18px] md:leading-[1.65]`}>
        {sections.length === 0 && <p className="font-sans text-muted">No content yet.</p>}
        {sections.map((s) => (
          <section key={s.id} id={`sec-${s.id}`} className="group mb-8 scroll-mt-20">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="mb-2 text-[20px] font-bold leading-tight md:mb-3 md:text-[24px]">{s.heading}</h2>
              {!readOnly && (
                <div className="flex flex-wrap gap-1 font-sans opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(editing === s.id ? null : s.id)}>{editing === s.id ? "Done" : "Edit"}</button>
                  {["Shorter", "More formal", "Add proof"].map((a) => (
                    <button key={a} type="button" className="btn-sm btn bg-ink text-white hover:bg-ink-2" disabled={!!busy} onClick={() => revise(s.id, a === "Add proof" ? "Strengthen with relevant past projects, clients or certifications from the facts, if any." : a)}>{busy === s.id ? "…" : a}</button>
                  ))}
                </div>
              )}
            </div>
            {busy === s.id && <p role="status" className="font-sans text-sm text-brand">Rewriting this section…</p>}
            {editing === s.id ? (
              <div className="flex flex-col gap-2 font-sans">
                <input className="input font-semibold" value={s.heading} aria-label="Section heading" onChange={(e) => update(s.id, (x) => ({ ...x, heading: e.target.value }))} />
                {s.paragraphs.map((p, i) => (
                  <textarea key={i} className="textarea" rows={Math.max(3, Math.ceil(p.text.length / 90))} value={p.text} aria-label={`Paragraph ${i + 1}`}
                    onChange={(e) => update(s.id, (x) => ({ ...x, paragraphs: x.paragraphs.map((q, j) => (j === i ? { ...q, text: e.target.value } : q)) }))} />
                ))}
                {s.bullets.map((b, i) => (
                  <input key={i} className="input" value={b.text} aria-label={`Bullet ${i + 1}`}
                    onChange={(e) => update(s.id, (x) => ({ ...x, bullets: x.bullets.map((q, j) => (j === i ? { ...q, text: e.target.value } : q)) }))} />
                ))}
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary btn-sm" onClick={() => update(s.id, (x) => ({ ...x, paragraphs: [...x.paragraphs, { text: "", sources: [] }] }))}>+ Paragraph</button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => update(s.id, (x) => ({ ...x, bullets: [...x.bullets, { text: "", sources: [] }] }))}>+ Bullet</button>
                </div>
              </div>
            ) : (
              <>
                {s.paragraphs.map((p, i) => (
                  <p key={i} className="mb-4" title={p.sources.length ? `Sources: ${p.sources.map((id) => factNames[id] ?? id).join(" · ")}` : "No source — check this claim"}>
                    <Highlighted text={p.text} />
                  </p>
                ))}
                {s.bullets.length > 0 && <ul className="mb-4 list-disc pl-6">{s.bullets.map((b, i) => <li key={i}><Highlighted text={b.text} /></li>)}</ul>}
              </>
            )}
            {!readOnly && s.gaps.length > 0 && (
              <div className="mt-2 rounded-xl bg-warn-soft px-4 py-3 font-sans text-[15px]"><strong>Facts needed:</strong> {s.gaps.join("; ")}</div>
            )}
          </section>
        ))}
      </article>
    </div>
  );
}
