"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type Line = { item: string; amount: string; tone?: "good" | "bad" };
type Step = { text: string; done?: boolean };
type Scene = {
  feature: string;          // tab label
  kicker: string;
  badge: string;
  badgeTone: "good" | "brand";
  title: string;
  request?: string;         // typed out as a spoken/typed request to Noah
  body?: string;            // typed out; "[needs info: …]" renders as a highlight
  steps?: Step[];           // a checklist that ticks off
  lines?: Line[];
  bars?: number[];          // revenue bars, 0–100
  source?: string;
  footerLabel: string;
  footerValue: string;
};

const SCENES: Scene[] = [
  {
    feature: "Ask Noah", kicker: "Noah · your business assistant", badge: "Spoken or typed", badgeTone: "brand",
    title: "What would you like Noah to do for your business today?",
    request: "Prepare a proposal for the pipeline coating RFQ we got today, using last year's Onne job.",
    steps: [
      { text: "Read the RFQ and pulled out 23 requirements", done: true },
      { text: "Matched your Onne project and certifications", done: true },
      { text: "Drafting the proposal — 11 sections", done: false },
    ],
    footerLabel: "Ready in", footerValue: "about 2 minutes →",
  },
  {
    feature: "Research", kicker: "Research brief · Client and market", badge: "8 sources cited", badgeTone: "good",
    title: "Who is buying pipeline coating in the Niger Delta this year — and why?",
    body: "Most coating contracts awarded this year went to firms with in-country fabrication [1]. Local content now carries a quarter of the technical score [2].",
    source: "[1] Procurement notices · [2] Local content scoring guide — every finding links to its source",
    footerLabel: "Use it in", footerValue: "Proposal · Bid · Business plan",
  },
  {
    feature: "Tender analysis", kicker: "Tender · Requirements check", badge: "41 of 46 met", badgeTone: "good",
    title: "ITT for pipeline inspection and repair — 3 years",
    steps: [
      { text: "Mandatory documents: CAC, tax clearance, NCDMB", done: true },
      { text: "Technical method statement drafted from your facts", done: true },
      { text: "Missing: safety record (LTI) for the last 3 years", done: false },
    ],
    footerLabel: "Envelope check", footerValue: "✓ No prices in technical envelope",
  },
  {
    feature: "Quote costing", kicker: "Quotation · Internal costing", badge: "Client never sees this", badgeTone: "brand",
    title: "Valve supply and installation — 40 units",
    lines: [
      { item: "Landed cost (freight, duty, clearing)", amount: "₦9,840,000" },
      { item: "Price to client", amount: "₦13,120,000" },
      { item: "Gross profit", amount: "₦3,280,000", tone: "good" },
      { item: "Margin · markup", amount: "25% · 33.3%" },
    ],
    footerLabel: "Set prices to", footerValue: "25% margin target ✓",
  },
  {
    feature: "Financial model", kicker: "Projection · 5 years", badge: "All checks pass", badgeTone: "good",
    title: "Profitable by month 7, ₦1.2B revenue by year five",
    bars: [14, 19, 25, 31, 37, 44, 52, 60, 68, 77, 87, 96],
    footerLabel: "NPV · DSCR", footerValue: "₦184M · 1.9× →",
  },
  {
    feature: "Client tracking", kicker: "Sent · Proposal PR-0042", badge: "Live link", badgeTone: "good",
    title: "Estate security — 120 homes, 24-hour patrol",
    steps: [
      { text: "Sent by WhatsApp · Mon 9:14", done: true },
      { text: "Opened 3 times · read the pricing twice", done: true },
      { text: "Accepted online · Wed 16:02", done: true },
    ],
    footerLabel: "Next", footerValue: "Convert to invoice →",
  },
];

const SCENE_MS = 6500;

function Typed({ text, reduced }: { text: string; reduced: boolean }) {
  // The card remounts for every scene (key={run}), so this starts from zero each time.
  const [typed, setTyped] = useState(0);
  useEffect(() => {
    if (reduced) return;
    let i = 0;
    const id = setInterval(() => { i += 2; setTyped(Math.min(i, text.length)); if (i >= text.length) clearInterval(id); }, 18);
    return () => clearInterval(id);
  }, [text, reduced]);
  const n = reduced ? text.length : typed;
  const shown = text.slice(0, n);
  const parts = shown.split(/(\[needs info[^\]]*\]?)/i);
  return (
    <>
      {parts.map((p, i) => /^\[needs info/i.test(p)
        ? <mark key={i} className="needs-info animate-[gap-pulse_1.6s_ease-in-out_infinite]">{p}</mark>
        : <span key={i}>{p}</span>)}
      {n < text.length && <span className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[3px] bg-brand align-baseline animate-[caret_0.8s_steps(1)_infinite]" />}
    </>
  );
}

export function HeroShowcase() {
  const [i, setI] = useState(0);
  const [run, setRun] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = useSyncExternalStore(
    (cb) => { const mq = window.matchMedia("(prefers-reduced-motion: reduce)"); mq.addEventListener("change", cb); return () => mq.removeEventListener("change", cb); },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (paused) return;
    timer.current = setTimeout(() => { setI((x) => (x + 1) % SCENES.length); setRun((r) => r + 1); }, SCENE_MS);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [i, paused]);

  const go = (k: number) => { setI(k); setRun((r) => r + 1); };
  const s = SCENES[i];

  return (
    <div className="flex flex-col gap-5" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="relative h-[430px] [perspective:1400px] sm:h-[410px]">
        {/* soft glow behind the card */}
        <div aria-hidden="true" className="absolute -inset-6 rounded-[32px] bg-[radial-gradient(closest-side,rgba(1,113,254,.45),transparent)] blur-2xl motion-safe:animate-[glow_6s_ease-in-out_infinite]" />
        <article key={run} aria-live="polite" aria-label={`${s.feature}: ${s.title}`}
          className="absolute inset-0 flex flex-col rounded-2xl bg-white p-5 text-ink shadow-[0_30px_80px_rgba(0,0,0,.35)] sm:p-6 lg:rotate-[1.5deg] motion-safe:animate-[card-in_.8s_cubic-bezier(.2,.8,.2,1)_both]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-widest text-brand sm:text-xs">{s.kicker}</span>
            <span className={`pill whitespace-nowrap text-xs motion-safe:animate-[rise_.6s_.35s_both] ${s.badgeTone === "good" ? "bg-money-soft text-money-ink" : "bg-brand-soft text-brand-ink"}`}>{s.badge}</span>
          </div>
          <h3 className="font-serif text-[19px] font-bold leading-snug sm:text-[22px] motion-safe:animate-[rise_.6s_.15s_both]">{s.title}</h3>

          {s.request && (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-line bg-canvas p-3 text-[15px] leading-snug sm:text-base">
              <span aria-hidden="true" className="mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-full bg-brand text-white">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
              </span>
              <span><Typed text={s.request} reduced={reduced} /></span>
            </div>
          )}

          {s.body && <p className="mt-3 font-serif text-[15px] leading-relaxed text-ink-2 sm:text-base"><Typed text={s.body} reduced={reduced} /></p>}

          {s.steps && (
            <ul className="mt-3 flex flex-col gap-2 text-[14px] sm:text-[15px]">
              {s.steps.map((st, k) => (
                <li key={st.text} className="flex items-start gap-2.5 motion-safe:animate-[rise_.5s_both]" style={{ animationDelay: `${(s.request ? 1.4 : 0.35) + k * 0.35}s` }}>
                  <span aria-hidden="true" className={`mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full text-[11px] font-bold ${st.done ? "bg-money-soft text-money-ink" : "bg-warn-soft text-warn"}`}>
                    {st.done ? "✓" : <span className="h-2 w-2 rounded-full bg-current motion-safe:animate-pulse" />}
                  </span>
                  <span className={st.done ? "" : "font-semibold"}>{st.text}</span>
                </li>
              ))}
            </ul>
          )}

          {s.lines && (
            <ul className="mt-3 flex flex-col text-[14px] sm:text-[15px]">
              {s.lines.map((l, k) => (
                <li key={l.item} className="flex justify-between gap-3 border-b border-line-2 py-2 motion-safe:animate-[rise_.5s_both]" style={{ animationDelay: `${0.35 + k * 0.18}s` }}>
                  <span>{l.item}</span><span className={`font-semibold tabular-nums ${l.tone === "good" ? "text-money-ink" : l.tone === "bad" ? "text-bad" : ""}`}>{l.amount}</span>
                </li>
              ))}
            </ul>
          )}

          {s.bars && (
            <div className="mt-4 flex h-32 items-end gap-1.5 border-b border-line" role="img" aria-label="Quarterly revenue rising over five years">
              {s.bars.map((h, k) => (
                <div key={k} className="flex-1 origin-bottom rounded-t bg-[linear-gradient(180deg,#0171fe,#011d4d)] motion-safe:animate-[grow_.7s_cubic-bezier(.2,.8,.2,1)_both]" style={{ height: `${h}%`, animationDelay: `${0.3 + k * 0.06}s` }} />
              ))}
            </div>
          )}

          {s.source && <div className="mt-3 rounded-xl bg-canvas p-3 text-[13px] text-muted motion-safe:animate-[rise_.6s_1.6s_both] sm:text-sm">Source: {s.source}</div>}

          <div className="mt-auto flex items-center justify-between gap-3 rounded-xl bg-brand-ink px-4 py-3 text-white motion-safe:animate-[rise_.6s_.5s_both]">
            <span className="text-sm text-white/75">{s.footerLabel}</span>
            <span className="text-right text-sm font-semibold text-[#6ee7b7] sm:text-base">{s.footerValue}</span>
          </div>
        </article>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="What DEARK AI does">
        {SCENES.map((x, k) => (
          <button key={x.feature} type="button" role="tab" aria-selected={k === i} onClick={() => go(k)}
            className={`relative overflow-hidden rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors ${k === i ? "border-white/40 bg-white/15 text-white" : "border-white/15 text-white/65 hover:text-white"}`}>
            {x.feature}
            {k === i && !paused && !reduced && (
              <span key={run} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#4da3ff] animate-[progress_linear_both]" style={{ animationDuration: `${SCENE_MS}ms` }} />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
