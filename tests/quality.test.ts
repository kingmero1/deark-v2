import { describe, expect, it } from "vitest";
import { evaluate, readiness } from "../src/lib/quality";
import { PROPOSAL_STANDARD, TENDER_TECH_STANDARD, requiredSections, requiredTable } from "../src/lib/standards";
import { standardOutline } from "../src/lib/jobs/outline";

const para = (n: number, extra = "") => ({ text: `${extra} ${"We will plan, deliver and check the work carefully for the client. ".repeat(n)}`.trim(), sources: [] as string[] });

function fullProposal() {
  const outline = standardOutline(PROPOSAL_STANDARD, "standard");
  const sections = requiredSections(PROPOSAL_STANDARD, "standard").map((s) => {
    const t = requiredTable(PROPOSAL_STANDARD, s.id, "standard");
    return {
      id: s.id, heading: s.heading, paragraphs: [para(Math.ceil((outline.find((o) => o.id === s.id)!.words ?? 200) / 11), "Halcyon Alpha and Bravo offshore platforms need weekly diesel supply for twelve months, with emergency deliveries.")], bullets: [],
      ...(t ? { table: { title: t.title, columns: t.columns, rows: [{ cells: t.columns.map(() => "x"), sources: ["fact-1"] }] } } : {}),
    };
  });
  return { outline, sections };
}

describe("DEARK quality score", () => {
  it("a complete, specific proposal is a submission candidate with no critical issues", () => {
    const { outline, sections } = fullProposal();
    const q = evaluate({ kind: "proposal", length: "standard", standard: PROPOSAL_STANDARD, title: "Offshore diesel supply", clientName: "Halcyon Gas", sections, outline, check: { untraced: 0 }, hasLogo: true,
      clientRequest: "We need weekly diesel supply to our two offshore platforms, Halcyon Alpha and Bravo, for twelve months with emergency deliveries." });
    expect(q.criticals).toEqual([]);
    expect(q.score).toBeGreaterThanOrEqual(85);
    expect(["Submission candidate", "Premium quality"]).toContain(q.readiness.label);
  });

  it("flags missing mandatory sections, empty required tables and untraced figures", () => {
    const { outline, sections } = fullProposal();
    const cut = sections.filter((s) => s.id !== "methodology").map((s) => (s.id === "experience" ? { ...s, table: { ...s.table!, rows: [] } } : s));
    const q = evaluate({ kind: "proposal", length: "standard", standard: PROPOSAL_STANDARD, title: "Diesel", clientName: "Halcyon", sections: cut, outline, check: { untraced: 4 }, hasLogo: true });
    const text = q.issues.map((i) => i.text).join(" | ");
    expect(text).toContain("Missing required section: Execution methodology");
    expect(text).toContain("Relevant experience");
    expect(text).toContain("4 figures don't match");
    expect(q.score).toBeLessThan(fullScore());
  });

  it("a wrong quotation total is critical and blocks release whatever the score", () => {
    const base = { kind: "quote", length: "standard" as const, standard: null, title: "Valve maintenance", clientName: "Meridian", sections: [], number: "QT-7", issueDate: "2026-12-01", dueDate: "2026-12-31",
      terms: "Valid 30 days. Payment 30 days from invoice. Delivery to site. Warranty 12 months.", currency: "NGN", hasLogo: true,
      lines: [{ description: "Valve service", unit: "valve", qty: 10, unit_price: 100 }] };
    expect(evaluate({ ...base, storedTotal: 1075, computedTotal: 1075 }).criticals).toEqual([]);
    const bad = evaluate({ ...base, storedTotal: 1000, computedTotal: 1075 });
    expect(bad.criticals[0].text).toContain("doesn't match");
    expect(bad.readiness.label).toBe("Blocked");
  });

  it("quotations without payment terms or validity lose points", () => {
    const q = evaluate({ kind: "quote", length: "standard", standard: null, title: "Q", clientName: "M", sections: [], number: "QT-1", issueDate: "2026-12-01", dueDate: null, terms: "", currency: "NGN",
      lines: [{ description: "x", unit: "pc", qty: 1, unit_price: 5 }], storedTotal: 5, computedTotal: 5 });
    const t = q.issues.map((i) => i.text).join(" | ");
    expect(t).toContain("payment terms");
    expect(t).toContain("validity date");
  });

  it("tenders: unanswered mandatory requirements and prices in the technical envelope are critical", () => {
    const q = evaluate({ kind: "tender", length: "standard", standard: TENDER_TECH_STANDARD, title: "ITT", clientName: "Seabird", sections: [], hasLogo: true,
      requirements: [{ mandatory: true, status: "gap", clause: "2.8", text: "Equipment list" }, { mandatory: true, status: "met", text: "ISO" }],
      pricesInTechnical: ["₦1,850,000"] });
    expect(q.criticals.map((c) => c.text).join(" ")).toMatch(/mandatory requirement is not addressed \(e\.g\. 2\.8\).*prices/);
  });

  it("readiness bands follow the standard", () => {
    expect(readiness(96, false).label).toBe("Premium quality");
    expect(readiness(80, false).label).toBe("Professional draft");
    expect(readiness(65, false).label).toBe("Preliminary draft");
    expect(readiness(40, false).label).toBe("Incomplete");
    expect(readiness(99, true).label).toBe("Blocked");
  });
});

function fullScore() {
  const { outline, sections } = fullProposal();
  return evaluate({ kind: "proposal", length: "standard", standard: PROPOSAL_STANDARD, title: "Diesel", clientName: "Halcyon", sections, outline, check: { untraced: 0 }, hasLogo: true }).score;
}

import { writingStyle } from "@/lib/quality";
describe("writing style", () => {
  it("flags We-will monotony and hedging", () => {
    const st = writingStyle([
      "We will confirm the allocation with your team before the supply plan is final.",
      "We will agree the receiving windows with each platform before any sailing.",
      "We will assess marine access as a factor and will not assume an equal split.",
      "Each delivery carries a batch certificate traced to the loading tank and vessel.",
    ]);
    expect(st.weOpen).toBe(0.75);
    expect(st.weWill).toBe(3);
    expect(st.hedges).toBeGreaterThanOrEqual(3);
  });
});
