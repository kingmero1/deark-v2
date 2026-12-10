import { describe, expect, it } from "vitest";
import { findPrices, renderDocumentHtml, countGaps } from "../src/lib/export/render";

describe("envelope guard", () => {
  it("finds currency amounts", () => {
    expect(findPrices("Our rate is ₦2,150,000 per repair and $4,800 for materials").length).toBe(2);
  });
  it("finds amounts in other currencies", () => {
    expect(findPrices("Total £12,000, KES 450,000 and 3,000 EUR").length).toBe(3);
  });
  it("ignores standards like ISO 9001 and API 5L", () => {
    expect(findPrices("ISO 9001:2015 and ISO 45001 certified; pipe to API 5L X52, ASME B31G assessment, 9 ASNT Level II technicians.")).toEqual([]);
  });
  it("ignores plain technical numbers", () => {
    expect(findPrices("A crew of 6 will inspect 48 km of 12-inch pipeline in 2027.")).toEqual([]);
  });
});

describe("renderDocumentHtml", () => {
  const base = {
    workspace: { name: "Okoro <Solar>", brand_color: "#0E3B5C", vat_rate: 7.5, tax_label: "VAT" },
    client: { name: "Bayelsa Health Trust", address: null, email: null },
    lines: [{ section: null, ref_no: null, description: "Panel", note: null, unit: "each", qty: 2, unit_price: 100, unit_price_usd: 0, taxable: true }],
  };
  it("prints the uploaded letterhead instead of the standard header", () => {
    const doc = { kind: "quote", title: "QT", number: "QT-0001", issue_date: "2026-12-10", due_date: null, currency: "USD", discount_pct: 0, terms: null, template: "modern" as const, content: null };
    const header = "data:image/png;base64,AAAA", footer = "data:image/png;base64,BBBB";
    const html = renderDocumentHtml({ ...base, workspace: { ...base.workspace, letterhead: { header, footer } }, doc });
    expect(html).toContain(`<img src="${header}"`);
    expect(html).toContain(`<img src="${footer}"`);
    expect(html).not.toContain('<header class="top">');
    expect(html).toContain("QT-0001");
    const plain = renderDocumentHtml({ ...base, doc });
    expect(plain).toContain('<header class="top">');
  });

  it("prints the revision and delivery terms on a quotation", () => {
    const html = renderDocumentHtml({ ...base, doc: { kind: "quote", title: "Valves", number: "QT-0012", issue_date: "2026-12-10", due_date: null, currency: "USD", discount_pct: 0, terms: null, template: "modern", content: null,
      revision: 2, incoterm: "FOB", delivery_place: "Onne Port", lead_time: "6–8 weeks", warranty: "12 months from delivery" } });
    expect(html).toContain("QT-0012 · Rev 2");
    expect(html).toContain("FOB Onne Port (Incoterms® 2020)");
    expect(html).toContain("6–8 weeks");
    expect(html).toContain("12 months from delivery");
  });

  it("escapes HTML and computes quote totals", () => {
    const html = renderDocumentHtml({ ...base, doc: { kind: "quote", title: "QT", number: "QT-0001", issue_date: "2026-11-30", due_date: null, currency: "NGN", discount_pct: 0, terms: null, template: "modern", content: null } });
    expect(html).toContain("Okoro &lt;Solar&gt;");
    expect(html).toContain("₦215");
  });
  it("highlights needs-info gaps", () => {
    const content = { sections: [{ id: "a", heading: "A", paragraphs: [{ text: "Cuts diesel by [needs info: litres]." }] }] };
    const html = renderDocumentHtml({ ...base, doc: { kind: "proposal", title: "P", number: null, issue_date: null, due_date: null, currency: "NGN", discount_pct: 0, terms: null, template: "classic", content } });
    expect(html).toContain('<mark class="gap">');
    expect(countGaps(content)).toBe(1);
  });
  it("puts the company logo in the header", () => {
    const logoUrl = "data:image/png;base64,iVBORw0KGgo=";
    const html = renderDocumentHtml({ ...base, workspace: { ...base.workspace, logoUrl }, doc: { kind: "quote", title: "QT", number: null, issue_date: null, due_date: null, currency: "USD", discount_pct: 0, terms: null, template: "minimal", content: null } });
    expect(html).toContain(`<img src="${logoUrl}"`);
    expect(html).toContain('class="logo-chip"');
  });
});

describe("rendering an older draft with repeated headings", () => {
  it("removes the repeated heading from the Diesel proposal example", () => {
    const content = { sections: [
      { id: "need", heading: "Understanding of your need", paragraphs: [{ text: "Understanding of your need Nadyz Energy Limited operates an exploration and production platform." }] },
      { id: "scope", heading: "Scope and deliverables", paragraphs: [{ text: "Scope and deliverables" }], bullets: [{ text: "Collect diesel from the storage facility." }] },
    ] };
    const html = renderDocumentHtml({
      workspace: { name: "Onepet Solutions Limited", brand_color: "#011D4D", vat_rate: 7.5, tax_label: "VAT", email: "bids@onepet.example" },
      client: { name: "Nadyz Energy Limited", address: null, email: null }, lines: [],
      doc: { kind: "proposal", title: "Diesel supply", number: "PR-0001", issue_date: null, due_date: null, currency: "NGN", discount_pct: 0, terms: null, template: "modern", content },
    });
    expect(html).toContain("<p>Nadyz Energy Limited operates");
    expect(html.match(/Scope and deliverables/g)).toHaveLength(1);
    expect(html).toContain("bids@onepet.example");
  });
});
