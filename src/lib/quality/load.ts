import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { evaluate, type Quality } from "./index";
import { standardFor } from "../standards";
import { lengthOf, type SectionPlan } from "../jobs/templates";
import { computeTotals } from "../calc/totals";
import { findPrices, sectionsText } from "../export/render";

/** Gather what the quality checks need for one document and score it. */
export async function qualityFor(db: SupabaseClient, ws: { id: string; vat_rate: number | string; logo_path?: string | null }, docId: string): Promise<Quality | null> {
  const { data: doc } = await db.from("documents").select("kind, title, brief, content, number, issue_date, due_date, terms, incoterm, delivery_place, lead_time, warranty, currency, discount_pct, totals, clients(name)").eq("id", docId).eq("workspace_id", ws.id).maybeSingle();
  if (!doc || doc.kind === "projection") return null;
  const brief = (doc.brief ?? {}) as Record<string, unknown>;
  const length = lengthOf(brief.length);
  const content = (doc.content ?? {}) as { sections?: Parameters<typeof evaluate>[0]["sections"]; outline?: SectionPlan[]; check?: { unsupported?: number; untraced?: number } };
  const money = doc.kind === "quote" || doc.kind === "invoice";

  const [{ data: lines }, { data: reqs }] = await Promise.all([
    money ? db.from("line_items").select("description, unit, qty, unit_price, unit_price_usd, taxable").eq("document_id", docId).order("position") : Promise.resolve({ data: null }),
    doc.kind === "tender" ? db.from("requirements").select("clause, text, mandatory, status").eq("document_id", docId).eq("envelope", "technical") : Promise.resolve({ data: null }),
  ]);
  const computed = money && lines ? computeTotals(lines.map((l) => ({ ...l, qty: Number(l.qty), unit_price: Number(l.unit_price) })), { discountPct: Number(doc.discount_pct ?? 0), vatRate: Number(ws.vat_rate ?? 0) }).total : null;

  return evaluate({
    kind: doc.kind,
    length,
    standard: standardFor(doc.kind, brief, length),
    title: doc.title ?? "",
    clientName: (doc.clients as unknown as { name: string } | null)?.name ?? null,
    clientRequest: typeof brief.clientRequest === "string" ? brief.clientRequest : undefined,
    researchAttached: Array.isArray(brief.researchIds) ? brief.researchIds.length : 0,
    // Older or hand-edited documents may have partial sections; normalise so the checks never throw.
    sections: (Array.isArray(content.sections) ? content.sections : []).map((x) => ({ ...x, id: x?.id ?? "", heading: x?.heading ?? "", paragraphs: (x?.paragraphs ?? []).filter((p) => typeof p?.text === "string"), bullets: (x?.bullets ?? []).filter((b) => typeof b?.text === "string"), table: x?.table && Array.isArray(x.table.rows) ? x.table : undefined })),
    outline: content.outline,
    check: content.check,
    number: doc.number, issueDate: doc.issue_date, dueDate: doc.due_date, terms: doc.terms, currency: doc.currency,
    lines: (lines ?? []).map((l) => ({ ...l, qty: Number(l.qty), unit_price: Number(l.unit_price) })),
    storedTotal: money ? Number((doc.totals as { total?: number } | null)?.total ?? 0) : null,
    computedTotal: computed,
    requirements: (reqs ?? []) as { mandatory: boolean; status: string; clause: string | null; text: string }[],
    pricesInTechnical: doc.kind === "tender" ? findPrices(sectionsText(doc.content as never)) : [],
    hasLogo: !!ws.logo_path,
  });
}
