import { describe, expect, it } from "vitest";
import { applyOps, changedSectionIds, type Op, type Snapshot } from "../src/lib/noah-edit";

const op = (o: Partial<Op>): Op => ({ op: "rewrite", sectionId: "", afterSectionId: "", heading: "", instruction: "", field: "", value: "", line: -1, description: "", qty: -1, unitPrice: -1, catalogId: "", ...o });
const sec = (id: string, heading: string) => ({ id, heading, paragraphs: [{ text: `${heading} text`, sources: [] }], bullets: [], gaps: [] });
const base = (): Snapshot => ({
  sections: [sec("summary", "Executive summary"), sec("scope", "Scope of work"), sec("pricing", "Pricing")],
  fields: { title: "Valve supply", discount_pct: 0, due_date: "2027-01-10", terms: null, incoterm: null, delivery_place: null, lead_time: null, warranty: null },
  lines: [
    { section: null, ref_no: null, description: "Gate valve 6in", note: null, unit: "each", qty: 40, unit_price: 250000, unit_price_usd: 0, taxable: true, catalog_item_id: null },
    { section: null, ref_no: null, description: "Mobilisation", note: null, unit: "lot", qty: 1, unit_price: 1900000, unit_price_usd: 0, taxable: true, catalog_item_id: null },
  ],
});
const catalog = [{ id: "cat-1", name: "Installation crew", description: "per day", unit: "day", price: 350000, taxable: true }];

describe("Noah editing — applying operations", () => {
  it("queues rewrites and adds; moves, renames and deletes in code", () => {
    const r = applyOps(base(), [
      op({ op: "rewrite", sectionId: "summary", instruction: "Make it two sentences." }),
      op({ op: "add", afterSectionId: "scope", heading: "Warranty", instruction: "State a 12-month warranty." }),
      op({ op: "rename", sectionId: "scope", heading: "What we will do" }),
      op({ op: "move", sectionId: "pricing", afterSectionId: "summary" }),
      op({ op: "delete", sectionId: "nope" }),
    ], { priced: false, catalog: [] });
    expect(r.after.sections.map((s) => s.id)).toEqual(["summary", "pricing", "scope", "warranty"]);
    expect(r.after.sections.find((s) => s.id === "scope")!.heading).toBe("What we will do");
    expect(r.writes).toEqual([
      { sectionId: "summary", heading: "Executive summary", instruction: "Make it two sentences.", isNew: false },
      { sectionId: "warranty", heading: "Warranty", instruction: "State a 12-month warranty.", isNew: true },
    ]);
    expect(r.changes).toHaveLength(4);
  });

  it("never touches prices or fields on a text-only document", () => {
    const r = applyOps(base(), [op({ op: "set_field", field: "discount_pct", value: "10" }), op({ op: "remove_line", line: 1 })], { priced: false, catalog: [] });
    expect(r.after.fields.discount_pct).toBe(0);
    expect(r.after.lines).toHaveLength(2);
    expect(r.changes).toEqual([]);
  });

  it("changes fields and lines on a quote, rejecting bad values", () => {
    const r = applyOps(base(), [
      op({ op: "set_field", field: "discount_pct", value: "5%" }),
      op({ op: "set_field", field: "due_date", value: "31 Jan" }),          // not a date → skipped
      op({ op: "set_field", field: "incoterm", value: "dap" }),
      op({ op: "set_field", field: "incoterm", value: "XYZ" }),             // not an Incoterm → skipped
      op({ op: "update_line", line: 1, qty: 50 }),
      op({ op: "remove_line", line: 2 }),
      op({ op: "update_line", line: 2, unitPrice: 1 }),                     // already removed → skipped
      op({ op: "add_catalog_line", catalogId: "C1", qty: 3 }),
      op({ op: "add_line", description: "Freight", unitPrice: -1 }),       // no price given → skipped
    ], { priced: true, catalog });
    expect(r.after.fields).toMatchObject({ discount_pct: 5, due_date: "2027-01-10", incoterm: "DAP" });
    expect(r.after.lines.map((l) => [l.description, l.qty, l.unit_price])).toEqual([
      ["Gate valve 6in", 50, 250000],
      ["Installation crew — per day", 3, 350000],
    ]);
    expect(r.changes).toEqual([
      "Discount set to 5%", "Incoterm set to DAP", "Line 1 (Gate valve 6in): quantity 40 → 50",
      "Removed line 2 (Mobilisation)", "Added “Installation crew” from your price list",
    ]);
  });

  it("drops a rewrite when the section is then deleted, and never leaves a document empty", () => {
    const r = applyOps(base(), [op({ op: "rewrite", sectionId: "pricing", instruction: "x" }), op({ op: "delete", sectionId: "pricing" })], { priced: false, catalog: [] });
    expect(r.writes).toEqual([]);
    const one: Snapshot = { ...base(), sections: [sec("only", "Only")] };
    expect(applyOps(one, [op({ op: "delete", sectionId: "only" })], { priced: false, catalog: [] }).after.sections).toHaveLength(1);
  });

  it("finds the sections that changed", () => {
    const b = base().sections;
    const a = b.map((s) => (s.id === "scope" ? { ...s, heading: "New" } : s));
    expect(changedSectionIds(b, a)).toEqual(["scope"]);
  });
});
