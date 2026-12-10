import { describe, expect, it } from "vitest";
import { irr, normalise, runProjection, DEFAULT_ASSUMPTIONS } from "../src/lib/calc/projection";

const full = {
  ...DEFAULT_ASSUMPTIONS, startYear: 2027, industry: "trading" as const, horizonYears: 5 as const,
  avgJobValue: 2_400_000, jobsMonth1: 2, monthlyGrowthPct: 3, cogsPct: 55, priceGrowthYearlyPct: 5,
  staffMonthly: 1_900_000, rentMonthly: 420_000, otherOpexMonthly: 200_000, opexGrowthYearlyPct: 10,
  startingCash: 20_000_000, loanAmount: 30_000_000, loanRatePct: 18, loanTermMonths: 36, taxRatePct: 30,
  capexInitial: 25_000_000, capexYearly: 5_000_000, depreciationYears: 5, debtorDays: 45, inventoryDays: 30, creditorDays: 30, discountRatePct: 15,
};

describe("full financial model", () => {
  const p = runProjection(full);

  it("covers the chosen horizon", () => {
    expect(p.years).toHaveLength(5);
    expect(p.quarters).toHaveLength(20);
    expect(p.years[4].year).toBe(2031);
  });

  it("passes every integrity check: balance sheet, cash, debt", () => {
    for (const c of p.checks.filter((c) => !("warning" in c))) expect(c, c.name).toMatchObject({ pass: true });
    for (const y of p.years) {
      expect(Math.abs(y.balance.totalAssets - (y.balance.totalLiabilities + y.balance.totalEquity))).toBeLessThanOrEqual(2);
      expect(y.cashFlow.closingCash).toBe(y.balance.cash);
    }
    expect(p.years[2].debt.closing).toBeLessThanOrEqual(1);
    expect(p.years[3].debt.opening).toBeLessThanOrEqual(1);
  });

  it("links the statements: cash flow adds up and retained earnings follow net profit", () => {
    for (const [i, y] of p.years.entries()) {
      const opening = i === 0 ? 0 : p.years[i - 1].cashFlow.closingCash;
      expect(Math.abs(opening + y.cashFlow.operating + y.cashFlow.investing + y.cashFlow.financing - y.cashFlow.closingCash)).toBeLessThanOrEqual(3);
    }
    const net = p.years.reduce((t, y) => t + y.netProfit, 0);
    expect(Math.abs(p.years[4].balance.retainedEarnings - net)).toBeLessThanOrEqual(5);
  });

  it("depreciates capex straight-line and builds EBITDA → EBIT → PBT", () => {
    const y1 = p.years[0];
    expect(y1.depreciation).toBe(5_000_000);                // 25m over 5 years
    expect(y1.ebit).toBe(y1.ebitda - y1.depreciation);
    expect(Math.abs(y1.profitBeforeTax - (y1.ebit - y1.interest))).toBeLessThanOrEqual(1);
    expect(p.years[1].depreciation).toBe(6_000_000);        // plus 5m bought in year 2
  });

  it("carries tax losses forward", () => {
    const loss = runProjection({ ...full, staffMonthly: 6_000_000, horizonYears: 5 });
    const y = loss.years;
    expect(y[0].profitBeforeTax).toBeLessThan(0);
    expect(y[0].tax).toBe(0);
    const firstProfit = y.findIndex((x) => x.profitBeforeTax > 0);
    if (firstProfit > 0) {
      const lossesBefore = -y.slice(0, firstProfit).reduce((t, x) => t + Math.min(0, x.profitBeforeTax), 0);
      expect(y[firstProfit].tax).toBeLessThan(y[firstProfit].profitBeforeTax * 0.3 + 1);
      if (y[firstProfit].profitBeforeTax <= lossesBefore) expect(y[firstProfit].tax).toBe(0);
    }
  });

  it("works out returns and ratios", () => {
    expect(p.metrics.npv).toBeTypeOf("number");
    expect(p.years[0].ratios.dscr).not.toBeNull();
    expect(p.years[0].ratios.contributionMarginPct).toBe(45);
    expect(p.years[0].ratios.breakEvenRevenue).toBeGreaterThan(0);
    expect(p.years[4].ratios.dscr).toBeNull();               // no debt service after the loan is repaid
    expect(p.metrics.peakFundingNeed).toBeGreaterThan(0);
    expect(p.checks.find((c) => c.name.startsWith("Cash never"))).toBeDefined();
  });

  it("IRR solves NPV = 0", () => {
    const r = irr([-1000, 300, 400, 500, 200])!;
    const npv = [-1000, 300, 400, 500, 200].reduce((t, f, i) => t + f / Math.pow(1 + r, i), 0);
    expect(Math.abs(npv)).toBeLessThan(0.01);
    expect(irr([100, 200])).toBeNull();
  });

  it("models subscriptions with churn", () => {
    const s = runProjection({ ...DEFAULT_ASSUMPTIONS, startYear: 2027, industry: "saas", avgJobValue: 50, jobsMonth1: 100, monthlyGrowthPct: 0, churnMonthlyPct: 5, cogsPct: 20 });
    // Customers approach new/churn = 2,000; monthly revenue approaches 2,000 × 50.
    expect(s.years[2].customersEnd).toBeGreaterThan(1600);
    expect(s.years[2].customersEnd).toBeLessThan(2000);
    expect(Math.abs(s.metrics.mrrEnd! - s.years[2].customersEnd * 50)).toBeLessThan(50);
  });

  it("scenarios and sensitivity move the right way", () => {
    const [c, b, a] = p.scenarios;
    expect(c.revenue).toBeLessThan(b.revenue);
    expect(a.revenue).toBeGreaterThan(b.revenue);
    const price = p.sensitivity.find((s) => s.driver.startsWith("Price"))!;
    expect(price.up).toBeGreaterThan(0);
    expect(price.down).toBeLessThan(0);
    const costs = p.sensitivity.find((s) => s.driver.startsWith("Operating"))!;
    expect(costs.up).toBeLessThan(0);
  });

  it("reads old saved models (first block only) as 3-year models", () => {
    const old = { startYear: 2027, avgJobValue: 1000, jobsMonth1: 10, monthlyGrowthPct: 3, cogsPct: 50, staffMonthly: 2000, rentMonthly: 0, otherOpexMonthly: 0, opexGrowthYearlyPct: 0, startingCash: 0, loanAmount: 0, loanRatePct: 0, loanTermMonths: 0, taxRatePct: 30 };
    const n = normalise(old);
    expect(n.horizonYears).toBe(3);
    expect(n.industry).toBe("general");
    const q = runProjection(old);
    expect(q.years).toHaveLength(3);
    expect(q.checks.filter((c) => !("warning" in c)).every((c) => c.pass)).toBe(true);
  });
});
