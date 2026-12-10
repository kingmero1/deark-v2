/**
 * DEARK Quality Score (DQS) — PDQS/014. Automatic, explainable checks run on every document
 * before release. Pure: give it the document and its data, get a score, a readiness level
 * and the issues to fix. Critical failures block release whatever the score.
 *
 * Criteria and weights follow docs/standards/PDQS.md §9; a criterion that doesn't apply to a
 * document type is left out and the rest are re-weighted.
 */
import { requiredSections, requiredTable, type DocStandard } from "../standards";
import type { DocLength, SectionPlan } from "../jobs/templates";

export type Issue = { level: "critical" | "major" | "minor"; text: string; fix?: string };
export type Criterion = { key: string; name: string; weight: number; score: number | null };
export type Quality = { score: number; readiness: Readiness; criticals: Issue[]; issues: Issue[]; criteria: Criterion[] };
export type Readiness = { label: string; status: string; tone: "bad" | "warn" | "ok" | "good" };

type Para = { text: string; sources?: string[] };
type Sec = { id: string; heading: string; paragraphs: Para[]; bullets?: Para[]; gaps?: string[]; table?: { title: string; columns: string[]; rows: { cells: string[]; sources?: string[] }[] } };

export type QualityInput = {
  kind: string;
  length: DocLength;
  standard: DocStandard | null;
  title: string;
  clientName?: string | null;
  clientRequest?: string;
  researchAttached?: number;
  sections: Sec[];
  outline?: SectionPlan[];
  check?: { unsupported?: number; untraced?: number };
  // quotations and invoices
  number?: string | null;
  issueDate?: string | null;
  dueDate?: string | null;
  terms?: string | null;
  incoterm?: string | null; delivery_place?: string | null; lead_time?: string | null; warranty?: string | null;
  currency?: string | null;
  lines?: { description?: string | null; unit?: string | null; qty: number; unit_price: number }[];
  storedTotal?: number | null;
  computedTotal?: number | null;
  // tenders
  requirements?: { mandatory: boolean; status: string; clause?: string | null; text: string }[];
  pricesInTechnical?: string[];
  hasLogo?: boolean;
};

const WEIGHTS: Record<string, [string, number]> = {
  completeness: ["Content completeness", 15], accuracy: ["Accuracy and factual integrity", 15], relevance: ["Relevance to the requirement", 15],
  depth: ["Depth of analysis", 15], numbers: ["Financial and numerical accuracy", 10], research: ["Research and sources", 10],
  writing: ["Writing quality", 5], design: ["Presentation", 5], compliance: ["Compliance with requirements", 5], consistency: ["Internal consistency", 5],
};
// Numbers matter more for money documents (PDQS §9: weights adjusted by type).
const MONEY_WEIGHTS: Partial<Record<string, number>> = { numbers: 30, completeness: 20, accuracy: 20 };

const STOP = new Set("about above after again against their there these those which while would could should other with within without from into your yours ours have this that will shall must also been being were what when where whom whose please kindly dear regards thanks thank provide supply including include".split(" "));
const words = (s: string) => s.toLowerCase().match(/[a-z][a-z-]{4,}/g) ?? [];
const textOf = (s: Sec) => [s.heading, ...s.paragraphs.map((p) => p.text), ...(s.bullets ?? []).map((b) => b.text), ...(s.table?.rows ?? []).flatMap((r) => r.cells)].join(" ");
const clamp = (n: number) => Math.max(0, Math.min(1, n));

export function readiness(score: number, critical: boolean): Readiness {
  if (critical) return { label: "Blocked", status: "Fix the critical issues before sending", tone: "bad" };
  if (score >= 95) return { label: "Premium quality", status: "Ready for approval and release", tone: "good" };
  if (score >= 85) return { label: "Submission candidate", status: "Ready for a final human review", tone: "good" };
  if (score >= 75) return { label: "Professional draft", status: "Needs further review", tone: "ok" };
  if (score >= 60) return { label: "Preliminary draft", status: "Internal review only", tone: "warn" };
  return { label: "Incomplete", status: "Needs substantial improvement", tone: "bad" };
}

/** Paragraph-opening monotony and hedging, measured on the prose only. */
export function writingStyle(paragraphs: string[]) {
  const ps = paragraphs.map((p) => p.trim()).filter((p) => p.split(/\s+/).length >= 8);
  const weOpen = ps.length ? ps.filter((p) => /^we\b/i.test(p)).length / ps.length : 0;
  const all = ps.join(" ");
  const weWill = (all.match(/\bwe will\b/gi) ?? []).length;
  const hedges = (all.match(/\b(?:will|to) be (?:agreed|confirmed)\b|\bwe will (?:agree|confirm|assess|not assume|not presume|seek agreement)\b|\bremains? subject to\b|\bwithout assuming\b/gi) ?? []).length;
  return { weOpen, weWill, hedges };
}

export function evaluate(d: QualityInput): Quality {
  const issues: Issue[] = [];
  const s: Record<string, number | null> = Object.fromEntries(Object.keys(WEIGHTS).map((k) => [k, null]));
  const money = d.kind === "quote" || d.kind === "invoice";
  const drafted = !!d.standard || d.kind === "pitch_deck";
  const all = d.sections.map(textOf).join("\n");
  const paras = d.sections.flatMap((x) => [...x.paragraphs, ...(x.bullets ?? [])]);
  const gaps = (all.match(/\[needs info/gi) ?? []).length;

  // ── Drafted documents (proposals, tenders, plans) ──
  if (drafted) {
    if (!d.sections.length) issues.push({ level: "critical", text: "The document has no content yet.", fix: "Generate the draft." });
    let secRatio = 1, tabRatio = 1;
    if (d.standard) {
      const req = requiredSections(d.standard, d.length);
      const present = new Set(d.sections.filter((x) => x.paragraphs.length || x.bullets?.length || x.table?.rows.length).map((x) => x.id));
      const missing = req.filter((r) => !present.has(r.id));
      secRatio = req.length ? (req.length - missing.length) / req.length : 1;
      for (const m of missing) issues.push({ level: "major", text: `Missing required section: ${m.heading}.`, fix: "Regenerate, or add the section and its content." });
      const tables = req.flatMap((r) => { const t = requiredTable(d.standard, r.id, d.length); return t ? [{ r, t }] : []; });
      const okTables = tables.filter(({ r, t }) => {
        const rows = d.sections.find((x) => x.id === r.id)?.table?.rows.length ?? 0;
        if (rows) return true;
        if (t.factsOnly) issues.push({ level: "major", text: `"${t.title}" has no rows: no confirmed facts describe comparable past projects.`, fix: "Add past projects in Business profile, then regenerate this section." });
        else if (present.has(r.id)) issues.push({ level: "major", text: `"${t.title}" is missing from ${r.heading}.`, fix: "Regenerate the section." });
        return false;
      });
      tabRatio = tables.length ? okTables.length / tables.length : 1;
    }
    s.completeness = clamp(0.6 * secRatio + 0.25 * tabRatio + 0.15 * (1 - Math.min(1, gaps / 10)));
    if (gaps) issues.push({ level: gaps > 5 ? "major" : "minor", text: `${gaps} [needs info] gap${gaps === 1 ? "" : "s"} still to fill.`, fix: "Add the missing facts, or edit the text." });

    const untraced = d.check?.untraced ?? 0;
    s.accuracy = clamp(1 - untraced / Math.max(6, paras.length));
    if (untraced) issues.push({ level: "major", text: `${untraced} figure${untraced === 1 ? " doesn't" : "s don't"} match your facts, price list or research.`, fix: "Check each highlighted figure; confirm it as a fact or remove it." });

    // Relevance: the client's own terms (from their request) should appear in the document.
    if (d.clientRequest && d.clientRequest.length > 60) {
      const counts = new Map<string, number>();
      for (const w of words(d.clientRequest)) if (!STOP.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
      const key = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([w]) => w);
      const have = new Set(words(all));
      const covered = key.filter((w) => have.has(w)).length / Math.max(1, key.length);
      s.relevance = clamp(covered / 0.8);
      if (covered < 0.6) issues.push({ level: "major", text: "The draft doesn't use much of the client's own wording from their request.", fix: "Regenerate, or answer their points in their terms." });
    } else {
      const named = d.clientName ? all.toLowerCase().includes(d.clientName.toLowerCase().split(/\s+/)[0]) : false;
      s.relevance = d.clientName ? (named ? 0.9 : 0.6) : 0.7;
      if (!d.clientName && d.kind !== "business_plan") issues.push({ level: "minor", text: "No client is set.", fix: "Pick the client in the Export panel." });
    }

    // Depth: written words against the planned length.
    const target = (d.outline ?? []).reduce((t, o) => t + (o.words ?? 0), 0);
    const written = all.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)).length;
    if (target > 0) {
      const ratio = written / target;
      s.depth = clamp(ratio / 0.85);
      if (ratio < 0.6) issues.push({ level: "major", text: `The draft is much shorter than planned (about ${Math.round(ratio * 100)}% of the target length).`, fix: "Regenerate at the same length, or expand the thinnest sections." });
    }

    if (d.researchAttached) {
      const cited = paras.some((p) => p.sources?.some((x) => /^R\d+$/.test(x))) || d.sections.some((x) => x.table?.rows.some((r) => r.sources?.some((y) => /^R\d+$/.test(y))));
      s.research = cited ? 1 : 0.4;
      if (!cited) issues.push({ level: "minor", text: "The attached research isn't cited anywhere.", fix: "Regenerate, or add findings from the research brief." });
    }

    const short = paras.filter((p) => p.text.trim().split(/\s+/).length < 8).length;
    const style = writingStyle(d.sections.flatMap((x) => x.paragraphs.map((p) => p.text)));
    s.writing = clamp(Math.min(1 - (short / Math.max(1, paras.length)) * 0.8, 1 - Math.max(0, style.weOpen - 0.35) * 1.5, 1 - Math.max(0, style.hedges - 2) * 0.1));
    if (style.weOpen > 0.45) issues.push({ level: style.weOpen > 0.65 ? "major" : "minor", text: `${Math.round(style.weOpen * 100)}% of paragraphs start with "We" ("We will…" ${style.weWill}×). It reads as repetitive.`, fix: "Regenerate, or rewrite openings to lead with the delivery, the team or the condition." });
    if (style.hedges > 4) issues.push({ level: "minor", text: `The text hedges a lot (${style.hedges} sentences about what will be "agreed", "confirmed" or "not assumed").`, fix: "State firm commitments; keep open points in the assumptions section." });

    // Addressee: a title "… for X" should name the client on record.
    const forWho = d.title.match(/\bfor\s+(?:the\s+)?([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,4})\s*$/)?.[1];
    if (forWho && d.clientName && !d.clientName.toLowerCase().includes(forWho.toLowerCase().split(/\s+/)[0]) && !forWho.toLowerCase().includes(d.clientName.toLowerCase().split(/\s+/)[0])) {
      issues.push({ level: "major", text: `The title is for ${forWho}, but the client on record is "${d.clientName}" — the cover, signature block and link will show "${d.clientName}".`, fix: `Set the client to ${forWho} in the Export panel (add them under Clients first if needed).` });
      s.consistency = Math.min(s.consistency ?? 1, 0.6);
    }

    const heads = d.sections.map((x) => x.heading.toLowerCase().trim());
    const dup = heads.filter((h, i) => heads.indexOf(h) !== i);
    s.consistency = Math.min(s.consistency ?? 1, dup.length ? 0.6 : 1);
    if (dup.length) issues.push({ level: "minor", text: `Repeated section heading: ${dup[0]}.`, fix: "Rename or merge the sections." });
  }

  // ── Quotations and invoices (PDQS/004) ──
  if (money) {
    const lines = d.lines ?? [];
    const fields: [boolean, string][] = [
      [!!d.number, d.kind === "invoice" ? "an invoice number" : "a quotation number"], [!!d.issueDate, "an issue date"], [!!d.clientName, "the customer"],
      [!!d.currency, "the currency"], [!!d.dueDate || /valid/i.test(d.terms ?? ""), d.kind === "invoice" ? "a due date" : "a validity date"],
      [/pay|days|deposit|advance|milestone/i.test(d.terms ?? ""), "payment terms"],
      // PDQS/004 §4.1: delivery terms and warranty are minimum quotation content.
      ...(d.kind === "quote" ? [[!!(d.incoterm || d.delivery_place || d.lead_time) || /deliver|incoterm|exw|fob|cif|dap|ddp/i.test(d.terms ?? ""), "delivery terms"], [!!d.warranty || /warrant|guarantee/i.test(d.terms ?? ""), "a warranty statement"]] as [boolean, string][] : []),
    ];
    const missing = fields.filter(([ok]) => !ok).map(([, n]) => n);
    if (!lines.length) issues.push({ level: "critical", text: "There are no line items.", fix: "Add at least one item." });
    if (!d.clientName) issues.push({ level: "critical", text: "No customer is set.", fix: "Pick the client." });
    const FIX: Record<string, string> = {
      "payment terms": "Add payment terms in the Terms box.",
      "delivery terms": "Fill in the Incoterm, named place or delivery time below the lines.",
      "a warranty statement": "Fill in the Warranty field below the lines, or state that none applies.",
    };
    for (const m of missing.filter((m) => m !== "the customer")) issues.push({ level: m === "delivery terms" || m === "a warranty statement" ? "minor" : "major", text: `Missing ${m}.`, fix: FIX[m] });
    s.completeness = clamp((fields.length - missing.length) / fields.length) * (lines.length ? 1 : 0.3);

    const bad = lines.filter((l) => !(Number(l.qty) > 0) || !(Number(l.unit_price) >= 0) || !l.unit || !(l.description ?? "").trim());
    s.accuracy = lines.length ? clamp(1 - bad.length / lines.length) : 0;
    if (bad.length) issues.push({ level: "major", text: `${bad.length} line${bad.length === 1 ? " is" : "s are"} missing a description, unit, quantity or price.`, fix: "Complete every line." });

    if (d.storedTotal != null && d.computedTotal != null) {
      const ok = Math.abs(Number(d.storedTotal) - Number(d.computedTotal)) < 0.01;
      s.numbers = ok ? 1 : 0;
      if (!ok) issues.push({ level: "critical", text: "The saved total doesn't match the line items.", fix: "Open the line items and save again to recalculate." });
    }
    if (d.issueDate && d.dueDate && d.dueDate < d.issueDate) { s.consistency = 0.4; issues.push({ level: "major", text: "The due/validity date is before the issue date." }); }
    else s.consistency = 1;
  }

  // ── Tenders: requirement compliance and envelope separation ──
  if (d.kind === "tender") {
    const reqs = (d.requirements ?? []).filter((r) => r.status !== "not_applicable");
    if (reqs.length) {
      const met = reqs.filter((r) => r.status === "met").length;
      s.compliance = met / reqs.length;
      const gapsM = reqs.filter((r) => r.mandatory && r.status === "gap");
      if (gapsM.length) issues.push({ level: "critical", text: `${gapsM.length} mandatory requirement${gapsM.length === 1 ? " is" : "s are"} not addressed${gapsM[0].clause ? ` (e.g. ${gapsM[0].clause})` : ""}.`, fix: "Answer each one in the compliance matrix, or mark it not applicable." });
      const review = reqs.filter((r) => r.status === "in_review").length;
      if (review) issues.push({ level: "minor", text: `${review} requirement${review === 1 ? " is" : "s are"} still under review.` });
    } else {
      issues.push({ level: "major", text: "No tender requirements have been extracted yet.", fix: "Upload the tender documents to build the compliance matrix." });
      s.compliance = 0.3;
    }
    if (d.pricesInTechnical?.length) {
      issues.push({ level: "critical", text: `The technical envelope mentions prices (${d.pricesInTechnical.slice(0, 2).join(", ")}). That can disqualify the bid.`, fix: "Remove all prices from the technical proposal." });
      s.consistency = 0;
    }
  }

  // Presentation (full design checks arrive with the professional export layer).
  if (drafted || money) {
    const parts = [d.hasLogo ? 1 : 0.6, d.clientName || d.kind === "business_plan" ? 1 : 0.7, d.title.trim().length > 6 ? 1 : 0.7];
    s.design = parts.reduce((a, b) => a + b, 0) / parts.length;
    if (!d.hasLogo) issues.push({ level: "minor", text: "No company logo on the document.", fix: "Add your logo in Settings." });
  }

  const criteria: Criterion[] = Object.entries(WEIGHTS).map(([key, [name, w]]) => ({ key, name, weight: money ? MONEY_WEIGHTS[key] ?? w : w, score: s[key] }));
  const used = criteria.filter((c) => c.score !== null);
  const wsum = used.reduce((t, c) => t + c.weight, 0) || 1;
  const score = Math.round((used.reduce((t, c) => t + c.weight * (c.score as number), 0) / wsum) * 100);
  const criticals = issues.filter((i) => i.level === "critical");
  const order = { critical: 0, major: 1, minor: 2 } as const;
  return {
    score,
    readiness: readiness(score, criticals.length > 0),
    criticals,
    issues: issues.filter((i) => i.level !== "critical").sort((a, b) => order[a.level] - order[b.level]),
    criteria: criteria.map((c) => ({ ...c, weight: c.score === null ? 0 : Math.round((c.weight / wsum) * 100) })),
  };
}

