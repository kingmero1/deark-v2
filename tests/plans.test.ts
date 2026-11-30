import { describe, expect, it } from "vitest";
import { PLANS, effectivePlan, planFor } from "../src/lib/plans";

describe("plans", () => {
  it("every paid plan stays profitable if all credits are used ($0.50/credit, 4.5% + $0.30 fees, $0.15 hosting)", () => {
    for (const p of PLANS.filter((x) => x.monthly > 0)) {
      const margin = p.monthly - p.credits * 0.5 - (p.monthly * 0.045 + 0.3) - 0.15;
      expect(margin).toBeGreaterThan(0);
    }
  });
  it("annual is 10x monthly", () => {
    for (const p of PLANS) expect(p.annual).toBe(p.monthly * 10);
  });
  it("tenders start on Pro, quotes on Free", () => {
    expect(planFor("tender").id).toBe("pro");
    expect(planFor("quote").id).toBe("free");
  });
  it("free is a one-time allowance with watermark; beta opens everything", () => {
    const free = effectivePlan("free", 5, false);
    expect(free.creditsPeriod).toBe("once");
    expect(free.watermark).toBe(true);
    expect(free.kinds).not.toContain("tender");
    const beta = effectivePlan("free", 5, true);
    expect(beta.kinds).toContain("tender");
    expect(beta.watermark).toBe(false);
    expect(beta.credits).toBe(150);
  });
});
