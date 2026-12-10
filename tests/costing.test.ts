import { describe, expect, it } from "vitest";
import { costingSummary, DEFAULT_COST_SETTINGS, landedUnitCost, marginPct, marginToMarkup, markupPct, markupToMargin, priceForTarget } from "../src/lib/calc/costing";

describe("quote costing", () => {
  it("builds landed cost from purchase, freight, insurance, duty, handling and other", () => {
    const s = { ...DEFAULT_COST_SETTINGS, fxRate: 1500, freightPct: 8, insurancePct: 2, dutyPct: 10, handlingPct: 3 };
    const u = landedUnitCost({ purchase: 100, other: 5000 }, s);
    expect(u.base).toBe(150000);
    expect(u.freightInsurance).toBe(15000);      // 10% of base
    expect(u.duty).toBe(16500);                  // 10% of CIF 165,000
    expect(u.handling).toBe(4500);               // 3% of base
    expect(u.landed).toBe(150000 + 15000 + 16500 + 4500 + 5000);
  });

  it("keeps markup and margin apart", () => {
    expect(markupPct(100, 125)).toBe(25);
    expect(marginPct(100, 125)).toBe(20);
    expect(markupToMargin(25)).toBe(20);
    expect(marginToMarkup(25)).toBe(33.3);
    expect(priceForTarget(100, "markup", 25)).toBe(125);
    expect(priceForTarget(100, "margin", 25)).toBe(133.33);
    expect(priceForTarget(100, "margin", 100)).toBe(2000); // capped at 95% rather than dividing by zero
    expect(priceForTarget(0, "margin", 20)).toBe(0);
  });

  it("summarises profit after the quote discount, and flags problems", () => {
    const s = { ...DEFAULT_COST_SETTINGS, basis: "margin" as const, targetPct: 20 };
    const lines = [
      { description: "Valve", qty: 10, unit_price: 125 },
      { description: "Gasket", qty: 100, unit_price: 9 },
      { description: "Site visit", qty: 1, unit_price: 500 },
    ];
    const costs = [{ purchase: 100, other: 0 }, { purchase: 10, other: 0 }, { purchase: 0, other: 0 }];
    const sum = costingSummary(lines, costs, s, 0);
    expect(sum.revenue).toBe(1250 + 900);        // the uncosted line is left out of the profit view
    expect(sum.cost).toBe(1000 + 1000);
    expect(sum.profit).toBe(150);
    expect(sum.uncosted).toBe(1);
    expect(sum.belowCost).toBe(1);               // gasket sold under cost
    expect(sum.rows[0].marginPct).toBe(20);
    expect(sum.rows[0].markupPct).toBe(25);
    expect(sum.rows[1].targetPrice).toBe(12.5);

    const disc = costingSummary(lines.slice(0, 1), costs.slice(0, 1), s, 10);
    expect(disc.revenue).toBe(1125);
    expect(disc.rows[0].marginPct).toBe(11.1);
    // The target price allows for the discount, so after discount the margin is back to 20%.
    const p = disc.rows[0].targetPrice!;
    expect(marginPct(100, p * 0.9)).toBe(20);
  });
});
