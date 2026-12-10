"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { createDocument } from "../actions";
import { LENGTHS, type DocLength } from "@/lib/jobs/templates";

const TYPES = [
  ["proposal", "Proposal"], ["quote", "Quotation"], ["invoice", "Invoice"], ["projection", "Financial projection"],
  ["business_plan", "Business plan"], ["pitch_deck", "Pitch deck"], ["tender", "Bid / tender"],
  ["commercial_proposal", "Commercial proposal"], ["company_profile", "Company profile"],
] as const;
const AI_KINDS = ["proposal", "business_plan", "pitch_deck", "company_profile", "commercial_proposal"];

type Props = {
  initialKind: string; clientId?: string; clients: { id: string; name: string }[]; currency: string; factCount: number;
  catalog: { id: string; name: string; price: number; unit: string }[]; projections: { id: string; title: string }[];
  allowedKinds: string[];
  research: { id: string; title: string; kind: string; date: string }[];
  canResearch: boolean;
  initialResearch?: string;
  initialTitle?: string;
  initialNeed?: string;
  quotes: { id: string; title: string; number: string | null; client_id: string | null }[];
  initialQuote?: string;
};

function Submit({ kind }: { kind: string }) {
  const { pending } = useFormStatus();
  const ai = AI_KINDS.includes(kind);
  return <button className="btn-primary min-h-[52px] px-6 text-[17px]" disabled={pending}>{pending ? "Creating…" : ai ? "Generate draft" : "Create"}</button>;
}

export function NewDocumentForm(p: Props) {
  const [kind, setKind] = useState(TYPES.some(([k]) => k === p.initialKind) && p.allowedKinds.includes(p.initialKind) ? p.initialKind : "proposal");
  const [need, setNeed] = useState(p.initialNeed ?? "");
  const [picked, setPicked] = useState<string[]>([]);
  const [budget, setBudget] = useState("");
  const [length, setLength] = useState<DocLength>("standard");
  const [request, setRequest] = useState("");
  const [usedResearch, setUsedResearch] = useState<string[]>(p.initialResearch && p.research.some((r) => r.id === p.initialResearch) ? [p.initialResearch] : []);
  const [quoteId, setQuoteId] = useState(p.initialQuote && p.quotes.some((q) => q.id === p.initialQuote) ? p.initialQuote : "");
  const drafted = [...AI_KINDS, "tender"].includes(kind);
  const hasLength = drafted && kind !== "pitch_deck";
  const credits = hasLength ? LENGTHS[length].credits : 1;
  const usesCatalog = ["proposal", "quote", "invoice", "company_profile"].includes(kind) || (kind === "commercial_proposal" && !quoteId);
  const strength = useMemo(() => {
    if (!AI_KINDS.includes(kind)) return null;
    let s = 0;
    if (need.length > 120) s++; if (need.length > 300 || request.length > 300) s++;
    if (picked.length || kind !== "proposal") s++;
    if (budget || p.factCount >= 10 || usedResearch.length) s++;
    return Math.min(4, s);
  }, [kind, need, picked, budget, p.factCount, request, usedResearch]);

  return (
    <form action={createDocument} className="flex flex-col gap-5">
      <input type="hidden" name="kind" value={kind} />
      <div role="radiogroup" aria-label="Document type" className="flex flex-wrap gap-2.5">
        {TYPES.map(([k, l]) => p.allowedKinds.includes(k) ? (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
            className={`btn ${kind === k ? "border-2 border-brand bg-brand-soft text-brand-ink" : "border border-line bg-white text-ink-2"}`}>{l}</button>
        ) : (
          <Link key={k} href={`/settings/plan?need=${k}`} className="btn border border-dashed border-line bg-white text-muted" title={`${l}s are on the Pro plan`}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
            {l} <span className="pill bg-brand-soft py-0.5 text-[11px] text-brand-ink">Pro</span>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <div className="card flex min-w-0 flex-[999_1_480px] flex-col gap-5 p-6">
          <label className="label">Title<input name="title" className="input" defaultValue={p.initialTitle} placeholder="e.g. Solar power for a rural health clinic" /></label>
          {kind !== "projection" && kind !== "company_profile" && (
            <label className="label">Client {kind === "pitch_deck" || kind === "business_plan" || kind === "commercial_proposal" ? <span className="hint">Optional</span> : null}
              <select name="client_id" className="input" defaultValue={p.clientId ?? ""}>
                <option value="">— None —</option>{p.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {!p.clients.length && <span className="hint">No clients yet — <Link className="text-brand" href="/pipeline">add one</Link>.</span>}
            </label>
          )}

          {kind === "proposal" && (
            <>
              <label className="label">What problem does the client need solved?
                <textarea name="need" rows={5} className="textarea" value={need} onChange={(e) => setNeed(e.target.value)} required minLength={40}
                  placeholder="Describe their situation, what they asked for, any constraints. The more specific, the better the draft." />
                <span className="hint">{need.length < 120 ? "Add a bit more detail for a stronger draft." : "Good detail."}</span>
              </label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="label">Budget they mentioned <span className="hint">Optional</span><input name="budget" className="input" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 10–15 million" /></label>
                <label className="label">Decision deadline <span className="hint">Optional</span><input name="deadline" type="date" className="input" /></label>
                <label className="label">Tone<select name="tone" className="input"><option value="formal, suited to public sector">Formal</option><option value="warm and professional">Warm</option><option value="direct and concise">Direct</option></select></label>
              </div>
              <label className="label">Timeline you can commit to <span className="hint">Optional — otherwise flagged as needing info</span><input name="timeline" className="input" placeholder="e.g. start within 2 weeks of signing, 6 days on site" /></label>
              <label className="label">The client&apos;s request <span className="hint">Optional — paste their RFQ, email or scope of work</span>
                <textarea name="client_request" rows={6} className="textarea" value={request} onChange={(e) => setRequest(e.target.value)} maxLength={30000}
                  placeholder="Paste the text of what the client sent. The draft will answer their points in their own terms." />
              </label>
            </>
          )}

          {kind === "company_profile" && (
            <>
              <label className="label">What should the profile emphasise? <span className="hint">Optional</span>
                <textarea name="need" rows={4} className="textarea" value={need} onChange={(e) => setNeed(e.target.value)}
                  placeholder="e.g. Our pipeline maintenance work for IOCs in the Niger Delta; we want to win more NDT and inspection contracts." />
                <span className="hint">The profile is written only from your confirmed business facts — anything missing is marked, never invented.</span>
              </label>
              <label className="label">Who will read it?<select name="audience" className="input"><option value="prospective clients">Prospective clients</option><option value="procurement and vendor registration teams">Procurement / vendor registration</option><option value="partners and investors">Partners and investors</option></select></label>
            </>
          )}

          {kind === "commercial_proposal" && (
            <>
              <label className="label">Price it from a quotation <span className="hint">Recommended — its lines, terms and internal costing come across</span>
                <select name="quote_id" className="input" value={quoteId} onChange={(e) => setQuoteId(e.target.value)}>
                  <option value="">— No quotation: pick items from your price list below —</option>
                  {p.quotes.map((q) => <option key={q.id} value={q.id}>{q.number ? `${q.number} · ` : ""}{q.title}</option>)}
                </select>
              </label>
              <label className="label">What is the commercial offer?
                <textarea name="need" rows={4} className="textarea" value={need} onChange={(e) => setNeed(e.target.value)} required minLength={40}
                  placeholder="What you are supplying, to whom, and anything the client asked for on payment, delivery, validity or warranty." />
              </label>
              <label className="label">The client&apos;s request <span className="hint">Optional — paste their RFQ or commercial conditions</span>
                <textarea name="client_request" rows={6} className="textarea" value={request} onChange={(e) => setRequest(e.target.value)} maxLength={30000} />
              </label>
            </>
          )}

          {(kind === "business_plan" || kind === "pitch_deck") && (
            <>
              <label className="label">Who is it for?<select name="audience" className="input"><option value="lender">Bank / development lender</option><option value="investor">Equity investors</option><option value="grant">Grant programme</option></select></label>
              <label className="label">What is the opportunity or plan?<textarea name="need" rows={4} className="textarea" value={need} onChange={(e) => setNeed(e.target.value)} required minLength={40} placeholder="What you want to grow, who your customers are, why now." /></label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="label">Amount you are asking for<input name="funding_ask" className="input" placeholder="e.g. 15,000,000 loan" /></label>
                <label className="label">Use of funds<input name="use_of_funds" className="input" placeholder="e.g. 2 install vans, working capital" /></label>
              </div>
              <label className="label">Financial projection to use
                <select name="projection_id" className="input"><option value="">— None (financial sections will be flagged) —</option>{p.projections.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select>
              </label>
            </>
          )}

          {kind === "tender" && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="label">Tender reference<input name="reference" className="input" placeholder="e.g. ITT/2026/0418" /></label>
              <label className="label">Issued by<input name="issuer" className="input" /></label>
              <label className="label">Closing date and time<input name="closing_at" type="datetime-local" className="input" /></label>
              <label className="label">Exchange rate for any USD-priced lines <span className="hint">{p.currency} per 1 USD · leave as 1 if not needed</span><input name="fx_rate" type="number" step="any" defaultValue={1} className="input" /></label>
              <p className="hint sm:col-span-2">Next you&apos;ll upload the tender documents. We read them into a compliance matrix you check line by line.</p>
            </div>
          )}

          {kind === "projection" && <p className="text-muted">You&apos;ll enter assumptions on the next screen. All figures are calculated, never guessed.</p>}

          {usesCatalog && p.catalog.length > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[15px] font-semibold">Which of your products or services fit? <span className="hint">Prices come from your list</span></legend>
              <div className="flex flex-wrap gap-2">
                {p.catalog.map((c) => {
                  const on = picked.includes(c.id);
                  return (
                    <label key={c.id} className={`cursor-pointer rounded-full px-3 py-2 text-[15px] ${on ? "bg-brand-soft font-semibold text-brand-ink" : "border border-[#d5d9e4]"}`}>
                      <input type="checkbox" name="catalog" value={c.id} className="sr-only" checked={on} onChange={() => setPicked((x) => (on ? x.filter((i) => i !== c.id) : [...x, c.id]))} />
                      {on ? "✓ " : ""}{c.name}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
          {usesCatalog && p.catalog.length === 0 && <p className="hint">Tip: add your products and prices under <Link href="/catalog" className="text-brand">Products &amp; prices</Link> so prices are never guessed.</p>}

          {hasLength && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[15px] font-semibold">How detailed?</legend>
              <input type="hidden" name="length" value={length} />
              <div role="radiogroup" aria-label="Length" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(Object.keys(LENGTHS) as DocLength[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={length === k} onClick={() => setLength(k)}
                    className={`flex flex-col items-start rounded-xl px-4 py-3 text-left ${length === k ? "border-2 border-brand bg-brand-soft" : "border border-line bg-white"}`}>
                    <span className="font-semibold">{LENGTHS[k].label}</span>
                    <span className="text-sm text-muted">{LENGTHS[k].pages} · {LENGTHS[k].credits} credit{LENGTHS[k].credits > 1 ? "s" : ""}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {drafted && (p.research.length > 0 ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[15px] font-semibold">Use research <span className="hint">Optional — cited findings the draft can draw on</span></legend>
              <div className="flex flex-wrap gap-2">
                {p.research.map((r) => {
                  const on = usedResearch.includes(r.id);
                  return (
                    <label key={r.id} className={`cursor-pointer rounded-full px-3 py-2 text-[15px] ${on ? "bg-brand-soft font-semibold text-brand-ink" : "border border-[#d5d9e4]"}`}>
                      <input type="checkbox" name="research" value={r.id} className="sr-only" checked={on} disabled={!on && usedResearch.length >= 5}
                        onChange={() => setUsedResearch((x) => (on ? x.filter((i) => i !== r.id) : [...x, r.id]))} />
                      {on ? "✓ " : ""}{r.title} <span className="text-muted">· {r.date}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : p.canResearch ? (
            <p className="hint">Tip: <Link href="/research/new" className="text-brand">research the client or market</Link> first, and the draft can cite what it finds.</p>
          ) : null)}

          <div className="flex flex-wrap items-center gap-3 pt-1"><Submit kind={kind} />
            {strength !== null && <span className="text-sm text-muted">Uses {credits} credit{credits > 1 ? "s" : ""}</span>}</div>
        </div>

        {strength !== null && (
          <aside className="card flex min-w-0 flex-[1_1_280px] flex-col gap-3 p-5" aria-labelledby="bs-h">
            <div className="flex items-baseline justify-between"><h2 id="bs-h" className="font-display text-lg font-bold">Brief strength</h2><span className={`font-bold ${strength >= 3 ? "text-money-ink" : "text-warn"}`}>{["Thin", "Thin", "Fair", "Strong", "Strong"][strength]}</span></div>
            <div className="grid grid-cols-4 gap-1">{[0, 1, 2, 3].map((i) => <div key={i} className={`h-2 rounded-full ${i < strength ? "bg-money" : "bg-[#e9ebf2]"}`} />)}</div>
            <p className="text-[15px] leading-relaxed text-muted">
              {p.factCount < 5 ? <>Your profile has only {p.factCount} confirmed facts, so “why us” sections will be thin. <Link href="/profile" className="font-semibold text-brand">Add facts</Link>.</>
                : "Anything your facts can’t support will be marked [needs info] instead of invented."}
            </p>
          </aside>
        )}
      </div>
    </form>
  );
}
