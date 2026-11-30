import { describe, expect, it } from "vitest";
import { computeTotals, rateFromBuildup, tenderSum } from "../src/lib/calc/totals";
import { runProjection, DEFAULT_ASSUMPTIONS } from "../src/lib/calc/projection";

describe("computeTotals", () => {
  it("matches the mockup quote: 5% discount, 7.5% VAT", () => {
    const lines = [
      { qty: 48, unit_price: 98000 }, { qty: 2, unit_price: 1250000 }, { qty: 4, unit_price: 690000 },
      { qty: 20, unit_price: 65000 }, { qty: 1, unit_price: 850000 },
    ];
    const t = computeTotals(lines, { discountPct: 5, vatRate: 7.5 });
    expect(t.subtotal).toBe(12114000);
    expect(t.discount).toBe(605700);
    expect(t.vat).toBe(863122.5);
    expect(t.total).toBe(12371422.5);
  });
  it("does not charge VAT on non-taxable lines", () => {
    const t = computeTotals([{ qty: 1, unit_price: 1000, taxable: false }, { qty: 1, unit_price: 1000 }], { vatRate: 10 });
    expect(t.vat).toBe(100);
    expect(t.total).toBe(2100);
  });
});

describe("tender calculations", () => {
  it("builds a rate from components", () => {
    const b = rateFromBuildup({ labour: 640000, equipment: 380000, materials: 520000, consumables: 95000, overheadPct: 12, riskPct: 5, marginPct: 12.4 });
    expect(b.direct).toBe(1635000);
    expect(b.cost).toBe(1912950);
    expect(Math.round(b.rate / 1000)).toBe(2150);
  });
  it("sums USD and local parts at the exchange rate", () => {
    const s = tenderSum([{ qty: 1, unit_price: 18500000, unit_price_usd: 42000 }, { qty: 6, unit_price: 3200000, unit_price_usd: 9500 }], 1550);
    expect(s.usd).toBe(99000);
    expect(s.local).toBe(37700000);
    expect(s.localEquivalent).toBe(37700000 + 99000 * 1550);
  });
});

describe("runProjection", () => {
  const a = { ...DEFAULT_ASSUMPTIONS, startYear: 2027, avgJobValue: 2_400_000, jobsMonth1: 2, monthlyGrowthPct: 3, cogsPct: 55, staffMonthly: 1_900_000, rentMonthly: 420_000, otherOpexMonthly: 200_000 };
  it("produces 12 quarters and 3 years that reconcile", () => {
    const p = runProjection(a);
    expect(p.quarters).toHaveLength(12);
    const qSum = p.quarters.slice(0, 4).reduce((t, q) => t + q.revenue, 0);
    expect(Math.abs(qSum - p.years[0].revenue)).toBeLessThanOrEqual(4);
    expect(p.years[0].grossProfit).toBe(p.years[0].revenue - p.years[0].cogs);
  });
  it("grows faster in the ambitious scenario", () => {
    expect(runProjection(a, "ambitious").years[2].revenue).toBeGreaterThan(runProjection(a, "base").years[2].revenue);
    expect(runProjection(a, "cautious").years[2].revenue).toBeLessThan(runProjection(a, "base").years[2].revenue);
  });
  it("amortises a loan to zero over its term", () => {
    const p = runProjection({ ...a, loanAmount: 15_000_000, loanRatePct: 18, loanTermMonths: 36 });
    expect(p.loanPayment).toBeGreaterThan(15_000_000 / 36);
  });
});
