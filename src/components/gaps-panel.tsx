"use client";
import { useEffect, useRef, useState } from "react";
import { factKindFor, type Gap } from "@/lib/gaps";

export type GapAction = (g: Gap, a: { value?: string; leaveOut?: boolean; saveFact?: boolean }) => Promise<string | null>;

/** Every [needs info] in one list: fill it in place, or leave it out of the document. */
export function GapsPanel({ gaps, focusKey, onAction, onClose }: { gaps: Gap[]; focusKey: string | null; onAction: GapAction; onClose: () => void }) {
  return (
    <section aria-labelledby="gaps-h" className="rounded-xl border border-warn/30 bg-warn-soft/40 p-4 font-sans">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="gaps-h" className="font-display text-lg font-bold">{gaps.length ? `${gaps.length} detail${gaps.length === 1 ? "" : "s"} needed` : "All details filled"}</h2>
        <button type="button" onClick={onClose} className="btn-secondary btn-sm">Close</button>
      </div>
      {gaps.length > 0 && (
        <p className="mb-3 text-sm text-muted">
          Type the detail to put it straight into the text, or <strong>Leave out</strong> to drop that sentence. Your answers are kept with this document, so Regenerate uses them and won&apos;t ask again.
        </p>
      )}
      <ol className="flex flex-col gap-3">
        {gaps.map((g) => <GapItem key={g.key} g={g} focus={g.key === focusKey} onAction={onAction} />)}
      </ol>
    </section>
  );
}

function GapItem({ g, focus, onAction }: { g: Gap; focus: boolean; onAction: GapAction }) {
  const [value, setValue] = useState("");
  const [saveFact, setSaveFact] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focus) { ref.current?.scrollIntoView({ block: "center", behavior: "smooth" }); ref.current?.focus({ preventScroll: true }); } }, [focus]);

  const run = async (a: { value?: string; leaveOut?: boolean; saveFact?: boolean }) => {
    setBusy(true); setErr(null);
    const e = await onAction(g, a);
    if (e) { setErr(e); setBusy(false); }
  };
  const parts = g.context.split(/(\[needs info[^\]]*\])/i);
  const id = `gap-${g.key.replace(/[^\w]/g, "-")}`;

  return (
    <li className={`rounded-xl border bg-white p-3 ${focus ? "border-warn ring-2 ring-warn/30" : "border-line"}`}>
      <p className="text-[13px] font-semibold uppercase tracking-wide text-muted">
        <a href={`#sec-${g.sectionId}`} className="hover:text-brand">{g.heading} ↓</a>
      </p>
      <p className="mt-1 text-[15px] leading-relaxed text-ink-2">{parts.map((p, i) => (/^\[needs info/i.test(p) ? <mark key={i} className="needs-info">{p}</mark> : <span key={i}>{p}</span>))}</p>
      <form className="mt-2 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (value.trim()) void run({ value, saveFact }); }}>
        <label htmlFor={id} className="sr-only">{g.label}</label>
        <div className="flex flex-wrap gap-2">
          <input id={id} ref={ref} value={value} onChange={(e) => setValue(e.target.value)} placeholder={`${g.label.charAt(0).toUpperCase()}${g.label.slice(1)}`} className="input h-11 min-w-[200px] flex-1" disabled={busy} />
          <button className="btn-primary btn-sm h-11" disabled={busy || !value.trim()}>{busy ? "…" : "Fill in"}</button>
          <button type="button" className="btn-secondary btn-sm h-11" disabled={busy} onClick={() => void run({ leaveOut: true })}>Leave out</button>
        </div>
        <label className="flex items-start gap-2 text-sm text-muted">
          <input type="checkbox" className="mt-0.5 h-4 w-4" checked={saveFact} onChange={(e) => setSaveFact(e.target.checked)} disabled={busy} />
          <span>Also save to Business profile as a {factKindFor(g.label) === "other" ? "company" : factKindFor(g.label) === "term" ? "terms" : factKindFor(g.label)} fact, for future documents <span className="text-muted">(only for details about your company, not this client)</span></span>
        </label>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
      </form>
    </li>
  );
}
