"use client";
import { useEffect, useState, useTransition } from "react";
import { recordGap, reviseSection, saveContent } from "@/app/(app)/documents/actions";
import { factKindFor, fillGap, findGaps, leaveOutGap, type Gap } from "@/lib/gaps";
import { GapsPanel, type GapAction } from "./gaps-panel";
import { cleanSection } from "@/lib/ai/cleanup";

type Para = { text: string; sources: string[] };
type Table = { title: string; columns: string[]; rows: { cells: string[]; sources: string[] }[] };
export type Section = { id: string; heading: string; paragraphs: Para[]; bullets: Para[]; gaps: string[]; table?: Table };

function TableView({ t, base, onGap }: { t: Table; base?: string; onGap?: (key: string) => void }) {
  if (!t.rows.length) return null;
  return (
    <div className="mb-4 overflow-x-auto font-sans">
      <p className="mb-1 text-[13px] font-semibold text-muted">{t.title}</p>
      <table className="w-full min-w-[520px] border-collapse text-[14px] leading-snug">
        <thead><tr>{t.columns.map((c) => <th key={c} className="border-b-2 border-brand bg-canvas px-2 py-2 text-left font-semibold">{c}</th>)}</tr></thead>
        <tbody>{t.rows.map((r, i) => <tr key={i} className="border-b border-line-2 align-top">{t.columns.map((_, j) => <td key={j} className="px-2 py-2"><Highlighted text={r.cells[j] ?? ""} gapKey={base ? `${base}:t:${i}:${j}:` : undefined} onGap={onGap} /></td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Highlighted({ text, gapKey, onGap }: { text: string; gapKey?: string; onGap?: (key: string) => void }) {
  const parts = text.split(/(\[needs info[^\]]*\])/gi);
  let k = 0;
  return <>{parts.map((p, i) => {
    if (!/^\[needs info/i.test(p)) return <span key={i}>{p}</span>;
    const key = `${gapKey}${k++}`;
    return onGap && gapKey
      ? <mark key={i} role="button" tabIndex={0} title="Fill in or leave out" className="needs-info cursor-pointer hover:outline hover:outline-2 hover:outline-warn" onClick={() => onGap(key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onGap(key); } }}>{p}</mark>
      : <mark key={i} className="needs-info">{p}</mark>;
  })}</>;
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
  const gapList = findGaps(sections);
  const gaps = gapList.length;
  // Saving refreshes the page and remounts this editor, so remember the open gaps panel per document.
  const gapsKey = `deark:gaps:${docId}`;
  const [showGaps, setShowGapsState] = useState(false);
  useEffect(() => { try { if (sessionStorage.getItem(gapsKey) === "1") setShowGapsState(true); } catch {} }, [gapsKey]); // eslint-disable-line react-hooks/set-state-in-effect
  const setShowGaps = (v: boolean | ((x: boolean) => boolean)) => setShowGapsState((cur) => {
    const next = typeof v === "function" ? v(cur) : v;
    try { if (next) sessionStorage.setItem(gapsKey, "1"); else sessionStorage.removeItem(gapsKey); } catch {}
    return next;
  });
  const [focusGap, setFocusGap] = useState<string | null>(null);
  const openGap = readOnly ? undefined : (key: string) => { setFocusGap(key); setShowGaps(true); };

  const onGapAction: GapAction = async (g: Gap, a) => {
    try {
      const r = await recordGap(docId, { label: g.label, value: a.value, leaveOut: a.leaveOut, saveFact: a.saveFact, kind: factKindFor(g.label) });
      if (r.error) return r.error;
      const next = a.leaveOut ? leaveOutGap(sections, g) : fillGap(sections, g, a.value ?? "", r.factId ?? "BRIEF");
      setSections(next as Section[]);
      await saveContent(docId, JSON.stringify({ sections: next }));
      setDirty(false);
      setMsg(a.leaveOut ? "Left out" : "Filled in"); setTimeout(() => setMsg(null), 2000);
      return null;
    } catch (e) { return e instanceof Error ? e.message : "Couldn't save. Try again."; }
  };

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
          <span className="flex flex-wrap items-center gap-2 text-[15px]">{gaps > 0 ? <><mark className="needs-info">{gaps} gap{gaps === 1 ? "" : "s"}</mark> to fill before sending <button type="button" className="btn-soft btn-sm" onClick={() => { setFocusGap(null); setShowGaps((v) => !v); }}>{showGaps ? "Hide gaps" : "Review all gaps"}</button></> : <span className="font-semibold text-money-ink">No gaps — ready to review</span>}</span>
          <div className="flex items-center gap-3">{msg && <span role="status" className="text-sm text-muted">{msg}</span>}
            <button type="button" onClick={save} disabled={!dirty || pending} className="btn-primary btn-sm">{pending && !busy ? "Saving…" : dirty ? "Save changes" : "Saved"}</button></div>
        </div>
      )}
      {!readOnly && showGaps && <GapsPanel gaps={gapList} focusKey={focusGap} onAction={onGapAction} onClose={() => setShowGaps(false)} />}
      <article className={`rounded-md bg-white px-4 py-6 shadow-[0_1px_3px_rgba(18,19,26,.08),0_8px_24px_rgba(18,19,26,.06)] sm:px-8 md:px-14 md:py-10 ${serif ? "font-serif" : ""} text-[16px] leading-[1.6] md:text-[18px] md:leading-[1.65]`}>
        {sections.length === 0 && <p className="font-sans text-muted">No content yet.</p>}
        {sections.map((s, si) => (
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
                {s.table && (
                  <div className="overflow-x-auto rounded-xl border border-line p-2">
                    <p className="mb-1 text-[13px] font-semibold text-muted">{s.table.title}</p>
                    <table className="w-full min-w-[560px] text-[14px]">
                      <thead><tr>{s.table.columns.map((c) => <th key={c} className="px-1 py-1 text-left font-semibold">{c}</th>)}<th className="w-8" /></tr></thead>
                      <tbody>
                        {s.table.rows.map((r, i) => (
                          <tr key={i}>
                            {s.table!.columns.map((c, j) => (
                              <td key={j} className="p-1"><textarea rows={2} className="textarea min-h-0 p-1.5 text-[14px]" aria-label={`${c}, row ${i + 1}`} value={r.cells[j] ?? ""}
                                onChange={(e) => update(s.id, (x) => ({ ...x, table: { ...x.table!, rows: x.table!.rows.map((q, k) => (k === i ? { ...q, cells: x.table!.columns.map((_, m) => (m === j ? e.target.value : q.cells[m] ?? "")) } : q)) } }))} /></td>
                            ))}
                            <td className="p-1"><button type="button" aria-label={`Remove row ${i + 1}`} className="text-bad" onClick={() => update(s.id, (x) => ({ ...x, table: { ...x.table!, rows: x.table!.rows.filter((_, k) => k !== i) } }))}>✕</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <button type="button" className="btn-secondary btn-sm mt-1" onClick={() => update(s.id, (x) => ({ ...x, table: { ...x.table!, rows: [...x.table!.rows, { cells: x.table!.columns.map(() => ""), sources: [] }] } }))}>+ Row</button>
                  </div>
                )}
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary btn-sm" onClick={() => update(s.id, (x) => ({ ...x, paragraphs: [...x.paragraphs, { text: "", sources: [] }] }))}>+ Paragraph</button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => update(s.id, (x) => ({ ...x, bullets: [...x.bullets, { text: "", sources: [] }] }))}>+ Bullet</button>
                </div>
              </div>
            ) : (
              <>
                {s.paragraphs.map((p, i) => (
                  <p key={i} className="mb-4" title={p.sources.length ? `Sources: ${p.sources.map((id) => factNames[id] ?? id).join(" · ")}` : "No source — check this claim"}>
                    <Highlighted text={p.text} gapKey={`${si}:p:${i}::`} onGap={openGap} />
                  </p>
                ))}
                {s.bullets.length > 0 && <ul className="mb-4 list-disc pl-6">{s.bullets.map((b, i) => <li key={i}><Highlighted text={b.text} gapKey={`${si}:b:${i}::`} onGap={openGap} /></li>)}</ul>}
                {s.table && <TableView t={s.table} base={String(si)} onGap={openGap} />}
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
