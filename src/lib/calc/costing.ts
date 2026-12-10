/**
 * Internal costing for quotes: landed cost, markup vs gross margin, and the profit the client never sees.
 *
 *   base     = purchase price × exchange rate (quote currency per purchase-currency unit)
 *   CIF      = base × (1 + freight % + insurance %)
 *   duty     = CIF × duty %
 *   handling = base × clearing & handling %
 *   landed   = CIF + duty + handling + other cost per unit
 *
 *   markup % = profit ÷ cost      (what you add on top of cost)
 *   margin % = profit ÷ price     (what share of the price is profit)
 *   A 25% markup is only a 20% margin; a 25% margin needs a 33.3% markup.
 */
export type CostSettings = {
  fxRate: number; freightPct: number; insurancePct: number; dutyPct: number; handlingPct: number;
  basis: "margin" | "markup"; targetPct: number;
};
export type CostLine = { purchase: number; other: number };
export type PricedLine = { description: string; qty: number; unit_price: number };

export const DEFAULT_COST_SETTINGS: CostSettings = { fxRate: 1, freightPct: 0, insurancePct: 0, dutyPct: 0, handlingPct: 0, basis: "margin", targetPct: 20 };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const r1 = (n: number) => Math.round(n * 10) / 10;
const num = (n: unknown) => (Number.isFinite(Number(n)) ? Number(n) : 0);

export function landedUnitCost(c: CostLine, s: CostSettings) {
  const base = num(c.purchase) * (num(s.fxRate) || 1);
  const cif = base * (1 + (num(s.freightPct) + num(s.insurancePct)) / 100);
  const duty = cif * num(s.dutyPct) / 100;
  const handling = base * num(s.handlingPct) / 100;
  return { base: r2(base), freightInsurance: r2(cif - base), duty: r2(duty), handling: r2(handling), other: r2(num(c.other)), landed: r2(cif + duty + handling + num(c.other)) };
}

/** Price that hits the target on the chosen basis. Margin can't reach 100%. */
export function priceForTarget(cost: number, basis: CostSettings["basis"], pct: number) {
  if (cost <= 0) return 0;
  if (basis === "markup") return r2(cost * (1 + pct / 100));
  const m = Math.min(pct, 95) / 100;
  return r2(cost / (1 - m));
}

export const markupPct = (cost: number, price: number) => (cost > 0 ? r1(((price - cost) / cost) * 100) : null);
export const marginPct = (cost: number, price: number) => (price > 0 ? r1(((price - cost) / price) * 100) : null);
export const markupToMargin = (markup: number) => r1((markup / (100 + markup)) * 100);
export const marginToMarkup = (margin: number) => (margin >= 100 ? null : r1((margin / (100 - margin)) * 100));

/** Profit view for the whole quote. Revenue is after the quote discount and before sales tax. */
export function costingSummary(lines: PricedLine[], costs: CostLine[], s: CostSettings, discountPct = 0) {
  const rows = lines.map((l, i) => {
    const c = costs[i] ?? { purchase: 0, other: 0 };
    const unit = landedUnitCost(c, s);
    const costed = num(c.purchase) > 0 || num(c.other) > 0;
    const price = num(l.unit_price);
    return {
      description: l.description, qty: num(l.qty), price, costed, unitCost: unit.landed, breakdown: unit,
      lineCost: r2(unit.landed * num(l.qty)), lineRevenue: r2(price * num(l.qty) * (1 - discountPct / 100)),
      markupPct: costed ? markupPct(unit.landed, price * (1 - discountPct / 100)) : null,
      marginPct: costed ? marginPct(unit.landed, price * (1 - discountPct / 100)) : null,
      belowCost: costed && price * (1 - discountPct / 100) < unit.landed,
      targetPrice: costed ? priceForTarget(unit.landed / (1 - discountPct / 100), s.basis, s.targetPct) : null,
    };
  });
  const costedRows = rows.filter((r) => r.costed);
  const revenue = r2(costedRows.reduce((t, r) => t + r.lineRevenue, 0));
  const cost = r2(costedRows.reduce((t, r) => t + r.lineCost, 0));
  const profit = r2(revenue - cost);
  const target = s.basis === "margin" ? s.targetPct : markupToMargin(s.targetPct);
  return {
    rows, revenue, cost, profit,
    marginPct: revenue > 0 ? r1((profit / revenue) * 100) : null,
    markupPct: cost > 0 ? r1((profit / cost) * 100) : null,
    uncosted: rows.filter((r) => !r.costed && r.description.trim()).length,
    belowCost: rows.filter((r) => r.belowCost).length,
    belowTarget: costedRows.filter((r) => (r.marginPct ?? 0) < target - 0.05).length,
    targetMarginPct: target,
  };
}
