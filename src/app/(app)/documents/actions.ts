"use server";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Resend } from "resend";
import { editorContext } from "@/lib/actions-common";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { startJob, JobRefused, checkRate, chargeCredits } from "@/lib/jobs/dispatch";
import { computeTotals } from "@/lib/calc/totals";
import { DEFAULT_ASSUMPTIONS, normalise, type Assumptions } from "@/lib/calc/projection";
import { aiObject } from "@/lib/ai/run";
import { embedPendingFacts } from "@/lib/jobs";
import { GROUNDING_RULES, escapeTags, factsBlock } from "@/lib/ai/prompts";
import { allowedNumbers, verifyParagraph } from "@/lib/ai/verify";
import { countGaps, findPrices, sectionsText } from "@/lib/export/render";
import { effectivePlan } from "@/lib/plans";
import { LENGTHS, lengthOf } from "@/lib/jobs/templates";
import { qualityFor } from "@/lib/quality/load";

const KINDS = ["proposal", "quote", "invoice", "projection", "business_plan", "pitch_deck", "tender", "company_profile", "commercial_proposal"] as const;
type Kind = (typeof KINDS)[number];
const DRAFTED: Kind[] = ["proposal", "business_plan", "pitch_deck", "company_profile", "commercial_proposal"];
const REVISE_CREDITS = 0; // section rewrites are free but rate-limited and cost-tracked
const str = (v: FormDataEntryValue | null) => (v == null ? "" : String(v).trim());

export async function createDocument(form: FormData) {
  const { supabase, ws, user } = await editorContext();
  const kind = str(form.get("kind")) as Kind;
  if (!KINDS.includes(kind)) throw new Error("Unknown document type");
  if (!effectivePlan(ws.plan, ws.monthly_ai_credits).kinds.includes(kind)) redirect(`/settings/plan?need=${kind}`);
  const clientId = str(form.get("client_id")) || null;
  const catalogItemIds = form.getAll("catalog").map(String).filter(Boolean);
  const brief = Object.fromEntries(Object.entries({
    need: str(form.get("need")), budget: str(form.get("budget")), deadline: str(form.get("deadline")), tone: str(form.get("tone")),
    audience: str(form.get("audience")), fundingAsk: str(form.get("funding_ask")), useOfFunds: str(form.get("use_of_funds")),
    projectionId: str(form.get("projection_id")), timeline: str(form.get("timeline")), notes: str(form.get("notes")),
    catalogItemIds: catalogItemIds.length ? catalogItemIds : undefined,
    length: str(form.get("length")) || undefined,
    clientRequest: str(form.get("client_request")).slice(0, 30_000),
    researchIds: form.getAll("research").map(String).filter(Boolean).slice(0, 5),
    quoteId: str(form.get("quote_id")),
  }).filter(([, v]) => v !== "" && v !== undefined && !(Array.isArray(v) && !v.length)));

  let number: string | null = null;
  if (kind === "quote" || kind === "invoice" || kind === "tender" || kind === "proposal" || kind === "commercial_proposal") {
    const { data } = await supabase.rpc("next_doc_number", { ws: ws.id, doc_kind: kind });
    number = data as string;
  }
  const title = str(form.get("title")) || ({ proposal: "New proposal", quote: "New quotation", invoice: "New invoice", projection: "Financial projection", business_plan: "Business plan", pitch_deck: "Pitch deck", tender: "New tender", company_profile: `${ws.name} — company profile`, commercial_proposal: "Commercial proposal" } as const)[kind];
  const due = kind === "quote" || kind === "commercial_proposal" ? new Date(Date.now() + 30 * 864e5) : kind === "invoice" ? new Date(Date.now() + 14 * 864e5) : null;

  const { data: doc, error } = await supabase.from("documents").insert({
    workspace_id: ws.id, kind, title, client_id: clientId, deal_id: str(form.get("deal_id")) || null, number, brief,
    currency: ws.currency, due_date: due?.toISOString().slice(0, 10) ?? null,
    status: DRAFTED.includes(kind) ? "generating" : "draft",
  }).select("id").single();
  if (error || !doc) throw new Error(error?.message ?? "Could not create document");

  if (kind === "commercial_proposal" && brief.quoteId) {
    // Price it from an existing quotation: its lines, delivery terms, discount, terms and internal costing.
    const { data: q } = await supabase.from("documents").select("id, kind, discount_pct, terms, due_date, incoterm, delivery_place, lead_time, warranty, currency, client_id").eq("id", String(brief.quoteId)).eq("workspace_id", ws.id).maybeSingle();
    if (q && q.kind === "quote") {
      await supabase.from("documents").update({
        discount_pct: q.discount_pct, terms: q.terms, due_date: q.due_date, incoterm: q.incoterm, delivery_place: q.delivery_place, lead_time: q.lead_time, warranty: q.warranty,
        currency: q.currency, source_document_id: q.id, ...(clientId ? {} : { client_id: q.client_id }),
      }).eq("id", doc.id);
      const { data: ql } = await supabase.from("line_items").select("*").eq("document_id", q.id).order("position");
      if (ql?.length) await supabase.from("line_items").insert(ql.map((l) => { const { id: _id, created_at: _c, ...rest } = l; void _id; void _c; return { ...rest, document_id: doc.id }; }));
      const { data: qc } = await supabase.from("quote_costing").select("settings, lines").eq("document_id", q.id).maybeSingle();
      if (qc) await supabase.from("quote_costing").insert({ document_id: doc.id, workspace_id: ws.id, settings: qc.settings, lines: qc.lines });
    }
    await recomputeTotals(doc.id);
  } else if (kind === "quote" || kind === "invoice" || kind === "commercial_proposal") {
    if (catalogItemIds.length) {
      const { data: items } = await supabase.from("catalog_items").select("*").in("id", catalogItemIds).eq("workspace_id", ws.id);
      await supabase.from("line_items").insert((items ?? []).map((it, i) => ({
        workspace_id: ws.id, document_id: doc.id, position: i, description: it.name, note: it.description, unit: it.unit,
        qty: 1, unit_price: it.price, taxable: it.taxable, catalog_item_id: it.id,
      })));
    }
    await recomputeTotals(doc.id);
  }
  if (kind === "projection") {
    await supabase.from("financial_models").insert({ document_id: doc.id, workspace_id: ws.id, assumptions: DEFAULT_ASSUMPTIONS });
  }
  if (kind === "tender") {
    const closing = str(form.get("closing_at"));
    await supabase.from("tenders").insert({
      document_id: doc.id, workspace_id: ws.id, reference: str(form.get("reference")) || null, issuer: str(form.get("issuer")) || null,
      closing_at: closing ? new Date(closing).toISOString() : null, fx_rate: Number(form.get("fx_rate") || 1),
    });
  }
  if (clientId) {
    await supabase.from("activities").insert({ workspace_id: ws.id, client_id: clientId, document_id: doc.id, kind: "document", summary: `${title} created` });
  }
  let notice = "";
  if (DRAFTED.includes(kind)) {
    try {
      await startJob("draft_document", { workspaceId: ws.id, userId: user.id, documentId: doc.id, credits: LENGTHS[lengthOf(brief.length)].credits });
    } catch (e) {
      await supabase.from("documents").update({ status: "draft" }).eq("id", doc.id);
      if (!(e instanceof JobRefused)) throw e;
      notice = `?notice=${encodeURIComponent(e.message)}`;
    }
  }
  redirect(`/documents/${doc.id}${notice}`);
}

export async function regenerate(docId: string) {
  const { supabase, ws, user } = await editorContext();
  const { data: d } = await supabase.from("documents").select("brief").eq("id", docId).eq("workspace_id", ws.id).single();
  await supabase.from("documents").update({ status: "generating", content: { sections: [] } }).eq("id", docId).eq("workspace_id", ws.id);
  try {
    await startJob("draft_document", { workspaceId: ws.id, userId: user.id, documentId: docId, credits: LENGTHS[lengthOf((d?.brief as { length?: string })?.length)].credits });
  } catch (e) {
    await supabase.from("documents").update({ status: "draft" }).eq("id", docId);
    return { error: e instanceof Error ? e.message : "Could not start" };
  }
  revalidatePath(`/documents/${docId}`);
  return {};
}

// ───────────────────────── Content editing ─────────────────────────
const ContentSchema = z.object({
  sections: z.array(z.object({
    id: z.string(), heading: z.string(),
    paragraphs: z.array(z.object({ text: z.string(), sources: z.array(z.string()).default([]) })),
    bullets: z.array(z.object({ text: z.string(), sources: z.array(z.string()).default([]) })).default([]),
    gaps: z.array(z.string()).default([]),
    table: z.object({
      title: z.string(), columns: z.array(z.string()).max(8),
      rows: z.array(z.object({ cells: z.array(z.string().max(2000)), sources: z.array(z.string()).default([]) })).max(80),
    }).optional(),
  })),
});

export async function saveContent(docId: string, json: string) {
  const { supabase, ws } = await editorContext();
  const parsed = ContentSchema.parse(JSON.parse(json));
  const { data: cur } = await supabase.from("documents").select("content").eq("id", docId).eq("workspace_id", ws.id).single();
  const content = { ...(cur?.content ?? {}), sections: parsed.sections };
  await supabase.from("documents").update({ content }).eq("id", docId).eq("workspace_id", ws.id);
  await supabase.from("document_versions").insert({ workspace_id: ws.id, document_id: docId, content, source: "user" });
  revalidatePath(`/documents/${docId}`);
  return { gaps: countGaps(content) };
}

const ReviseSchema = z.object({
  paragraphs: z.array(z.object({ text: z.string(), sources: z.array(z.string()) })),
  bullets: z.array(z.object({ text: z.string(), sources: z.array(z.string()) })),
});

/** Rewrite one section on request ("shorter", "more formal", a typed instruction), keeping the grounding rules. */
export async function reviseSection(docId: string, sectionId: string, instruction: string) {
  const { supabase, ws, user } = await editorContext();
  try {
    await checkRate(ws.id, user.id);
    await chargeCredits(ws.id, REVISE_CREDITS);
  } catch (e) {
    if (e instanceof JobRefused) throw new Error(e.message);
    throw e;
  }
  const admin = supabaseAdmin();
  const { data: job } = await admin.from("ai_jobs").insert({ workspace_id: ws.id, document_id: docId, kind: "revise_section", status: "running", message: instruction.slice(0, 80), created_by: user.id }).select("id").single();
  const started = Date.now();
  const { data: doc } = await supabase.from("documents").select("kind, title, brief, content").eq("id", docId).eq("workspace_id", ws.id).single();
  if (!doc) throw new Error("Not found");
  const sections = (doc.content?.sections ?? []) as z.infer<typeof ContentSchema>["sections"];
  const sec = sections.find((s) => s.id === sectionId);
  if (!sec) throw new Error("Section not found");
  const { data: facts } = await supabase.from("facts").select("id, kind, text").eq("workspace_id", ws.id).eq("status", "confirmed").limit(80);
  const map = new Map<string, string>();
  const short = (facts ?? []).map((f, i) => { map.set(`F${i + 1}`, f.id); return { ...f, id: `F${i + 1}` }; });
  let output: z.infer<typeof ReviseSchema>;
  try {
    ({ output } = await aiObject({
    task: "draft", schema: ReviseSchema, jobId: job?.id,
    system: GROUNDING_RULES + (doc.kind === "tender" ? "\nTechnical envelope: never mention prices or amounts." : ""),
    prompt: `${factsBlock(short)}\n<brief id="BRIEF">${escapeTags(JSON.stringify(doc.brief))}</brief>\n\nCurrent section "${escapeTags(sec.heading)}":\n<document>${escapeTags(JSON.stringify({ paragraphs: sec.paragraphs, bullets: sec.bullets }))}</document>\n\nInstruction from the user: ${escapeTags(instruction.slice(0, 500))}\nKeep every [needs info: …] tag unless a fact now answers it. Return the revised section.`,
    }));
    if (job) await admin.from("ai_jobs").update({ status: "done", progress: 100, latency_ms: Date.now() - started, finished_at: new Date().toISOString() }).eq("id", job.id);
  } catch (e) {
    if (job) await admin.from("ai_jobs").update({ status: "failed", progress: 100, error: String(e instanceof Error ? e.message : e).slice(0, 2000), latency_ms: Date.now() - started, finished_at: new Date().toISOString() }).eq("id", job.id);
    throw new Error("We couldn't rewrite this section just now. Please try again.");
  }
  const ids = new Set(["BRIEF", ...short.map((f) => f.id)]);
  const allowed = allowedNumbers([JSON.stringify(doc.brief), ...short.map((f) => f.text), sectionsText({ sections: [sec] })]);
  const fix = (p: { text: string; sources: string[] }) => { const v = verifyParagraph(p, ids, allowed); return { text: v.text, sources: v.sources.map((s) => map.get(s) ?? s) }; };
  const next = sections.map((s) => (s.id === sectionId ? { ...s, paragraphs: output.paragraphs.map(fix), bullets: output.bullets.map(fix) } : s));
  const content = { ...(doc.content ?? {}), sections: next };
  await supabase.from("documents").update({ content }).eq("id", docId).eq("workspace_id", ws.id);
  await supabase.from("document_versions").insert({ workspace_id: ws.id, document_id: docId, content, source: "ai" });
  revalidatePath(`/documents/${docId}`);
  return next.find((s) => s.id === sectionId)!;
}

// ───────────────────────── Quotes, invoices, BOQ ─────────────────────────
async function recomputeTotals(docId: string) {
  const { supabase, ws } = await editorContext();
  const [{ data: doc }, { data: lines }] = await Promise.all([
    supabase.from("documents").select("discount_pct").eq("id", docId).eq("workspace_id", ws.id).single(),
    supabase.from("line_items").select("qty, unit_price, unit_price_usd, taxable").eq("document_id", docId).eq("workspace_id", ws.id),
  ]);
  const totals = computeTotals((lines ?? []).map((l) => ({ qty: Number(l.qty), unit_price: Number(l.unit_price), unit_price_usd: Number(l.unit_price_usd), taxable: l.taxable })), { discountPct: Number(doc?.discount_pct ?? 0), vatRate: Number(ws.vat_rate) });
  await supabase.from("documents").update({ totals }).eq("id", docId).eq("workspace_id", ws.id);
  return totals;
}

const LinesSchema = z.object({
  lines: z.array(z.object({
    section: z.string().nullable().optional(), ref_no: z.string().nullable().optional(), description: z.string().min(1), note: z.string().nullable().optional(),
    unit: z.string().default("each"), qty: z.coerce.number().min(0), unit_price: z.coerce.number().min(0), unit_price_usd: z.coerce.number().min(0).default(0),
    taxable: z.boolean().default(true), catalog_item_id: z.string().nullable().optional(), buildup: z.any().optional(),
  })),
  discount_pct: z.coerce.number().min(0).max(100).default(0),
  terms: z.string().nullable().optional(), due_date: z.string().nullable().optional(), title: z.string().optional(), client_id: z.string().nullable().optional(),
  extras: z.object({
    incoterm: z.enum(["EXW", "FCA", "FAS", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"]).nullable(),
    delivery_place: z.string().max(200).nullable(), lead_time: z.string().max(200).nullable(), warranty: z.string().max(2000).nullable(),
  }).optional(),
});

export async function saveLines(docId: string, json: string) {
  const { supabase, ws } = await editorContext();
  const input = LinesSchema.parse(JSON.parse(json));
  await supabase.from("line_items").delete().eq("document_id", docId).eq("workspace_id", ws.id);
  if (input.lines.length) {
    const { error } = await supabase.from("line_items").insert(input.lines.map((l, i) => ({ ...l, workspace_id: ws.id, document_id: docId, position: i })));
    if (error) throw new Error(error.message);
  }
  await supabase.from("documents").update({
    discount_pct: input.discount_pct, terms: input.terms ?? null, due_date: input.due_date || null,
    ...(input.title ? { title: input.title } : {}), ...(input.client_id !== undefined ? { client_id: input.client_id || null } : {}),
    ...(input.extras ? Object.fromEntries(Object.entries(input.extras).map(([k, v]) => [k, typeof v === "string" ? v.trim() || null : v])) : {}),
  }).eq("id", docId).eq("workspace_id", ws.id);
  const totals = await recomputeTotals(docId);
  revalidatePath(`/documents/${docId}`);
  return totals;
}

// ───────────────────────── Quote costing (internal) ─────────────────────────
const CostingSchema = z.object({
  settings: z.object({
    fxRate: z.coerce.number().min(0).max(1e9), freightPct: z.coerce.number().min(0).max(1000), insurancePct: z.coerce.number().min(0).max(1000),
    dutyPct: z.coerce.number().min(0).max(1000), handlingPct: z.coerce.number().min(0).max(1000),
    basis: z.enum(["margin", "markup"]), targetPct: z.coerce.number().min(0).max(1000),
  }),
  lines: z.array(z.object({ description: z.string().max(2000), purchase: z.coerce.number().min(0), other: z.coerce.number().min(0) })).max(2000),
});

/** Save the internal costing of a quote. Never exported or shown on the client link. */
export async function saveCosting(docId: string, json: string) {
  const { supabase, ws } = await editorContext();
  const input = CostingSchema.parse(JSON.parse(json));
  const { data: doc } = await supabase.from("documents").select("id, kind").eq("id", docId).eq("workspace_id", ws.id).maybeSingle();
  if (!doc || !["quote", "invoice", "commercial_proposal"].includes(doc.kind)) throw new Error("Not found");
  const { error } = await supabase.from("quote_costing").upsert({ document_id: docId, workspace_id: ws.id, settings: input.settings, lines: input.lines, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/** Start a new revision of a quote: Rev 1, Rev 2… The client sees the revision on the quote. */
export async function newRevision(docId: string) {
  const { supabase, ws } = await editorContext();
  const { data: doc } = await supabase.from("documents").select("revision, kind, client_id, deal_id, title, number").eq("id", docId).eq("workspace_id", ws.id).maybeSingle();
  if (!doc || doc.kind !== "quote") throw new Error("Not found");
  const revision = (doc.revision ?? 0) + 1;
  await supabase.from("documents").update({ revision, status: "draft", issue_date: new Date().toISOString().slice(0, 10) }).eq("id", docId).eq("workspace_id", ws.id);
  if (doc.client_id) await supabase.from("activities").insert({ workspace_id: ws.id, client_id: doc.client_id, document_id: docId, deal_id: doc.deal_id, kind: "note", summary: `${doc.title}${doc.number ? ` (${doc.number})` : ""} revised to Rev ${revision}` });
  revalidatePath(`/documents/${docId}`);
}

/** Copy a document's lines into a new quote or invoice. */
export async function convertDocument(docId: string, to: "quote" | "invoice") {
  const { supabase, ws } = await editorContext();
  const { data: src } = await supabase.from("documents").select("*").eq("id", docId).eq("workspace_id", ws.id).single();
  if (!src) throw new Error("Not found");
  const { data: number } = await supabase.rpc("next_doc_number", { ws: ws.id, doc_kind: to });
  const due = new Date(Date.now() + (to === "invoice" ? 14 : 30) * 864e5).toISOString().slice(0, 10);
  const { data: doc, error } = await supabase.from("documents").insert({
    workspace_id: ws.id, kind: to, title: src.title, client_id: src.client_id, deal_id: src.deal_id, source_document_id: src.id,
    number, currency: src.currency, discount_pct: src.discount_pct, terms: src.terms, template: src.template, show_logo: src.show_logo, due_date: due, brief: src.brief,
  }).select("id").single();
  if (error || !doc) throw new Error(error?.message);
  const { data: lines } = await supabase.from("line_items").select("*").eq("document_id", docId);
  if (lines?.length) {
    await supabase.from("line_items").insert(lines.map((l) => { const { id: _id, created_at: _c, ...rest } = l; void _id; void _c; return { ...rest, document_id: doc.id }; }));
  } else if (Array.isArray(src.brief?.catalogItemIds)) {
    const { data: items } = await supabase.from("catalog_items").select("*").in("id", src.brief.catalogItemIds).eq("workspace_id", ws.id);
    await supabase.from("line_items").insert((items ?? []).map((it, i) => ({ workspace_id: ws.id, document_id: doc.id, position: i, description: it.name, note: it.description, unit: it.unit, qty: 1, unit_price: it.price, taxable: it.taxable, catalog_item_id: it.id })));
  }
  await recomputeTotals(doc.id);
  redirect(`/documents/${doc.id}`);
}

export async function setDocumentFields(docId: string, form: FormData) {
  const { supabase, ws } = await editorContext();
  const patch: Record<string, unknown> = {};
  const template = str(form.get("template"));
  if (["modern", "classic", "minimal", "bold"].includes(template)) patch.template = template;
  const status = str(form.get("status"));
  if (["draft", "in_review", "sent", "viewed", "accepted", "declined", "paid", "overdue", "submitted"].includes(status)) patch.status = status;
  const title = str(form.get("title"));
  if (title) patch.title = title;
  if (form.has("client_id")) patch.client_id = str(form.get("client_id")) || null;
  if (form.has("logo_choice")) patch.show_logo = form.get("show_logo") === "on";
  if (form.has("letterhead_choice")) patch.use_letterhead = form.get("use_letterhead") === "on";
  await supabase.from("documents").update(patch).eq("id", docId).eq("workspace_id", ws.id);
  revalidatePath(`/documents/${docId}`);
}

export async function deleteDocument(docId: string) {
  const { supabase, ws } = await editorContext();
  await supabase.from("documents").delete().eq("id", docId).eq("workspace_id", ws.id);
  redirect("/documents");
}

// ───────────────────────── Projections ─────────────────────────
export async function saveProjection(docId: string, form: FormData) {
  const { supabase, ws } = await editorContext();
  const raw: Record<string, unknown> = {};
  for (const k of Object.keys(DEFAULT_ASSUMPTIONS) as (keyof Assumptions)[]) {
    const v = form.get(k);
    if (v === null || v === "") continue;
    raw[k] = k === "industry" ? String(v) : Number(String(v).replace(/,/g, ""));
  }
  const a: Assumptions = normalise(raw as Partial<Assumptions>);
  const scenario = ["cautious", "base", "ambitious"].includes(str(form.get("scenario"))) ? str(form.get("scenario")) : "base";
  await supabase.from("financial_models").upsert({ document_id: docId, workspace_id: ws.id, assumptions: a, scenario, updated_at: new Date().toISOString() });
  revalidatePath(`/documents/${docId}`);
}

// ───────────────────────── Tenders ─────────────────────────
export async function updateRequirement(id: string, docId: string, form: FormData) {
  const { supabase, ws } = await editorContext();
  const status = str(form.get("status"));
  await supabase.from("requirements").update({
    response: str(form.get("response")) || null, ...(["gap", "in_review", "met", "not_applicable"].includes(status) ? { status } : {}),
  }).eq("id", id).eq("workspace_id", ws.id);
  revalidatePath(`/documents/${docId}`);
}

export async function addRequirement(docId: string, form: FormData) {
  const { supabase, ws } = await editorContext();
  const text = str(form.get("text"));
  if (!text) return;
  await supabase.from("requirements").insert({ workspace_id: ws.id, document_id: docId, clause: str(form.get("clause")) || null, text, envelope: str(form.get("envelope")) === "commercial" ? "commercial" : "technical" });
  revalidatePath(`/documents/${docId}`);
}

export async function saveTender(docId: string, form: FormData) {
  const { supabase, ws } = await editorContext();
  const closing = str(form.get("closing_at"));
  await supabase.from("tenders").update({
    reference: str(form.get("reference")) || null, issuer: str(form.get("issuer")) || null,
    closing_at: closing ? new Date(closing).toISOString() : null, fx_rate: Number(form.get("fx_rate") || 1),
    min_local_content_pct: form.get("min_lc") ? Number(form.get("min_lc")) : null, updated_at: new Date().toISOString(),
  }).eq("document_id", docId).eq("workspace_id", ws.id);
  revalidatePath(`/documents/${docId}`);
}

export async function draftTechnical(docId: string) {
  return regenerate(docId);
}

// ───────────────────────── Send ─────────────────────────
export async function sendDocument(docId: string, _: unknown, form: FormData) {
  const { supabase, ws, user } = await editorContext();
  const { data: doc } = await supabase.from("documents").select("*").eq("id", docId).eq("workspace_id", ws.id).single();
  if (!doc) return { error: "Document not found" };
  // Critical quality failures (wrong totals, missing mandatory tender answers, prices in a technical envelope…) block sending.
  const quality = await qualityFor(supabase, ws, docId).catch(() => null);
  if (quality?.criticals.length && form.get("override") !== "on") return { error: `Not ready to send: ${quality.criticals.map((c) => c.text).join(" ")} Fix these, or tick the box to confirm you've checked them.` };
  const gaps = countGaps(doc.content);
  if (gaps > 0 && form.get("waive") !== "on") return { error: `This document still has ${gaps} [needs info] gap${gaps === 1 ? "" : "s"}. Fix them, or tick the box to send anyway.` };
  if (doc.kind === "tender") {
    const prices = findPrices(sectionsText(doc.content));
    if (prices.length) return { error: `The technical envelope mentions prices (${prices.slice(0, 3).join(", ")}). Remove them before sending.` };
  }
  const to = str(form.get("to"));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return { error: "Enter a valid email address." };
  if (!process.env.RESEND_API_KEY) return { error: "Email is not configured yet (RESEND_API_KEY is missing)." };
  const link = `${process.env.APP_URL}/d/${doc.share_token}`;
  const message = str(form.get("message"));
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM || "DEARK AI <onboarding@resend.dev>",
    to, replyTo: user.email ?? undefined,
    subject: `${doc.title}${doc.number ? ` (${doc.number})` : ""} — ${ws.name}`,
    text: `${message}\n\nView the document: ${link}\n\n— ${ws.name}`,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#12131A">${message.split("\n").map((l) => `<p>${l.replace(/[<>&]/g, "")}</p>`).join("")}<p><a href="${link}" style="display:inline-block;background:#0066E6;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">View ${doc.title.replace(/[<>&]/g, "")}</a></p><p style="color:#5B6070">— ${ws.name.replace(/[<>&]/g, "")}</p></div>`,
  });
  if (error) return { error: error.message };
  await supabase.from("documents").update({ status: "sent" }).eq("id", docId);
  if (doc.client_id) await supabase.from("activities").insert({ workspace_id: ws.id, client_id: doc.client_id, document_id: docId, deal_id: doc.deal_id, kind: "sent", summary: `${doc.title} sent to ${to}` });
  revalidatePath(`/documents/${docId}`);
  return { ok: true };
}

// ───────────────────────── Gaps ─────────────────────────
/**
 * Remember how the user resolved gaps so a regenerate uses them: answers go into the brief
 * (document-specific, cited as BRIEF); "leave out" labels tell the writer not to ask again.
 * If asked, an answer is also saved as a confirmed company fact for every future draft.
 */
export async function recordGap(docId: string, input: { label: string; value?: string; leaveOut?: boolean; saveFact?: boolean; kind?: string }): Promise<{ factId?: string; error?: string }> {
  const { supabase, ws, user } = await editorContext();
  const label = String(input.label ?? "").slice(0, 200).trim();
  const value = String(input.value ?? "").slice(0, 2000).trim();
  if (!label || (!input.leaveOut && !value)) return { error: "Type the detail first." };
  const { data: doc } = await supabase.from("documents").select("brief").eq("id", docId).eq("workspace_id", ws.id).single();
  if (!doc) return { error: "Document not found" };
  const brief = (doc.brief ?? {}) as Record<string, unknown>;
  const confirmed = { ...((brief.confirmedDetails as Record<string, string>) ?? {}) };
  const leaveOut = new Set(Array.isArray(brief.leaveOut) ? (brief.leaveOut as string[]) : []);
  if (input.leaveOut) { leaveOut.add(label); delete confirmed[label]; } else { confirmed[label] = value; leaveOut.delete(label); }
  await supabase.from("documents").update({ brief: { ...brief, confirmedDetails: confirmed, leaveOut: [...leaveOut].slice(0, 100) } }).eq("id", docId).eq("workspace_id", ws.id);

  let factId: string | undefined;
  if (!input.leaveOut && input.saveFact) {
    const kinds = ["company", "offering", "project", "client", "certification", "team", "term", "other"];
    const text = `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${value}`.slice(0, 1000);
    const { data: f } = await supabase.from("facts").insert({ workspace_id: ws.id, kind: kinds.includes(input.kind ?? "") ? input.kind : "other", text, status: "confirmed", confirmed_by: user.id, confirmed_at: new Date().toISOString() }).select("id").single();
    factId = f?.id;
    after(() => embedPendingFacts(ws.id).catch((e) => console.error("[embed]", e)));
  }
  return { factId };
}
