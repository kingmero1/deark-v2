import { describe, expect, it, vi } from "vitest";
vi.mock("../src/lib/ai/run", () => ({ aiObject: vi.fn() }));
import { sizeFixedPlan, standardOutline, tidyOutline } from "../src/lib/jobs/outline";
import { LENGTHS, PROPOSAL_SECTIONS, lengthOf } from "../src/lib/jobs/templates";
import { PROPOSAL_STANDARD, TENDER_TECH_STANDARD, businessPlanStandard, planTypeFor, requiredSections, requiredTable } from "../src/lib/standards";

describe("outline follows the standard", () => {
  it("adds every mandatory section the planner left out, in the standard's position", () => {
    const raw = [
      { id: "summary", heading: "Executive summary", guidance: "", words: 300 },
      { id: "fuel-logistics", heading: "Fuel logistics and storage", guidance: "vessels and tanks", words: 500 },
      { id: "next", heading: "Next steps", guidance: "", words: 100 },
    ];
    const out = tidyOutline(raw, "standard", PROPOSAL_STANDARD, standardOutline(PROPOSAL_STANDARD, "standard"));
    for (const m of requiredSections(PROPOSAL_STANDARD, "standard")) expect(out.map((s) => s.id)).toContain(m.id);
    expect(out.map((s) => s.id)).toContain("fuel-logistics");
    expect(out.slice(-3).map((s) => s.id)).toEqual(["pricing", "assumptions", "next"]);
    expect(out.findIndex((s) => s.id === "requirements")).toBeLessThan(out.findIndex((s) => s.id === "scope"));
  });

  it("brief proposals drop the sections the standard only requires from Standard length up", () => {
    const brief = requiredSections(PROPOSAL_STANDARD, "brief").map((s) => s.id);
    expect(brief).not.toContain("risks");
    expect(requiredSections(PROPOSAL_STANDARD, "standard").map((s) => s.id)).toContain("risks");
  });

  it("keeps library guidance and scales words to the chosen length", () => {
    const out = tidyOutline([{ id: "methodology", heading: "How we'll deliver", guidance: "Barge schedule", words: 900 }], "detailed", PROPOSAL_STANDARD, []);
    const m = out.find((s) => s.id === "methodology")!;
    expect(m.guidance).toContain("Barge schedule");
    expect(m.guidance).toContain("Standard:");
    const total = out.reduce((t, s) => t + (s.words ?? 0), 0);
    expect(Math.abs(total - LENGTHS.detailed.words)).toBeLessThan(out.length * 60);
  });

  it("tender technical envelopes require the compliance-critical sections and tables", () => {
    const ids = requiredSections(TENDER_TECH_STANDARD, "detailed").map((s) => s.id);
    for (const id of ["requirements", "methodology", "personnel", "quality", "hse", "risks", "experience", "compliance"]) expect(ids).toContain(id);
    expect(requiredTable(TENDER_TECH_STANDARD, "experience", "detailed")?.factsOnly).toBe(true);
    expect(requiredTable(TENDER_TECH_STANDARD, "equipment", "standard")).toBeUndefined();
    expect(requiredTable(TENDER_TECH_STANDARD, "equipment", "detailed")?.columns).toContain("Owned / to be sourced");
  });

  it("business plans change with their purpose", () => {
    expect(planTypeFor("lender", "standard")).toBe("bankable");
    const bank = businessPlanStandard("bankable").sections.map((s) => s.id);
    const inv = businessPlanStandard("investor").sections.map((s) => s.id);
    expect(bank).toContain("repayment");
    expect(inv).toContain("returns");
    expect(requiredSections(businessPlanStandard("lean"), "brief").map((s) => s.id)).not.toContain("industry");
  });

  it("decks keep a fixed plan, sized to the length", () => {
    const b = sizeFixedPlan(PROPOSAL_SECTIONS, "brief")[0].words!, d = sizeFixedPlan(PROPOSAL_SECTIONS, "detailed")[0].words!;
    expect(d).toBeGreaterThan(b * 3);
    expect(lengthOf("huge")).toBe("standard");
  });
});
