"use client";
import { useMemo, useState, useTransition } from "react";
import { computeTotals, tenderSum } from "@/lib/calc/totals";
import { costingSummary, DEFAULT_COST_SETTINGS, type CostLine, type CostSettings } from "@/lib/calc/costing";
import { money } from "@/lib/format";
import { saveCosting, saveLines } from "@/app/(app)/documents/actions";

export const INCOTERMS = ["EXW", "FCA", "FAS", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"] as const;
export type QuoteExtras = { incoterm: (typeof INCOTERMS)[number] | null; delivery_place: string | null; lead_time: string | null; warranty: string | null };

export type LineRow = { section: string | null; ref_no: string | null; description: string; note: string | null; unit: string; qty: number; unit_price: number; unit_price_usd: number; taxable: boolean; catalog_item_id: string | null };

export function LinesEditor({ docId, mode, initial, catalog, vatRate, taxLabel = "Tax", currency, discountPct, terms, dueDate, fxRate, readOnly, extras, costing }: {
  docId: string; mode: "quote" | "tender"; initial: LineRow[]; catalog: { id: string; name: string; description: string | null; unit: string; price: number; taxable: boolean }[];
  vatRate: number; taxLabel?: string; currency: string; discountPct: number; terms: string | null; dueDate: string | null; fxRate?: number; readOnly?: boolean;
  /** Quotation fields the client sees (quotes only). */
  extras?: QuoteExtras;
  /** Internal costing, aligned with `initial` (editors only; never shown to the client). */
  costing?: { settings: CostSettings; lines: CostLine[] };
}) {
  const [lines, setLines] = useState<LineRow[]>(initial);
  const [discount, setDiscount] = useState(discountPct);
  const [termsText, setTerms] = useState(terms ?? "");
  const [due, setDue] = useState(dueDate ?? "");
  const [dirty, setDirty] = useState(false);
  const [ex, setEx] = useState<QuoteExtras | undefined>(extras);
  const [costSet, setCostSet] = useState<CostSettings>(costing?.settings ?? DEFAULT_COST_SETTINGS);
  const [costs, setCosts] = useState<CostLine[]>(() => initial.map((_, i) => costing?.lines[i] ?? { purchase: 0, other: 0 }));
  const [costDirty, setCostDirty] = useState(false);
  const [showCost, setShowCost] = useState(false);
  const cs = useMemo(() => costingSummary(lines, costs, costSet, discount), [lines, costs, costSet, discount]);
  const setCost = (i: number, patch: Partial<CostLine>) => { setCosts((c) => c.map((x, j) => (j === i ? { ...x, ...patch } : x))); setCostDirty(true); setDirty(true); };
  const setSetting = (patch: Partial<CostSettings>) => { setCostSet((x) => ({ ...x, ...patch })); setCostDirty(true); setDirty(true); };
  const removeAt = (i: number) => { setLines((x) => x.filter((_, j) => j !== i)); setCosts((x) => x.filter((_, j) => j !== i)); setCostDirty(true); setDirty(true); };
  const applyTarget = () => {
    setLines((l) => l.map((x, i) => (cs.rows[i]?.targetPrice ? { ...x, unit_price: cs.rows[i].targetPrice! } : x)));
    setDirty(true);
  };
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const t = useMemo(() => computeTotals(lines, { discountPct: discount, vatRate }), [lines, discount, vatRate]);
  const ts = useMemo(() => tenderSum(lines, fxRate ?? 1), [lines, fxRate]);
  const set = (i: number, patch: Partial<LineRow>) => { setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x))); setDirty(true); };
  const add = (row: Partial<LineRow>) => { setLines((l) => [...l, { section: null, ref_no: null, description: "", note: null, unit: "each", qty: 1, unit_price: 0, unit_price_usd: 0, taxable: true, catalog_item_id: null, ...row }]); setCosts((c) => [...c, { purchase: 0, other: 0 }]); setDirty(true); };
  const save = () => start(async () => {
    try {
      const keep = lines.map((l, i) => [l, costs[i] ?? { purchase: 0, other: 0 }] as const).filter(([l]) => l.description.trim());
      await saveLines(docId, JSON.stringify({ lines: keep.map(([l]) => l), discount_pct: discount, terms: termsText, due_date: due || null, ...(ex ? { extras: ex } : {}) }));
      if (costing && costDirty) await saveCosting(docId, JSON.stringify({ settings: costSet, lines: keep.map(([l, c]) => ({ description: l.description, purchase: c.purchase || 0, other: c.other || 0 })) }));
      setLines(keep.map(([l]) => l)); setCosts(keep.map(([, c]) => c));
      setDirty(false); setCostDirty(false); setMsg("Saved");
    }
    catch (e) { setMsg(e instanceof Error ? e.message : "Could not save"); }
  });
  const showUsd = mode === "tender" && currency !== "USD";
  const num = "h-10 w-full rounded-lg border border-[#d5d9e4] px-2 text-right tabular-nums";

  return (
    <div className="flex flex-col gap-4">
      <section className="card overflow-hidden" aria-label={mode === "tender" ? "Bill of quantities" : "Line items"}>
        {/* Phones: one card per line */}
        <ul className="flex flex-col md:hidden">
          {lines.map((l, i) => (
            <li key={i} className="flex flex-col gap-2 border-b border-line-2 p-4">
              {l.section && (i === 0 || lines[i - 1].section !== l.section) && <div className="text-xs font-bold uppercase text-muted">{l.section}</div>}
              <div className="flex gap-2">
                {mode === "tender" && <input className="input w-16 px-2" value={l.ref_no ?? ""} onChange={(e) => set(i, { ref_no: e.target.value })} aria-label="Item number" disabled={readOnly} />}
                <input className="input font-semibold" value={l.description} onChange={(e) => set(i, { description: e.target.value })} aria-label="Description" disabled={readOnly} />
                {!readOnly && <button type="button" className="h-11 w-9 flex-none text-xl text-muted" aria-label="Remove line" onClick={() => removeAt(i)}>×</button>}
              </div>
              <div className={`grid gap-2 ${showUsd ? "grid-cols-4" : "grid-cols-3"}`}>
                <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Qty<input type="number" min="0" step="any" className="input px-2 text-right" value={l.qty} onChange={(e) => set(i, { qty: Number(e.target.value) })} disabled={readOnly} /></label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Unit<input className="input px-2" value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} disabled={readOnly} /></label>
                {showUsd && <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Rate USD<input type="number" min="0" step="any" className="input px-2 text-right" value={l.unit_price_usd} onChange={(e) => set(i, { unit_price_usd: Number(e.target.value) })} disabled={readOnly} /></label>}
                <label className="flex flex-col gap-1 text-xs font-semibold text-muted">{mode === "tender" ? `Rate ${currency}` : "Price"}<input type="number" min="0" step="any" className="input px-2 text-right" value={l.unit_price} onChange={(e) => set(i, { unit_price: Number(e.target.value) })} disabled={readOnly} /></label>
              </div>
              <div className="flex items-center justify-between text-[15px]">
                {mode === "quote" ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={l.taxable} onChange={(e) => set(i, { taxable: e.target.checked })} disabled={readOnly} />{taxLabel} applies</label> : <span />}
                <span className="text-right font-semibold tabular-nums">{showUsd && l.unit_price_usd ? <>{money(l.qty * l.unit_price_usd, "USD")} + </> : null}{money(l.qty * l.unit_price, currency)}</span>
              </div>
            </li>
          ))}
          {!lines.length && <li className="p-4 text-muted">{mode === "tender" ? "Upload the client's BOQ spreadsheet above, or add lines by hand." : "No lines yet."}</li>}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[760px] text-[15px]">
            <thead><tr className="bg-[#fafbfd] text-left text-[13px] text-muted">
              {mode === "tender" && <th className="w-16 px-3 py-2.5 font-semibold">No.</th>}
              <th className="px-3 py-2.5 font-semibold">Description</th><th className="w-24 px-2 font-semibold">Unit</th><th className="w-24 px-2 text-right font-semibold">Qty</th>
              {showUsd && <th className="w-32 px-2 text-right font-semibold">Rate USD</th>}
              <th className="w-36 px-2 text-right font-semibold">{mode === "tender" ? `Rate ${currency}` : `Unit price (${currency})`}</th>
              {mode === "quote" && <th className="w-14 px-2 font-semibold">{taxLabel}</th>}
              <th className="w-40 px-3 text-right font-semibold">Amount</th><th className="w-10" />
            </tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i} className="border-t border-line-2 align-top">
                  {mode === "tender" && <td className="px-3 py-2"><input className="h-10 w-full rounded-lg border border-[#d5d9e4] px-2" value={l.ref_no ?? ""} onChange={(e) => set(i, { ref_no: e.target.value })} aria-label="Item number" disabled={readOnly} /></td>}
                  <td className="px-3 py-2">
                    {mode === "tender" && l.section && i > 0 && lines[i - 1].section !== l.section && <div className="mb-1 text-xs font-bold uppercase text-muted">{l.section}</div>}
                    <input className="h-10 w-full rounded-lg border border-[#d5d9e4] px-2 font-semibold" value={l.description} onChange={(e) => set(i, { description: e.target.value })} aria-label="Description" disabled={readOnly} />
                    {mode === "quote" && <input className="mt-1 h-9 w-full rounded-lg border border-transparent px-2 text-sm text-muted hover:border-[#d5d9e4]" placeholder="Note (optional)" value={l.note ?? ""} onChange={(e) => set(i, { note: e.target.value })} aria-label="Note" disabled={readOnly} />}
                  </td>
                  <td className="px-2 py-2"><input className="h-10 w-full rounded-lg border border-[#d5d9e4] px-2" value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} aria-label="Unit" disabled={readOnly} /></td>
                  <td className="px-2 py-2"><input type="number" min="0" step="any" className={num} value={l.qty} onChange={(e) => set(i, { qty: Number(e.target.value) })} aria-label="Quantity" disabled={readOnly} /></td>
                  {showUsd && <td className="px-2 py-2"><input type="number" min="0" step="any" className={num} value={l.unit_price_usd} onChange={(e) => set(i, { unit_price_usd: Number(e.target.value) })} aria-label="Rate in USD" disabled={readOnly} /></td>}
                  <td className="px-2 py-2"><input type="number" min="0" step="any" className={num} value={l.unit_price} onChange={(e) => set(i, { unit_price: Number(e.target.value) })} aria-label="Rate" disabled={readOnly} /></td>
                  {mode === "quote" && <td className="px-2 py-2 text-center"><input type="checkbox" className="mt-2.5 h-5 w-5" checked={l.taxable} onChange={(e) => set(i, { taxable: e.target.checked })} aria-label={`${taxLabel} applies`} disabled={readOnly} /></td>}
                  <td className="px-3 py-2 text-right font-semibold tabular-nums leading-10">
                    {showUsd && l.unit_price_usd ? <div>{money(l.qty * l.unit_price_usd, "USD")}</div> : null}<div>{money(l.qty * l.unit_price, currency)}</div>
                  </td>
                  <td className="py-2 pr-2">{!readOnly && <button type="button" className="h-10 w-8 text-muted hover:text-bad" aria-label="Remove line" onClick={() => removeAt(i)}>×</button>}</td>
                </tr>
              ))}
              {!lines.length && <tr><td colSpan={10} className="px-4 py-6 text-muted">{mode === "tender" ? "Upload the client's BOQ spreadsheet above, or add lines by hand." : "No lines yet."}</td></tr>}
            </tbody>
          </table>
        </div>
        {!readOnly && (
          <div className="flex flex-wrap gap-2 border-t border-line-2 px-4 py-3">
            {mode === "quote" && catalog.length > 0 && (
              <select className="input h-11 w-auto" value="" aria-label="Add from price list" onChange={(e) => { const c = catalog.find((x) => x.id === e.target.value); if (c) add({ description: c.name, note: c.description, unit: c.unit, unit_price: c.price, taxable: c.taxable, catalog_item_id: c.id }); }}>
                <option value="">+ Add from price list</option>{catalog.map((c) => <option key={c.id} value={c.id}>{c.name} — {money(c.price, currency)}</option>)}
              </select>
            )}
            <button type="button" className="btn-secondary" onClick={() => add({})}>+ Custom line</button>
          </div>
        )}
      </section>

      {mode === "quote" && costing && (
        <section className="card overflow-hidden border-dashed" aria-label="Internal costing">
          <button type="button" onClick={() => setShowCost((v) => !v)} aria-expanded={showCost}
            className="flex w-full flex-wrap items-center justify-between gap-2 px-5 py-4 text-left hover:bg-canvas">
            <span>
              <span className="font-bold">Costing and profit</span>
              <span className="ml-2 rounded-full bg-warn-soft px-2 py-0.5 text-xs font-semibold text-warn">Internal — never shown to the client</span>
            </span>
            <span className="text-[15px] tabular-nums text-muted">
              {cs.cost > 0 ? <>Profit {money(cs.profit, currency)} · margin {cs.marginPct ?? 0}% · markup {cs.markupPct ?? 0}%</> : "Add your costs to see profit"} <span aria-hidden="true">{showCost ? "▴" : "▾"}</span>
            </span>
          </button>
          {showCost && (
            <div className="flex flex-col gap-4 border-t border-line-2 p-5">
              <fieldset className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7" disabled={readOnly}>
                <legend className="sr-only">Landed cost settings</legend>
                <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Exchange rate<input type="number" min="0" step="any" className="input px-2 text-right" value={costSet.fxRate} onChange={(e) => setSetting({ fxRate: Number(e.target.value) })} title={`${currency} per unit of the currency you buy in; 1 if you buy in ${currency}`} /></label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Freight %<input type="number" min="0" step="any" className="input px-2 text-right" value={costSet.freightPct} onChange={(e) => setSetting({ freightPct: Number(e.target.value) })} /></label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Insurance %<input type="number" min="0" step="any" className="input px-2 text-right" value={costSet.insurancePct} onChange={(e) => setSetting({ insurancePct: Number(e.target.value) })} /></label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Import duty %<input type="number" min="0" step="any" className="input px-2 text-right" value={costSet.dutyPct} onChange={(e) => setSetting({ dutyPct: Number(e.target.value) })} /></label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-muted">Clearing &amp; handling %<input type="number" min="0" step="any" className="input px-2 text-right" value={costSet.handlingPct} onChange={(e) => setSetting({ handlingPct: Number(e.target.value) })} /></label>
                <label className="col-span-2 flex flex-col gap-1 text-xs font-semibold text-muted sm:col-span-1 lg:col-span-2">Target
                  <span className="flex gap-1">
                    <select className="input w-auto px-1.5" value={costSet.basis} onChange={(e) => setSetting({ basis: e.target.value as CostSettings["basis"] })} aria-label="Target basis"><option value="margin">margin</option><option value="markup">markup</option></select>
                    <input type="number" min="0" step="any" className="input min-w-0 px-2 text-right" value={costSet.targetPct} onChange={(e) => setSetting({ targetPct: Number(e.target.value) })} aria-label="Target percent" />
                  </span>
                </label>
              </fieldset>
              <p className="text-sm text-muted">Landed cost = purchase × exchange rate, plus freight and insurance, duty on that, clearing and handling, and any other cost per unit. <strong>Margin</strong> is profit as a share of the price; <strong>markup</strong> is profit added on top of cost — a 25% markup is a 20% margin.</p>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-[15px]">
                  <thead><tr className="text-left text-[13px] text-muted">
                    <th className="min-w-[200px] py-2 pr-2 font-semibold">Item</th><th className="w-16 px-2 text-right font-semibold">Qty</th>
                    <th className="w-32 px-2 text-right font-semibold">Purchase / unit</th><th className="w-28 px-2 text-right font-semibold">Other / unit</th>
                    <th className="w-32 px-2 text-right font-semibold">Landed / unit</th><th className="w-28 px-2 text-right font-semibold">Price</th>
                    <th className="w-20 px-2 text-right font-semibold">Margin</th><th className="w-20 px-2 text-right font-semibold">Markup</th><th className="w-32 pl-2 text-right font-semibold">Profit</th>
                  </tr></thead>
                  <tbody>
                    {lines.map((l, i) => {
                      const row = cs.rows[i];
                      return (
                        <tr key={i} className={`border-t border-line-2 ${row?.belowCost ? "bg-bad-soft" : ""}`}>
                          <td className="py-2 pr-2 font-semibold leading-snug" title={l.description}>{l.description || <span className="text-muted">Line {i + 1}</span>}</td>
                          <td className="px-2 text-right tabular-nums">{l.qty}</td>
                          <td className="px-2 py-1.5"><input type="number" min="0" step="any" className={num} value={costs[i]?.purchase || ""} placeholder="0" onChange={(e) => setCost(i, { purchase: Number(e.target.value) })} aria-label={`Purchase cost for ${l.description || `line ${i + 1}`}`} disabled={readOnly} /></td>
                          <td className="px-2 py-1.5"><input type="number" min="0" step="any" className={num} value={costs[i]?.other || ""} placeholder="0" onChange={(e) => setCost(i, { other: Number(e.target.value) })} aria-label={`Other cost per unit for ${l.description || `line ${i + 1}`}`} disabled={readOnly} /></td>
                          <td className="px-2 text-right tabular-nums">{row?.costed ? money(row.unitCost, currency) : "—"}</td>
                          <td className="px-2 text-right tabular-nums">{money(l.unit_price, currency)}</td>
                          <td className={`px-2 text-right tabular-nums ${row?.costed && (row.marginPct ?? 0) < cs.targetMarginPct - 0.05 ? "font-semibold text-bad" : ""}`}>{row?.marginPct != null ? `${row.marginPct}%` : "—"}</td>
                          <td className="px-2 text-right tabular-nums">{row?.markupPct != null ? `${row.markupPct}%` : "—"}</td>
                          <td className="pl-2 text-right font-semibold tabular-nums">{row?.costed ? money(row.lineRevenue - row.lineCost, currency) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-[15px] tabular-nums">
                  <span>Cost <strong>{money(cs.cost, currency)}</strong></span>
                  <span>Revenue <strong>{money(cs.revenue, currency)}</strong>{discount > 0 ? <span className="text-muted"> after {discount}% discount</span> : null}</span>
                  <span>Gross profit <strong className={cs.profit < 0 ? "text-bad" : "text-money-ink"}>{money(cs.profit, currency)}</strong></span>
                  <span>Margin <strong>{cs.marginPct ?? 0}%</strong> · Markup <strong>{cs.markupPct ?? 0}%</strong></span>
                </div>
                {!readOnly && <button type="button" className="btn-soft" onClick={applyTarget} disabled={!cs.rows.some((r) => r.targetPrice)}>Set prices to {costSet.targetPct}% {costSet.basis}</button>}
              </div>
              {(cs.belowCost > 0 || cs.belowTarget > 0 || cs.uncosted > 0) && (
                <ul className="flex flex-col gap-1 text-sm">
                  {cs.belowCost > 0 && <li className="font-semibold text-bad">{cs.belowCost} line{cs.belowCost === 1 ? " is" : "s are"} priced below landed cost.</li>}
                  {cs.belowTarget > 0 && <li className="text-warn">{cs.belowTarget} line{cs.belowTarget === 1 ? " is" : "s are"} under your {cs.targetMarginPct}% margin target.</li>}
                  {cs.uncosted > 0 && <li className="text-muted">{cs.uncosted} line{cs.uncosted === 1 ? " has" : "s have"} no cost yet and {cs.uncosted === 1 ? "is" : "are"} left out of the profit figures.</li>}
                </ul>
              )}
            </div>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-start gap-4">
        {mode === "quote" ? (
          <section className="card flex flex-[1_1_320px] flex-col gap-3 p-5">
            <div className="grid grid-cols-2 gap-3">
              <label className="label">Discount (%)<input type="number" min="0" max="100" step="0.1" className="input" value={discount} onChange={(e) => { setDiscount(Number(e.target.value)); setDirty(true); }} disabled={readOnly} /></label>
              <label className="label">Valid until / due<input type="date" className="input" value={due} onChange={(e) => { setDue(e.target.value); setDirty(true); }} disabled={readOnly} /></label>
            </div>
            {ex && (
              <div className="grid grid-cols-2 gap-3">
                <label className="label">Incoterm
                  <select className="input" value={ex.incoterm ?? ""} onChange={(e) => { setEx({ ...ex, incoterm: (e.target.value || null) as QuoteExtras["incoterm"] }); setDirty(true); }} disabled={readOnly}>
                    <option value="">None</option>{INCOTERMS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>
                <label className="label">Named place<input className="input" value={ex.delivery_place ?? ""} placeholder="e.g. Onne Port, Rivers" onChange={(e) => { setEx({ ...ex, delivery_place: e.target.value }); setDirty(true); }} disabled={readOnly} maxLength={200} /></label>
                <label className="label">Delivery / lead time<input className="input" value={ex.lead_time ?? ""} placeholder="e.g. 6–8 weeks from order" onChange={(e) => { setEx({ ...ex, lead_time: e.target.value }); setDirty(true); }} disabled={readOnly} maxLength={200} /></label>
                <label className="label">Warranty<input className="input" value={ex.warranty ?? ""} placeholder="e.g. 12 months from delivery" onChange={(e) => { setEx({ ...ex, warranty: e.target.value }); setDirty(true); }} disabled={readOnly} maxLength={2000} /></label>
              </div>
            )}
            <label className="label">Terms<textarea rows={4} className="textarea" value={termsText} onChange={(e) => { setTerms(e.target.value); setDirty(true); }} placeholder="e.g. 70% mobilisation on acceptance, 30% on commissioning. Prices valid for 30 days." disabled={readOnly} /></label>
          </section>
        ) : <div className="flex-[1_1_320px]" />}
        <section aria-label="Totals" className="flex flex-[1_1_300px] flex-col gap-2.5 rounded-2xl bg-ink p-5 tabular-nums text-white">
          {mode === "quote" ? (
            <>
              <div className="flex justify-between"><span className="text-[#b9bccb]">Subtotal</span><span>{money(t.subtotal, currency)}</span></div>
              {t.discount > 0 && <div className="flex justify-between"><span className="text-[#b9bccb]">Discount ({discount}%)</span><span>−{money(t.discount, currency)}</span></div>}
              <div className="flex justify-between"><span className="text-[#b9bccb]">{taxLabel} {vatRate}%</span><span>{money(t.vat, currency)}</span></div>
              <div className="flex items-baseline justify-between border-t border-[#2e3142] pt-3"><span className="font-semibold">Total</span><span className="font-display text-3xl font-extrabold text-[#6ee7b7]">{money(t.total, currency)}</span></div>
            </>
          ) : (
            <>
              {showUsd && <div className="flex justify-between"><span className="text-[#b9bccb]">USD part</span><span>{money(ts.usd, "USD")}</span></div>}
              {showUsd && <div className="flex justify-between"><span className="text-[#b9bccb]">{currency} part</span><span>{money(ts.local, currency)}</span></div>}
              <div className="flex items-baseline justify-between gap-3 border-t border-[#2e3142] pt-3"><span className="font-semibold">Tender sum{showUsd ? ` (${currency} equivalent)` : ""}</span><span className="font-display text-xl font-extrabold md:text-2xl text-[#6ee7b7]">{money(ts.localEquivalent, currency)}</span></div>
              {showUsd && <div className="text-sm text-[#b9bccb]">At {(fxRate ?? 0).toLocaleString("en")} {currency} per USD</div>}
            </>
          )}
          {!readOnly && <button type="button" onClick={save} disabled={!dirty || pending} className="btn mt-2 bg-white text-ink hover:bg-[#eef0f5]">{pending ? "Saving…" : dirty ? "Save" : msg ?? "Saved"}</button>}
        </section>
      </div>
    </div>
  );
}
