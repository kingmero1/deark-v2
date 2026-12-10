import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { escapeTags } from "./ai/prompts";
import { buildBriefing } from "./briefing";
import { findGaps, type GapSection } from "./gaps";
import { qualityFor } from "./quality/load";

/**
 * What the assistant can see on the page the user is on. Everything is read with the user's own
 * client, so row-level security limits it to their workspace. Text is capped so prompts stay small.
 */
export type PageContext = { page: string; text: string; links: { label: string; href: string }[] };

type Ws = { id: string; name: string; currency: string; vat_rate: number | string; logo_path?: string | null };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);
const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : "");
const money = (v: unknown, cur = "") => { const n = Number(v ?? 0); return n ? `${cur} ${n.toLocaleString("en-GB", { maximumFractionDigits: 0 })}`.trim() : ""; };
const nameOf = (c: unknown) => (c as { name?: string } | null)?.name ?? "";

export async function pageContext(db: SupabaseClient, ws: Ws, path: string): Promise<PageContext> {
  const p = path.split("?")[0].replace(/\/+$/, "") || "/dashboard";
  let m: RegExpMatchArray | null;

  if ((m = p.match(new RegExp(`^/documents/(${UUID})$`, "i")))) return documentContext(db, ws, m[1]);
  if ((m = p.match(new RegExp(`^/clients/(${UUID})$`, "i")))) return clientContext(db, ws, m[1]);
  if ((m = p.match(new RegExp(`^/research/(${UUID})$`, "i")))) return researchContext(db, ws.id, m[1]);
  if (p === "/documents" || p === "/tenders") return documentsContext(db, ws, p === "/tenders");
  if (p === "/profile") return profileContext(db, ws.id);
  if (p === "/pipeline") return pipelineContext(db, ws);
  return overviewContext(db, ws, p);
}

async function documentContext(db: SupabaseClient, ws: Ws, id: string): Promise<PageContext> {
  const { data: doc } = await db.from("documents").select("id, kind, title, number, status, currency, content, brief, totals, terms, due_date, updated_at, client_id, clients(name)").eq("id", id).eq("workspace_id", ws.id).maybeSingle();
  if (!doc) return { page: "a document that could not be found", text: "", links: [] };
  const sections = (Array.isArray((doc.content as { sections?: unknown })?.sections) ? (doc.content as { sections: GapSection[] }).sections : []).map((s) => ({ ...s, paragraphs: s.paragraphs ?? [], bullets: s.bullets ?? [], gaps: s.gaps ?? [] }));
  const gaps = findGaps(sections);
  const quality = doc.status === "generating" ? null : await qualityFor(db, ws, id).catch(() => null);
  const money_ = doc.kind === "quote" || doc.kind === "invoice" || doc.kind === "commercial_proposal";
  const { data: lines } = money_ ? await db.from("line_items").select("description, qty, unit, unit_price").eq("document_id", id).order("position").limit(60) : { data: null };

  let budget = 14_000;
  const body = sections.map((s, i) => {
    const text = [...s.paragraphs.map((x) => x.text), ...s.bullets.map((b) => `• ${b.text}`), ...(s.table?.rows ?? []).map((r) => r.cells.join(" | "))].join("\n");
    const take = clip(text, Math.max(300, Math.min(2500, budget)));
    budget -= take.length;
    return `## ${i + 1}. ${s.heading}${s.table ? ` (table: ${s.table.title})` : ""}\n${take}`;
  }).join("\n\n");

  const brief = (doc.brief ?? {}) as Record<string, unknown>;
  const text = [
    `Document: ${doc.title} — ${doc.kind}${doc.number ? ` ${doc.number}` : ""}, status ${doc.status}, client ${nameOf(doc.clients) || "not set"}, updated ${day(doc.updated_at)}.`,
    quality ? `Quality score ${quality.score}/100 (${quality.readiness.label}). Must fix: ${quality.criticals.map((c) => c.text).join(" ") || "none"}. Top issues: ${quality.issues.slice(0, 6).map((x) => `${x.text} → ${x.fix}`).join(" | ") || "none"}.` : "",
    gaps.length ? `Gaps (${gaps.length}): ${gaps.map((g) => `${g.label} [in “${g.heading}”]`).join("; ")}.` : "No [needs info] gaps.",
    money_ ? `Total ${money((doc.totals as { total?: number })?.total, doc.currency)}. Terms: ${clip(doc.terms ?? "none", 400)}. Due: ${day(doc.due_date) || "not set"}. Lines: ${(lines ?? []).map((l) => `${l.description} — ${l.qty} ${l.unit ?? ""} @ ${l.unit_price}`).join("; ") || "none"}.` : "",
    typeof brief.clientRequest === "string" ? `Client's request (excerpt): ${clip(brief.clientRequest, 1500)}` : "",
    body ? `Content:\n${body}` : "No content yet.",
  ].filter(Boolean).join("\n");

  const links = [{ label: "This document", href: `/documents/${id}` }];
  if (doc.client_id) links.push({ label: nameOf(doc.clients) || "Client", href: `/clients/${doc.client_id}` });
  return { page: `document “${doc.title}”`, text, links };
}

async function clientContext(db: SupabaseClient, ws: Ws, id: string): Promise<PageContext> {
  const [{ data: c }, { data: deals }, { data: docs }, { data: acts }, { data: contacts }] = await Promise.all([
    db.from("clients").select("id, name, industry, address, email, phone, notes").eq("id", id).eq("workspace_id", ws.id).maybeSingle(),
    db.from("deals").select("title, stage, value, currency, probability, next_step, next_step_due").eq("client_id", id).eq("workspace_id", ws.id).limit(20),
    db.from("documents").select("id, title, kind, status, number, totals, currency, updated_at").eq("client_id", id).eq("workspace_id", ws.id).order("updated_at", { ascending: false }).limit(25),
    db.from("activities").select("kind, summary, created_at").eq("client_id", id).eq("workspace_id", ws.id).order("created_at", { ascending: false }).limit(15),
    db.from("contacts").select("name, role, email, is_decision_maker").eq("client_id", id).eq("workspace_id", ws.id).limit(10),
  ]);
  if (!c) return { page: "a client that could not be found", text: "", links: [] };
  const text = [
    `Client: ${c.name}${c.industry ? `, ${c.industry}` : ""}${c.address ? `, ${c.address}` : ""}. Email ${c.email || "not set"}, phone ${c.phone || "not set"}.${c.notes ? ` Notes: ${clip(c.notes, 600)}` : ""}`,
    `Contacts: ${(contacts ?? []).map((x) => `${x.name}${x.role ? ` (${x.role})` : ""}${x.is_decision_maker ? " — decision maker" : ""}`).join("; ") || "none"}.`,
    `Deals: ${(deals ?? []).map((d) => `${d.title} — ${d.stage}, ${money(d.value, d.currency)}, ${d.probability}%${d.next_step ? `, next: ${d.next_step}${d.next_step_due ? ` by ${d.next_step_due}` : ""}` : ""}`).join("; ") || "none"}.`,
    `Documents: ${(docs ?? []).map((d) => `${d.title} (${d.kind}${d.number ? ` ${d.number}` : ""}, ${d.status}${money((d.totals as { total?: number })?.total, d.currency) ? `, ${money((d.totals as { total?: number })?.total, d.currency)}` : ""}, ${day(d.updated_at)})`).join("; ") || "none"}.`,
    `Recent activity: ${(acts ?? []).map((a) => `${day(a.created_at)} ${a.summary}`).join("; ") || "none"}.`,
  ].join("\n");
  return { page: `client ${c.name}`, text, links: [{ label: c.name, href: `/clients/${id}` }, ...(docs ?? []).slice(0, 12).map((d) => ({ label: d.title, href: `/documents/${d.id}` }))] };
}

async function researchContext(db: SupabaseClient, wsId: string, id: string): Promise<PageContext> {
  const { data: r } = await db.from("research_briefs").select("id, title, kind, subject, status, content").eq("id", id).eq("workspace_id", wsId).maybeSingle();
  if (!r) return { page: "a research brief that could not be found", text: "", links: [] };
  return { page: `research brief “${r.title}”`, text: `Research (${r.kind}, ${r.status}) on ${r.subject}.\n${clip(JSON.stringify(r.content ?? {}), 9000)}`, links: [{ label: r.title, href: `/research/${id}` }] };
}

async function documentsContext(db: SupabaseClient, ws: Ws, tendersOnly: boolean): Promise<PageContext> {
  let q = db.from("documents").select("id, title, kind, status, number, totals, currency, updated_at, due_date, clients(name)").eq("workspace_id", ws.id).order("updated_at", { ascending: false }).limit(60);
  if (tendersOnly) q = q.eq("kind", "tender");
  const { data: docs } = await q;
  const text = `${tendersOnly ? "Tenders" : "Documents"} (newest first):\n${(docs ?? []).map((d) => `- ${d.title} — ${d.kind}${d.number ? ` ${d.number}` : ""}, ${d.status}, client ${nameOf(d.clients) || "none"}${money((d.totals as { total?: number })?.total, d.currency) ? `, ${money((d.totals as { total?: number })?.total, d.currency)}` : ""}, updated ${day(d.updated_at)}${d.due_date ? `, due ${d.due_date}` : ""}`).join("\n") || "none yet"}`;
  return { page: tendersOnly ? "the tenders list" : "the documents list", text, links: (docs ?? []).slice(0, 40).map((d) => ({ label: d.title, href: `/documents/${d.id}` })) };
}

async function profileContext(db: SupabaseClient, wsId: string): Promise<PageContext> {
  const [{ data: facts }, { count: pending }] = await Promise.all([
    db.from("facts").select("kind, text").eq("workspace_id", wsId).eq("status", "confirmed").order("created_at", { ascending: false }).limit(150),
    db.from("facts").select("id", { count: "exact", head: true }).eq("workspace_id", wsId).eq("status", "pending"),
  ]);
  const text = `Business profile. ${facts?.length ?? 0} confirmed facts${pending ? `, ${pending} waiting for review` : ""}:\n${(facts ?? []).map((f) => `- [${f.kind}] ${clip(f.text, 200)}`).join("\n")}`;
  return { page: "the business profile (company facts)", text: clip(text, 14_000), links: [] };
}

async function pipelineContext(db: SupabaseClient, ws: Ws): Promise<PageContext> {
  const { data: deals } = await db.from("deals").select("title, stage, value, currency, probability, next_step, next_step_due, client_id, clients(name)").eq("workspace_id", ws.id).order("updated_at", { ascending: false }).limit(80);
  const text = `Pipeline deals:\n${(deals ?? []).map((d) => `- ${d.title} (${nameOf(d.clients) || "no client"}) — ${d.stage}, ${money(d.value, d.currency)}, ${d.probability}%${d.next_step ? `, next: ${d.next_step}${d.next_step_due ? ` by ${d.next_step_due}` : ""}` : ""}`).join("\n") || "none"}`;
  return { page: "the sales pipeline", text, links: [...new Map((deals ?? []).filter((d) => d.client_id).map((d) => [d.client_id, { label: nameOf(d.clients), href: `/clients/${d.client_id}` }])).values()].slice(0, 20) };
}

async function overviewContext(db: SupabaseClient, ws: Ws, p: string): Promise<PageContext> {
  const [{ items }, { data: docs }] = await Promise.all([
    buildBriefing(db, ws),
    db.from("documents").select("id, title, kind, status, updated_at").eq("workspace_id", ws.id).order("updated_at", { ascending: false }).limit(12),
  ]);
  const where = p === "/dashboard" ? "the home screen" : `the ${p.replace(/^\//, "").split("/")[0] || "home"} page`;
  const text = `Today's briefing: ${items.map((i) => i.text).join(" ") || "nothing urgent"}\nRecent documents: ${(docs ?? []).map((d) => `${d.title} (${d.kind}, ${d.status}, ${day(d.updated_at)})`).join("; ") || "none"}.`;
  return { page: where, text, links: [...items.map((i) => ({ label: i.action, href: i.href })), ...(docs ?? []).map((d) => ({ label: d.title, href: `/documents/${d.id}` }))] };
}

/** Only internal app pages may be offered as links. */
const SAFE = new RegExp(`^/(dashboard|documents|documents/new|documents/${UUID}|clients/${UUID}|research|research/new|research/${UUID}|tenders|pipeline|catalog|profile|settings|settings/plan|settings/usage)(\\?[\\w=&%.+-]*)?$`, "i");
export const safeHref = (h: string) => typeof h === "string" && SAFE.test(h.trim()) ? h.trim() : null;

export const contextBlock = (c: PageContext) => `<page name="${escapeTags(c.page)}">\n${escapeTags(c.text)}\n</page>\n<links>\n${c.links.map((l) => `${escapeTags(l.label)} → ${l.href}`).join("\n")}\n</links>`;
