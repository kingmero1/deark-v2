import { describe, expect, it } from "vitest";
import { cleanSection, stripHeading } from "../src/lib/ai/cleanup";

describe("cleanSection", () => {
  it("removes a heading repeated at the start of the first paragraph", () => {
    expect(stripHeading("Understanding of your need Nadyz Energy operates a platform.", "Understanding of your need")).toBe("Nadyz Energy operates a platform.");
    expect(stripHeading("Proposed solution: We will deliver diesel.", "Proposed solution")).toBe("We will deliver diesel.");
  });
  it("drops a paragraph that is only the heading", () => {
    const s = cleanSection({ heading: "Scope and deliverables", paragraphs: [{ text: "Scope and deliverables" }], bullets: [{ text: "Collect diesel" }] });
    expect(s.paragraphs).toEqual([]);
    expect(s.bullets).toHaveLength(1);
  });
  it("leaves normal text alone", () => {
    expect(stripHeading("Our scope covers collection and delivery.", "Scope and deliverables")).toBe("Our scope covers collection and delivery.");
  });
});
