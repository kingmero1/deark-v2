import { describe, expect, it } from "vitest";
import { allowedNumbers, verifyParagraph } from "../src/lib/ai/verify";

describe("verifyParagraph", () => {
  const allowed = allowedNumbers(["Installed a 40 kWp system in 2024", "Inverter 10 kW ₦1,250,000"]);
  const ids = new Set(["F1", "P1", "BRIEF"]);
  it("keeps traced figures and valid sources", () => {
    const r = verifyParagraph({ text: "We installed a 40 kWp hybrid system in 2024.", sources: ["F1"] }, ids, allowed);
    expect(r.untraced).toEqual([]);
    expect(r.unsupported).toBe(false);
  });
  it("flags invented money and percentages", () => {
    const r = verifyParagraph({ text: "This cuts diesel costs by 60% and saves ₦4,000,000 a year.", sources: ["F1"] }, ids, allowed);
    expect(r.untraced.length).toBe(2);
    expect(r.text).toContain("[needs info: confirm this figure]");
  });
  it("drops unknown source ids", () => {
    const r = verifyParagraph({ text: "We are certified.", sources: ["F99"] }, ids, allowed);
    expect(r.invalidSources).toEqual(["F99"]);
    expect(r.unsupported).toBe(true);
  });
});

describe("verifyParagraph in other currencies", () => {
  const allowed = allowedNumbers(["Maintenance plan £480 per year", "Inverter KES 125,000"]);
  const ids = new Set(["F1"]);
  it("accepts figures from the price list in any currency", () => {
    expect(verifyParagraph({ text: "The maintenance plan costs £480 a year and the inverter KES 125,000.", sources: ["F1"] }, ids, allowed).untraced).toEqual([]);
  });
  it("flags invented euro and rupee amounts", () => {
    expect(verifyParagraph({ text: "Savings of €12,000 or ₹900,000 a year.", sources: ["F1"] }, ids, allowed).untraced.length).toBe(2);
  });
});

describe("standards are not money", () => {
  it("does not flag ISO or API standard numbers as untraced figures", async () => {
    const { verifyParagraph } = await import("../src/lib/ai/verify");
    const v = verifyParagraph({ text: "We work to ISO 9001 and API 5L, and certify to ISO 45001.", sources: [] }, new Set(), new Set());
    expect(v.untraced).toEqual([]);
  });
});
