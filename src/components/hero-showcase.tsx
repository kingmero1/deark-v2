"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type Line = { item: string; amount: string };
type Scene = {
  industry: string;
  kicker: string;
  badge: string;
  badgeTone: "good" | "brand";
  title: string;
  body?: string;            // typed out; "[needs info: …]" renders as a highlight
  lines?: Line[];
  bars?: number[];          // revenue bars for a projection, 0–100
  source?: string;
  footerLabel: string;
  footerValue: string;
};

const SCENES: Scene[] = [
  {
    industry: "Oil & gas", kicker: "Tender · Technical envelope", badge: "41 of 46 requirements met", badgeTone: "good",
    title: "Methodology for pipeline inspection and repair — 3 years",
    body: "A six-person crew supports each in-line inspection run, followed by clamp and sleeve repairs on every defect flagged. Safety record, last three years: [needs info: LTI figures].",
    source: "“Rehabilitated 40 km of pipeline coating for an operator, 2024” — your profile",
    footerLabel: "Envelope check", footerValue: "✓ No prices in technical envelope",
  },
  {
    industry: "Construction", kicker: "Quotation · QT-0142", badge: "Prices from your list", badgeTone: "brand",
    title: "Two-storey office block — structural frame",
    lines: [
      { item: "Reinforced concrete, columns and slabs", amount: "£412,800" },
      { item: "Formwork and falsework", amount: "£96,400" },
      { item: "Steel reinforcement, 64 t", amount: "£118,700" },
      { item: "Site establishment and cranage", amount: "£58,300" },
    ],
    footerLabel: "Total incl. VAT 20%", footerValue: "£823,440",
  },
  {
    industry: "Energy & solar", kicker: "Proposal · Solution", badge: "9 claims sourced", badgeTone: "good",
    title: "A 20 kWp hybrid system that keeps the clinic powered day and night",
    body: "The generator stays as backup and starts only below 20% battery, cutting diesel use by [needs info: monthly diesel litres].",
    source: "“Installed a 40 kWp hybrid system for a 60-bed hotel, 2024” — your profile",
    footerLabel: "Next step", footerValue: "Make quote from this →",
  },
  {
    industry: "Engineering consultancy", kicker: "Business plan · Financials", badge: "Calculated, not guessed", badgeTone: "brand",
    title: "Profitable by month 5, $1.9M revenue by year three",
    bars: [18, 22, 27, 33, 38, 44, 51, 58, 66, 74, 83, 94],
    footerLabel: "Loan repayment", footerValue: "$4,120 / month",
  },
  {
    industry: "Security services", kicker: "Proposal · Why us", badge: "From your past work", badgeTone: "good",
    title: "24-hour guarding and patrol for a 120-home estate",
    body: "We already secure two gated estates of similar size, with a control room staffed around the clock and patrol logs shared every morning. Guard licences: [needs info: licence numbers].",
    source: "“Estate patrol contract, 85 homes, since 2023” — your profile",
    footerLabel: "Client view", footerValue: "Opened 3× · accepted ✓",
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
        <article key={run} aria-live="polite" aria-label={`${s.industry} example: ${s.title}`}
          className="absolute inset-0 flex flex-col rounded-2xl bg-white p-5 text-ink shadow-[0_30px_80px_rgba(0,0,0,.35)] sm:p-6 lg:rotate-[1.5deg] motion-safe:animate-[card-in_.8s_cubic-bezier(.2,.8,.2,1)_both]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-[11px] font-bold uppercase tracking-widest text-brand sm:text-xs">{s.kicker}</span>
            <span className={`pill whitespace-nowrap text-xs motion-safe:animate-[rise_.6s_.35s_both] ${s.badgeTone === "good" ? "bg-money-soft text-money-ink" : "bg-brand-soft text-brand-ink"}`}>{s.badge}</span>
          </div>
          <h3 className="font-serif text-[19px] font-bold leading-snug sm:text-[22px] motion-safe:animate-[rise_.6s_.15s_both]">{s.title}</h3>

          {s.body && <p className="mt-3 font-serif text-[15px] leading-relaxed text-ink-2 sm:text-base"><Typed text={s.body} reduced={reduced} /></p>}

          {s.lines && (
            <ul className="mt-3 flex flex-col text-[14px] sm:text-[15px]">
              {s.lines.map((l, k) => (
                <li key={l.item} className="flex justify-between gap-3 border-b border-line-2 py-2 motion-safe:animate-[rise_.5s_both]" style={{ animationDelay: `${0.35 + k * 0.18}s` }}>
                  <span>{l.item}</span><span className="font-semibold tabular-nums">{l.amount}</span>
                </li>
              ))}
            </ul>
          )}

          {s.bars && (
            <div className="mt-4 flex h-32 items-end gap-1.5 border-b border-line" role="img" aria-label="Quarterly revenue rising over three years">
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

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Example industries">
        {SCENES.map((x, k) => (
          <button key={x.industry} type="button" role="tab" aria-selected={k === i} onClick={() => go(k)}
            className={`relative overflow-hidden rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors ${k === i ? "border-white/40 bg-white/15 text-white" : "border-white/15 text-white/65 hover:text-white"}`}>
            {x.industry}
            {k === i && !paused && !reduced && (
              <span key={run} aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#4da3ff] animate-[progress_linear_both]" style={{ animationDuration: `${SCENE_MS}ms` }} />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
