"use client";
import { useMemo, useState, useTransition } from "react";
import { computeTotals, tenderSum } from "@/lib/calc/totals";
import { money } from "@/lib/format";
import { saveLines } from "@/app/(app)/documents/actions";

export type LineRow = { section: string | null; ref_no: string | null; description: string; note: string | null; unit: string; qty: number; unit_price: number; unit_price_usd: number; taxable: boolean; catalog_item_id: string | null };

export function LinesEditor({ docId, mode, initial, catalog, vatRate, taxLabel = "Tax", currency, discountPct, terms, dueDate, fxRate, readOnly }: {
  docId: string; mode: "quote" | "tender"; initial: LineRow[]; catalog: { id: string; name: string; description: string | null; unit: string; price: number; taxable: boolean }[];
  vatRate: number; taxLabel?: string; currency: string; discountPct: number; terms: string | null; dueDate: string | null; fxRate?: number; readOnly?: boolean;
}) {
  const [lines, setLines] = useState<LineRow[]>(initial);
  const [discount, setDiscount] = useState(discountPct);
  const [termsText, setTerms] = useState(terms ?? "");
  const [due, setDue] = useState(dueDate ?? "");
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const t = useMemo(() => computeTotals(lines, { discountPct: discount, vatRate }), [lines, discount, vatRate]);
  const ts = useMemo(() => tenderSum(lines, fxRate ?? 1), [lines, fxRate]);
  const set = (i: number, patch: Partial<LineRow>) => { setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x))); setDirty(true); };
  const add = (row: Partial<LineRow>) => { setLines((l) => [...l, { section: null, ref_no: null, description: "", note: null, unit: "each", qty: 1, unit_price: 0, unit_price_usd: 0, taxable: true, catalog_item_id: null, ...row }]); setDirty(true); };
  const save = () => start(async () => {
    try { await saveLines(docId, JSON.stringify({ lines: lines.filter((l) => l.description.trim()), discount_pct: discount, terms: termsText, due_date: due || null })); setDirty(false); setMsg("Saved"); }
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
                {!readOnly && <button type="button" className="h-11 w-9 flex-none text-xl text-muted" aria-label="Remove line" onClick={() => { setLines((x) => x.filter((_, j) => j !== i)); setDirty(true); }}>×</button>}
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
                  <td className="py-2 pr-2">{!readOnly && <button type="button" className="h-10 w-8 text-muted hover:text-bad" aria-label="Remove line" onClick={() => { setLines((x) => x.filter((_, j) => j !== i)); setDirty(true); }}>×</button>}</td>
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

      <div className="flex flex-wrap items-start gap-4">
        {mode === "quote" ? (
          <section className="card flex flex-[1_1_320px] flex-col gap-3 p-5">
            <div className="grid grid-cols-2 gap-3">
              <label className="label">Discount (%)<input type="number" min="0" max="100" step="0.1" className="input" value={discount} onChange={(e) => { setDiscount(Number(e.target.value)); setDirty(true); }} disabled={readOnly} /></label>
              <label className="label">Valid until / due<input type="date" className="input" value={due} onChange={(e) => { setDue(e.target.value); setDirty(true); }} disabled={readOnly} /></label>
            </div>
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
