import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runProjection, type Assumptions, type Scenario } from "./calc/projection";
import type { RenderInput } from "./export/render";
import { effectivePlan } from "./plans";

/** Everything needed to render a document. Works with the user client (RLS) or the admin client (filtered by workspace). */
export async function loadRenderInput(db: SupabaseClient, workspaceId: string, docId: string, envelope?: "technical" | "commercial"): Promise<RenderInput | null> {
  const { data: doc } = await db.from("documents").select("*").eq("id", docId).eq("workspace_id", workspaceId).maybeSingle();
  if (!doc) return null;
  const [{ data: ws }, { data: lines }, client, fm, tender] = await Promise.all([
    db.from("workspaces").select("name, brand_color, vat_rate, tax_label, logo_path, address, phone, email, website, plan, monthly_ai_credits").eq("id", workspaceId).single(),
    db.from("line_items").select("*").eq("document_id", docId).eq("workspace_id", workspaceId).order("position"),
    doc.client_id ? db.from("clients").select("name, address, email").eq("id", doc.client_id).eq("workspace_id", workspaceId).maybeSingle() : Promise.resolve({ data: null }),
    doc.kind === "projection" ? db.from("financial_models").select("*").eq("document_id", docId).maybeSingle()
      : doc.kind === "business_plan" && doc.brief?.projectionId ? db.from("financial_models").select("*").eq("document_id", doc.brief.projectionId).eq("workspace_id", workspaceId).maybeSingle()
      : Promise.resolve({ data: null }),
    doc.kind === "tender" ? db.from("tenders").select("fx_rate").eq("document_id", docId).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return {
    doc: { ...doc, discount_pct: Number(doc.discount_pct) },
    workspace: { name: ws?.name ?? "", brand_color: ws?.brand_color ?? "#011D4D", vat_rate: Number(ws?.vat_rate ?? 0), tax_label: ws?.tax_label ?? "Tax", address: ws?.address, phone: ws?.phone, email: ws?.email, website: ws?.website, watermark: effectivePlan(ws?.plan ?? "free", ws?.monthly_ai_credits ?? 0).watermark },
    client: client.data,
    lines: (lines ?? []).map((l) => ({ ...l, qty: Number(l.qty), unit_price: Number(l.unit_price), unit_price_usd: Number(l.unit_price_usd) })),
    projection: fm.data ? runProjection(fm.data.assumptions as Assumptions, fm.data.scenario as Scenario) : null,
    fxRate: tender.data ? Number(tender.data.fx_rate) : undefined,
    envelope,
  };
}
