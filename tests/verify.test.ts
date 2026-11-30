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
