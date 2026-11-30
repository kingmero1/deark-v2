export type Line = { qty: number; unit_price: number; unit_price_usd?: number; taxable?: boolean };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Quote / invoice totals. Sales tax (VAT, GST…) applies to taxable lines after the document discount. */
export function computeTotals(lines: Line[], opts: { discountPct?: number; vatRate?: number } = {}) {
  const discountPct = Math.min(Math.max(opts.discountPct ?? 0, 0), 100);
  const vatRate = Math.max(opts.vatRate ?? 0, 0);
  let subtotal = 0, taxableBase = 0, subtotalUsd = 0;
  for (const l of lines) {
    const amount = r2(Number(l.qty) * Number(l.unit_price));
    subtotal += amount;
    if (l.taxable !== false) taxableBase += amount;
    subtotalUsd += r2(Number(l.qty) * Number(l.unit_price_usd ?? 0));
  }
  subtotal = r2(subtotal);
  const discount = r2(subtotal * discountPct / 100);
  const vat = r2(taxableBase * (1 - discountPct / 100) * vatRate / 100);
  const total = r2(subtotal - discount + vat);
  return { subtotal, discount, discountPct, vat, vatRate, total, subtotalUsd: r2(subtotalUsd) };
}

export type Buildup = { labour: number; equipment: number; materials: number; consumables: number; overheadPct: number; riskPct: number; marginPct: number };

/** Unit rate from cost components: direct cost, then overhead and risk on direct, then margin on cost. */
export function rateFromBuildup(b: Buildup) {
  const direct = b.labour + b.equipment + b.materials + b.consumables;
  const overhead = r2(direct * b.overheadPct / 100);
  const risk = r2(direct * b.riskPct / 100);
  const cost = direct + overhead + risk;
  const margin = r2(cost * b.marginPct / 100);
  return { direct, overhead, risk, cost: r2(cost), margin, rate: r2(cost + margin) };
}

/** Tender sum: USD part and local-currency part, plus the local equivalent at the tender's exchange rate (local units per USD). */
export function tenderSum(lines: Line[], fxRate: number) {
  let local = 0, usd = 0;
  for (const l of lines) { local += r2(l.qty * l.unit_price); usd += r2(l.qty * (l.unit_price_usd ?? 0)); }
  return { local: r2(local), usd: r2(usd), localEquivalent: r2(local + usd * fxRate) };
}
