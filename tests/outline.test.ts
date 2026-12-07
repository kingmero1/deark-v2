import { describe, expect, it, vi } from "vitest";
vi.mock("../src/lib/ai/run", () => ({ aiObject: vi.fn() }));
import { tidyOutline, sizeFixedPlan } from "../src/lib/jobs/outline";
import { LENGTHS, PROPOSAL_SECTIONS, lengthOf } from "../src/lib/jobs/templates";

const fallback = sizeFixedPlan(PROPOSAL_SECTIONS, "standard");

describe("outline", () => {
  it("dedupes ids, caps sections and scales words to the length", () => {
    const raw = Array.from({ length: 20 }, (_, i) => ({ id: i % 2 ? "same" : `s${i}`, heading: `Section ${i}`, guidance: "g", words: 300 }));
    const out = tidyOutline(raw, "detailed", fallback);
    expect(out.length).toBe(LENGTHS.detailed.sections[1]);
    expect(new Set(out.map((s) => s.id)).size).toBe(out.length);
    const total = out.reduce((t, s) => t + (s.words ?? 0), 0);
    expect(Math.abs(total - LENGTHS.detailed.words)).toBeLessThan(out.length * 2);
  });
  it("falls back to the standard structure when the plan is too short", () => {
    const out = tidyOutline([{ id: "a", heading: "Only one", guidance: "", words: 100 }], "standard", fallback);
    expect(out.map((s) => s.id)).toEqual(PROPOSAL_SECTIONS.map((s) => s.id));
  });
  it("gives detailed drafts more words per section than brief ones", () => {
    const b = sizeFixedPlan(PROPOSAL_SECTIONS, "brief")[0].words!, d = sizeFixedPlan(PROPOSAL_SECTIONS, "detailed")[0].words!;
    expect(d).toBeGreaterThan(b * 3);
  });
  it("reads length safely", () => {
    expect(lengthOf("detailed")).toBe("detailed");
    expect(lengthOf("huge")).toBe("standard");
    expect(lengthOf(undefined)).toBe("standard");
  });
});
