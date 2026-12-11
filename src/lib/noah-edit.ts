import { z } from "zod";

/**
 * Noah editing a document from a typed or spoken instruction ("make the summary shorter", "add a warranty
 * section", "give a 5% discount", "remove the mobilisation line").
 *
 *   1. plan:  the model turns the instruction into a few small operations (schema below)
 *   2. apply: code applies the structural ones (move, rename, delete, fields, lines) — `applyOps`, pure
 *   3. write: the model writes only the sections that need new wording, under the drafting rules
 *
 * Prices, totals and dates are never written by the model as prose; they are set as fields/lines and
 * worked out in code.
 */

export const EDIT_FIELDS = ["title", "discount_pct", "due_date", "terms", "incoterm", "delivery_place", "lead_time", "warranty"] as const;
export type EditField = (typeof EDIT_FIELDS)[number];
export const INCOTERMS = ["EXW", "FCA", "FAS", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"] as const;

/** One operation. Flat so it works with strict structured output; unused fields are "" or -1. */
export const OpSchema = z.object({
  op: z.enum(["rewrite", "add", "delete", "rename", "move", "set_field", "update_line", "remove_line", "add_line", "add_catalog_line"]),
  sectionId: z.string().describe("Section to change (rewrite, delete, rename, move); empty otherwise"),
  afterSectionId: z.string().describe("For add/move: put it after this section id; empty = at the start"),
  heading: z.string().describe("For add/rename: the heading; empty otherwise"),
  instruction: z.string().describe("For rewrite/add: exactly what to write or change in that one section, in full sentences"),
  field: z.enum(["", ...EDIT_FIELDS]).describe("For set_field: which field"),
  value: z.string().describe("For set_field: new value (discount as a number, due_date as YYYY-MM-DD, incoterm as a code)"),
  line: z.number().int().describe("For update_line/remove_line: line number as shown (1-based); -1 otherwise"),
  description: z.string().describe("For add_line/update_line: item description; empty to keep"),
  qty: z.number().describe("For add_line/update_line: quantity; -1 to keep"),
  unitPrice: z.number().describe("For add_line/update_line: unit price; -1 to keep. Only numbers the user gave"),
  catalogId: z.string().describe("For add_catalog_line: the price-list id (C1, C2…)"),
});
export const PlanSchema = z.object({
  summary: z.string().describe("One sentence saying what you will change, or why you can't, in plain words"),
  ops: z.array(OpSchema).max(20),
});
export type Op = z.infer<typeof OpSchema>;

export type Para = { text: string; sources: string[] };
export type Section = { id: string; heading: string; paragraphs: Para[]; bullets: Para[]; gaps: string[]; table?: { title: string; columns: string[]; rows: { cells: string[]; sources: string[] }[] } };
export type Line = { section: string | null; ref_no: string | null; description: string; note: string | null; unit: string; qty: number; unit_price: number; unit_price_usd: number; taxable: boolean; catalog_item_id: string | null };
export type Fields = { title: string; discount_pct: number; due_date: string | null; terms: string | null; incoterm: string | null; delivery_place: string | null; lead_time: string | null; warranty: string | null };
export type Snapshot = { sections: Section[]; fields: Fields; lines: Line[] };
export type CatalogItem = { id: string; name: string; description: string | null; unit: string; price: number; taxable: boolean };
export type Write = { sectionId: string; heading: string; instruction: string; isNew: boolean };

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "section";
const text = (s: Section) => [...s.paragraphs.map((p) => p.text), ...s.bullets.map((b) => b.text)].join(" ");

/** The document as the planner sees it: short and numbered, so the model can point at things. */
export function outlineForPlanner(snap: Snapshot, catalog: CatalogItem[]) {
  return {
    sections: snap.sections.map((s) => ({ id: s.id, heading: s.heading, preview: text(s).slice(0, 320), hasTable: !!s.table })),
    fields: snap.fields,
    lines: snap.lines.map((l, i) => ({ line: i + 1, description: l.description, qty: l.qty, unit: l.unit, unitPrice: l.unit_price })),
    priceList: catalog.slice(0, 60).map((c, i) => ({ id: `C${i + 1}`, name: c.name, unit: c.unit, price: c.price })),
  };
}

/**
 * Apply the structural operations in code. Returns the new snapshot, the sections the model still has to
 * (re)write, and a plain-words list of what changed. Invalid operations are skipped, never guessed.
 */
export function applyOps(snap: Snapshot, ops: Op[], opts: { priced: boolean; catalog: CatalogItem[]; technicalEnvelope?: boolean }) {
  const sections = snap.sections.map((s) => ({ ...s }));
  const fields = { ...snap.fields };
  const lines = snap.lines.map((l) => ({ ...l }));
  const writes: Write[] = [];
  const changes: string[] = [];
  const findIdx = (id: string) => sections.findIndex((s) => s.id === id);
  const heading = (id: string) => sections[findIdx(id)]?.heading ?? id;
  const removedLines = new Set<number>();

  for (const o of ops) {
    switch (o.op) {
      case "rewrite": {
        const i = findIdx(o.sectionId);
        if (i < 0 || !o.instruction.trim()) break;
        if (!writes.some((w) => w.sectionId === o.sectionId)) writes.push({ sectionId: o.sectionId, heading: sections[i].heading, instruction: o.instruction.trim(), isNew: false });
        else writes.find((w) => w.sectionId === o.sectionId)!.instruction += ` Also: ${o.instruction.trim()}`;
        changes.push(`Rewrote “${sections[i].heading}”`);
        break;
      }
      case "add": {
        const h = o.heading.trim();
        if (!h) break;
        let id = slug(h); let n = 2;
        while (findIdx(id) >= 0) id = `${slug(h)}_${n++}`;
        const at = o.afterSectionId ? findIdx(o.afterSectionId) + 1 : 0;
        sections.splice(at <= 0 && o.afterSectionId ? sections.length : at, 0, { id, heading: h, paragraphs: [], bullets: [], gaps: [] });
        writes.push({ sectionId: id, heading: h, instruction: o.instruction.trim() || `Write the "${h}" section.`, isNew: true });
        changes.push(`Added “${h}”`);
        break;
      }
      case "delete": {
        const i = findIdx(o.sectionId);
        if (i < 0 || sections.length <= 1) break;
        changes.push(`Removed “${sections[i].heading}”`);
        sections.splice(i, 1);
        break;
      }
      case "rename": {
        const i = findIdx(o.sectionId);
        if (i < 0 || !o.heading.trim()) break;
        changes.push(`Renamed “${sections[i].heading}” to “${o.heading.trim()}”`);
        sections[i] = { ...sections[i], heading: o.heading.trim() };
        break;
      }
      case "move": {
        const i = findIdx(o.sectionId);
        if (i < 0 || o.sectionId === o.afterSectionId) break;
        const [s] = sections.splice(i, 1);
        const after = o.afterSectionId ? findIdx(o.afterSectionId) : -1;
        if (o.afterSectionId && after < 0) { sections.splice(i, 0, s); break; }
        sections.splice(after + 1, 0, s);
        changes.push(`Moved “${s.heading}”${o.afterSectionId ? ` after “${heading(o.afterSectionId)}”` : " to the start"}`);
        break;
      }
      case "set_field": {
        const f = o.field as EditField | "";
        const v = o.value.trim();
        if (!f) break;
        if (f !== "title" && !opts.priced) break;
        if (f === "discount_pct") {
          const n = Number(v.replace("%", ""));
          if (!Number.isFinite(n) || n < 0 || n > 100) break;
          fields.discount_pct = n; changes.push(`Discount set to ${n}%`);
        } else if (f === "due_date") {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) break;
          fields.due_date = v; changes.push(`Valid until / due date set to ${v}`);
        } else if (f === "incoterm") {
          const code = v.toUpperCase();
          if (code && !(INCOTERMS as readonly string[]).includes(code)) break;
          fields.incoterm = code || null; changes.push(code ? `Incoterm set to ${code}` : "Incoterm removed");
        } else if (f === "title") {
          if (!v) break;
          fields.title = v.slice(0, 200); changes.push(`Title changed to “${fields.title}”`);
        } else {
          (fields as Record<string, unknown>)[f] = v || null;
          const label = { terms: "Terms", delivery_place: "Delivery place", lead_time: "Delivery time", warranty: "Warranty" }[f];
          changes.push(v ? `${label} updated` : `${label} removed`);
        }
        break;
      }
      case "update_line": {
        if (!opts.priced) break;
        const i = o.line - 1;
        if (i < 0 || i >= lines.length || removedLines.has(i)) break;
        const before = lines[i];
        const next = { ...before };
        if (o.description.trim()) next.description = o.description.trim();
        if (o.qty >= 0) next.qty = o.qty;
        if (o.unitPrice >= 0) next.unit_price = Math.round(o.unitPrice * 100) / 100;
        lines[i] = next;
        const bits = [
          next.description !== before.description ? "description" : "",
          next.qty !== before.qty ? `quantity ${before.qty} → ${next.qty}` : "",
          next.unit_price !== before.unit_price ? `unit price ${before.unit_price} → ${next.unit_price}` : "",
        ].filter(Boolean);
        if (bits.length) changes.push(`Line ${o.line} (${before.description}): ${bits.join(", ")}`);
        break;
      }
      case "remove_line": {
        if (!opts.priced) break;
        const i = o.line - 1;
        if (i < 0 || i >= lines.length || removedLines.has(i)) break;
        removedLines.add(i);
        changes.push(`Removed line ${o.line} (${lines[i].description})`);
        break;
      }
      case "add_line": {
        if (!opts.priced || !o.description.trim() || o.unitPrice < 0) break;
        lines.push({ section: null, ref_no: null, description: o.description.trim(), note: null, unit: "each", qty: o.qty >= 0 ? o.qty : 1, unit_price: Math.round(o.unitPrice * 100) / 100, unit_price_usd: 0, taxable: true, catalog_item_id: null });
        changes.push(`Added line “${o.description.trim()}”`);
        break;
      }
      case "add_catalog_line": {
        if (!opts.priced) break;
        const k = Number(o.catalogId.replace(/^C/i, "")) - 1;
        const c = opts.catalog[k];
        if (!c) break;
        lines.push({ section: null, ref_no: null, description: c.description ? `${c.name} — ${c.description}` : c.name, note: null, unit: c.unit, qty: o.qty >= 0 ? o.qty : 1, unit_price: c.price, unit_price_usd: 0, taxable: c.taxable, catalog_item_id: c.id });
        changes.push(`Added “${c.name}” from your price list`);
        break;
      }
    }
  }
  const keptLines = lines.filter((_, i) => !removedLines.has(i));
  // Rewrites of sections that were later removed are dropped.
  const liveWrites = writes.filter((w) => sections.some((s) => s.id === w.sectionId));
  return { after: { sections, fields, lines: keptLines } as Snapshot, writes: liveWrites, changes };
}

/** Which sections differ between two versions (for highlighting what Noah changed). */
export function changedSectionIds(before: Section[], after: Section[]) {
  const old = new Map(before.map((s) => [s.id, JSON.stringify(s)]));
  return after.filter((s) => old.get(s.id) !== JSON.stringify(s)).map((s) => s.id);
}
