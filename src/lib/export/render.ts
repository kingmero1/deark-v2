/**
 * Renders any document to a standalone HTML page (used by the print view,
 * the client view link and the PDF/Word export). Templates are HTML + CSS.
 */
import { computeTotals, tenderSum } from "../calc/totals";
import { money } from "../format";
import { cleanSection } from "../ai/cleanup";
import type { Projection } from "../calc/projection";

export type Template = "modern" | "classic" | "minimal" | "bold";

export type RenderInput = {
  doc: {
    kind: string; title: string; number: string | null; issue_date: string | null; due_date: string | null; currency: string;
    discount_pct: number; terms: string | null; template: Template; content: { sections?: Section[] } | null;
    revision?: number | null; incoterm?: string | null; delivery_place?: string | null; lead_time?: string | null; warranty?: string | null;
  };
  workspace: { name: string; brand_color: string; vat_rate: number; tax_label?: string; logoUrl?: string | null; address?: string | null; phone?: string | null; email?: string | null; website?: string | null; watermark?: boolean; letterhead?: { header: string | null; footer: string | null } | null };
  client: { name: string; address: string | null; email: string | null } | null;
  lines: { section: string | null; ref_no: string | null; description: string; note: string | null; unit: string; qty: number; unit_price: number; unit_price_usd: number; taxable: boolean }[];
  projection?: Projection | null;
  fxRate?: number;
  envelope?: "technical" | "commercial";
  /** One-page summary: only the first section and the headline figures. */
  summary?: boolean;
  /** Tender technical envelope: requirement-by-requirement compliance matrix (PDQS/001 §1.2). */
  compliance?: { clause: string | null; text: string; mandatory: boolean; status: string; response: string | null }[];
};

type Para = { text: string; sources?: string[] };
type Table = { title: string; columns: string[]; rows: { cells: string[]; sources?: string[] }[] };
type Section = { id: string; heading: string; paragraphs: Para[]; bullets?: Para[]; gaps?: string[]; table?: Table };

function tableHtml(t: Table) {
  if (!t.rows.length) return "";
  return `<table class="reg"><caption>${esc(t.title)}</caption><thead><tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r) => `<tr>${t.columns.map((_, i) => `<td>${rich(r.cells[i] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

const STATUS_LABEL: Record<string, string> = { met: "Compliant", in_review: "Under review", gap: "Not yet addressed", not_applicable: "Not applicable" };
function complianceHtml(rows: NonNullable<RenderInput["compliance"]>) {
  if (!rows.length) return "";
  return `<section><h2>Technical compliance matrix</h2>${tableHtml({ title: "Requirement-by-requirement response", columns: ["Clause", "Requirement", "Mandatory", "Status", "Our response"],
    rows: rows.map((r) => ({ cells: [r.clause ?? "", r.text, r.mandatory ? "Yes" : "No", STATUS_LABEL[r.status] ?? r.status, r.response ?? ""] })) })}</section>`;
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const color = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#011D4D");
const fmt = (n: number, cur: string) => esc(money(n, cur));
const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "");

/** Highlight [needs info: …] tags so nobody misses them. */
function rich(text: string) {
  return esc(text).replace(/\[needs info:?([^\]]*)\]/gi, (_, w) => `<mark class="gap">[needs info${w ? ":" + w : ""}]</mark>`);
}

const KIND_TITLE: Record<string, string> = {
  proposal: "Proposal", quote: "Quotation", invoice: "Invoice", projection: "Financial projection",
  business_plan: "Business plan", pitch_deck: "Pitch deck", tender: "Technical proposal", company_profile: "Company profile", commercial_proposal: "Commercial proposal",
};

function css(t: Template, brand: string) {
  const serif = t === "classic";
  return `
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: ${serif ? "'Source Serif 4', Georgia, serif" : "Inter, 'Helvetica Neue', Arial, sans-serif"}; font-size: 11pt; line-height: 1.55; color: #12131A; }
  h1, h2, h3 { font-family: ${serif ? "'Source Serif 4', Georgia, serif" : "Manrope, Inter, Arial, sans-serif"}; line-height: 1.2; }
  .wrap { max-width: 800px; margin: 0 auto; padding: 32px 36px; }
  header.top { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding: ${t === "modern" || t === "bold" ? "24px 28px" : "0 0 16px"};
    ${t === "modern" ? `background: ${brand}; color: #fff; border-radius: 4px;` : t === "bold" ? `background: ${brand}; color: #fff; padding-top: 60px; padding-bottom: 40px;` : t === "classic" ? `border-bottom: 2px solid ${brand};` : "border-bottom: 1px solid #E3E6EE;"} }
  header.top .co { font-family: Manrope, Inter, sans-serif; font-weight: 800; font-size: ${t === "bold" ? "22pt" : "15pt"}; letter-spacing: -0.01em; }
  header.top .meta { text-align: right; font-size: 9.5pt; opacity: .9; }
  header.top .contact { font-size: 9pt; opacity: .85; margin-top: 4px; max-width: 360px; }
  header.top .kind { font-weight: 700; font-size: 13pt; letter-spacing: .04em; text-transform: uppercase; }
  .title { font-size: ${t === "bold" ? "26pt" : "20pt"}; margin: 28px 0 6px; ${t === "minimal" ? "font-weight: 600;" : ""} }
  .for { color: #5B6070; margin-bottom: 24px; }
  h2 { font-size: 14pt; margin: 26px 0 8px; ${t === "classic" ? `color: ${brand};` : ""} ${t === "minimal" ? "font-weight: 600;" : ""} }
  p { margin: 0 0 10px; }
  ul { margin: 0 0 12px; padding-left: 20px; }
  mark.gap { background: #FDE68A; padding: 0 3px; border-radius: 2px; font-family: Inter, sans-serif; font-size: 9.5pt; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 10pt; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-weight: 700; padding: 7px 6px; border-bottom: 2px solid ${brand}; }
  table.reg { font-size: 9.5pt; page-break-inside: auto; } table.reg thead { display: table-header-group; } table.reg tr { page-break-inside: avoid; }
  table.reg td { vertical-align: top; padding: 6px; border-bottom: 1px solid #E3E6EE; } table.reg th { background: #F4F6FA; }
  table.reg caption { caption-side: top; text-align: left; font-weight: 700; font-size: 9.5pt; color: #5B6070; padding: 0 0 4px; }
  td { padding: 7px 6px; border-bottom: 1px solid #EEF0F5; vertical-align: top; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  td .note { color: #5B6070; font-size: 9pt; }
  tr.sec td { font-weight: 700; background: #F6F7FB; }
  .totals { margin-left: auto; width: 300px; }
  .totals td { border: 0; padding: 4px 6px; }
  .totals tr.grand td { font-weight: 800; font-size: 13pt; border-top: 2px solid #12131A; padding-top: 8px; }
  .terms { margin-top: 24px; font-size: 9.5pt; color: #2B2E3A; }
  .slide { page-break-after: always; border: 1px solid #E3E6EE; border-radius: 6px; padding: 36px 40px; margin-bottom: 20px; min-height: 360px; }
  .slide .kicker { text-transform: uppercase; letter-spacing: .1em; font-size: 9pt; font-weight: 700; color: ${brand}; }
  .slide h2 { font-size: 22pt; margin: 6px 0 14px; color: #12131A; }
  .sign { margin-top: 36px; display: flex; gap: 40px; } .sign div { flex: 1; border-top: 1px solid #12131A; padding-top: 6px; font-size: 9.5pt; color: #5B6070; }
  footer { margin-top: 36px; font-size: 8.5pt; color: #5B6070; border-top: 1px solid #E3E6EE; padding-top: 8px; }`;
}

function sectionsHtml(sections: Section[], deck: boolean) {
  return sections.map((s) => {
    const body = s.paragraphs.map((p) => `<p>${rich(p.text)}</p>`).join("") +
      (s.bullets?.length ? `<ul>${s.bullets.map((b) => `<li>${rich(b.text)}</li>`).join("")}</ul>` : "") +
      (s.table ? tableHtml(s.table) : "");
    return deck
      ? `<section class="slide"><div class="kicker">${esc(s.heading)}</div>${s.paragraphs[0] ? `<h2>${rich(s.paragraphs[0].text)}</h2>` : ""}${s.paragraphs.slice(1).map((p) => `<p>${rich(p.text)}</p>`).join("")}${s.bullets?.length ? `<ul>${s.bullets.map((b) => `<li>${rich(b.text)}</li>`).join("")}</ul>` : ""}</section>`
      : `<section><h2>${esc(s.heading)}</h2>${body}</section>`;
  }).join("\n");
}

function linesHtml(input: RenderInput) {
  const { doc, lines, workspace } = input;
  const cur = doc.currency;
  if (doc.kind === "tender") {
    const fx = input.fxRate ?? 1;
    const showUsd = cur !== "USD";
    const sum = tenderSum(lines.map((l) => ({ qty: Number(l.qty), unit_price: Number(l.unit_price), unit_price_usd: Number(l.unit_price_usd) })), fx);
    let lastSection: string | null = null;
    const rows = lines.map((l) => {
      const sec = l.section && l.section !== lastSection ? `<tr class="sec"><td colspan="${showUsd ? 8 : 6}">${esc(l.section)}</td></tr>` : "";
      lastSection = l.section;
      return `${sec}<tr><td>${esc(l.ref_no)}</td><td>${esc(l.description)}</td><td>${esc(l.unit)}</td><td class="num">${Number(l.qty).toLocaleString()}</td>
        ${showUsd ? `<td class="num">${l.unit_price_usd ? fmt(l.unit_price_usd, "USD") : "—"}</td>` : ""}<td class="num">${fmt(l.unit_price, cur)}</td>
        ${showUsd ? `<td class="num">${l.unit_price_usd ? fmt(l.unit_price_usd * l.qty, "USD") : "—"}</td>` : ""}<td class="num">${fmt(l.unit_price * l.qty, cur)}</td></tr>`;
    }).join("");
    const head = showUsd
      ? `<th class="num">Rate USD</th><th class="num">Rate ${esc(cur)}</th><th class="num">Amount USD</th><th class="num">Amount ${esc(cur)}</th>`
      : `<th class="num">Rate</th><th class="num">Amount</th>`;
    const totals = showUsd
      ? `<tr><td>Total USD</td><td class="num">${fmt(sum.usd, "USD")}</td></tr><tr><td>Total ${esc(cur)}</td><td class="num">${fmt(sum.local, cur)}</td></tr>
         <tr class="grand"><td>Tender sum (${esc(cur)} equivalent at ${fx.toLocaleString("en")} per USD)</td><td class="num">${fmt(sum.localEquivalent, cur)}</td></tr>`
      : `<tr class="grand"><td>Tender sum</td><td class="num">${fmt(sum.local, cur)}</td></tr>`;
    return `<h2>Priced bill of quantities</h2><table><thead><tr><th>No.</th><th>Description</th><th>Unit</th><th class="num">Qty</th>${head}</tr></thead><tbody>${rows}</tbody></table>
      <table class="totals">${totals}</table>`;
  }
  const t = computeTotals(lines.map((l) => ({ qty: Number(l.qty), unit_price: Number(l.unit_price), taxable: l.taxable })), { discountPct: Number(doc.discount_pct), vatRate: Number(workspace.vat_rate) });
  const rows = lines.map((l) => `<tr><td>${esc(l.description)}${l.note ? `<div class="note">${esc(l.note)}</div>` : ""}</td><td class="num">${Number(l.qty).toLocaleString()} ${esc(l.unit)}</td><td class="num">${fmt(l.unit_price, cur)}</td><td class="num">${fmt(l.qty * l.unit_price, cur)}</td></tr>`).join("");
  return `<table><thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr></thead><tbody>${rows}</tbody></table>
    <table class="totals"><tr><td>Subtotal</td><td class="num">${fmt(t.subtotal, cur)}</td></tr>
    ${t.discount ? `<tr><td>Discount (${t.discountPct}%)</td><td class="num">−${fmt(t.discount, cur)}</td></tr>` : ""}
    <tr><td>${esc(workspace.tax_label || "Tax")} ${t.vatRate}%</td><td class="num">${fmt(t.vat, cur)}</td></tr><tr class="grand"><td>Total</td><td class="num">${fmt(t.total, cur)}</td></tr></table>`;
}

function projectionHtml(p: Projection, cur: string, compact = false) {
  const acct = (n: number | null) => n === null ? "—" : Math.round(n) === 0 ? "–" : n < 0 ? `(${fmt(-n, cur)})` : fmt(n, cur);
  const pc = (n: number | null) => (n === null ? "—" : `${n}%`);
  const x = (n: number | null) => (n === null ? "—" : `${n.toFixed(2)}×`);
  type Y = Projection["years"][number];
  const table = (title: string, rows: [string, (y: Y) => string, boolean?][]) =>
    `<h2>${esc(title)}</h2><table><thead><tr><th>${esc(cur)}</th>${p.years.map((y) => `<th class="num">${y.year}</th>`).join("")}</tr></thead><tbody>${rows.map(([l, f, b]) => `<tr${b ? ' style="font-weight:700"' : ""}><td>${esc(l)}</td>${p.years.map((y) => `<td class="num">${f(y)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const m = p.metrics;
  const fails = p.checks.filter((c) => !c.pass);
  if (compact) return [
    `<h2>Key figures</h2><table><tbody>
      <tr><td>Break-even</td><td class="num">${p.breakEvenMonth ? `Month ${p.breakEvenMonth}` : `Not reached in ${p.horizonYears} years`}</td><td>Peak funding need</td><td class="num">${acct(m.peakFundingNeed)}</td></tr>
      <tr><td>NPV at ${m.discountRatePct}%</td><td class="num">${acct(m.npv)}</td><td>IRR</td><td class="num">${pc(m.irrPct)}</td></tr></tbody></table>`,
    table("Headline figures", [["Revenue", (y) => acct(y.revenue)], ["Net profit", (y) => acct(y.netProfit), true], ["Closing cash", (y) => acct(y.cashFlow.closingCash)]]),
  ].join("\n");
  return [
    `<h2>Key figures</h2><table><tbody>
      <tr><td>Break-even</td><td class="num">${p.breakEvenMonth ? `Month ${p.breakEvenMonth}` : `Not reached in ${p.horizonYears} years`}</td><td>Lowest cash</td><td class="num">${acct(p.lowestCash)}${p.lowestCashMonth ? ` (month ${p.lowestCashMonth})` : ""}</td></tr>
      <tr><td>NPV at ${m.discountRatePct}%</td><td class="num">${acct(m.npv)}</td><td>IRR</td><td class="num">${pc(m.irrPct)}</td></tr>
      <tr><td>Peak funding need</td><td class="num">${acct(m.peakFundingNeed)}</td><td>Lowest DSCR</td><td class="num">${x(m.minDscr)}</td></tr>
      <tr><td>ROI over ${p.horizonYears} years</td><td class="num">${pc(m.roiPct)}</td><td>Payback</td><td class="num">${m.paybackMonth ? `Month ${m.paybackMonth}` : "—"}</td></tr></tbody></table>`,
    table("Profit and loss", [
      ["Revenue", (y) => acct(y.revenue)], ["Cost of sales", (y) => acct(-y.cogs)], ["Gross profit", (y) => acct(y.grossProfit), true], ["Operating costs", (y) => acct(-y.opex)],
      ["EBITDA", (y) => acct(y.ebitda), true], ["Depreciation", (y) => acct(-y.depreciation)], ["Interest", (y) => acct(-y.interest)], ["Profit before tax", (y) => acct(y.profitBeforeTax), true],
      ["Tax", (y) => acct(-y.tax)], ["Net profit", (y) => acct(y.netProfit), true], ["Net margin", (y) => pc(y.netMarginPct)],
    ]),
    table("Cash flow", [
      ["Operations", (y) => acct(y.cashFlow.operating)], ["Investment", (y) => acct(y.cashFlow.investing)], ["Financing", (y) => acct(y.cashFlow.financing)],
      ["Closing cash", (y) => acct(y.cashFlow.closingCash), true], ["Free cash flow", (y) => acct(y.cashFlow.freeCashFlow)],
    ]),
    table("Balance sheet (year end)", [
      ["Cash", (y) => acct(y.balance.cash)], ["Receivables", (y) => acct(y.balance.receivables)], ["Inventory", (y) => acct(y.balance.inventory)], ["Fixed assets", (y) => acct(y.balance.fixedAssets)],
      ["Total assets", (y) => acct(y.balance.totalAssets), true], ["Payables", (y) => acct(y.balance.payables)], ["Loan", (y) => acct(y.balance.loan)],
      ["Equity", (y) => acct(y.balance.totalEquity)], ["Total liabilities and equity", (y) => acct(y.balance.totalLiabilities + y.balance.totalEquity), true],
    ]),
    p.years.some((y) => y.debt.opening || y.debt.drawdown) ? table("Debt schedule", [
      ["Opening", (y) => acct(y.debt.opening)], ["Drawn", (y) => acct(y.debt.drawdown)], ["Interest", (y) => acct(y.debt.interest)], ["Repaid", (y) => acct(-y.debt.repayment)],
      ["Closing", (y) => acct(y.debt.closing), true], ["DSCR", (y) => x(y.ratios.dscr)],
    ]) : "",
    `<p style="font-size:9pt;color:#5B6070">Scenario: ${esc(p.scenario)}. All figures are calculated from the stated assumptions. Model checks: ${fails.length ? fails.map((c) => `${esc(c.name)} — ${c.pass ? "pass" : "warning" in c ? "warning" : "FAIL"}`).join("; ") : "all pass (balance sheet, cash and debt reconcile)"}.</p>`,
  ].join("\n");
}

/** Delivery terms on a quotation: Incoterm and place, lead time, warranty. */
function quoteDetailsHtml(doc: RenderInput["doc"]) {
  const rows: [string, string][] = [];
  if (doc.incoterm) rows.push(["Delivery terms", `${doc.incoterm} ${doc.delivery_place ?? ""} (Incoterms® 2020)`.replace(/\s+/g, " ").trim()]);
  else if (doc.delivery_place) rows.push(["Delivery to", doc.delivery_place]);
  if (doc.lead_time) rows.push(["Delivery time", doc.lead_time]);
  if (doc.warranty) rows.push(["Warranty", doc.warranty]);
  if (!rows.length) return "";
  return `<table class="terms" style="border-collapse:collapse;margin-top:20px">${rows.map(([k, v]) => `<tr><td style="padding:3px 16px 3px 0;color:#5B6070;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:3px 0">${esc(v).replace(/\n/g, "<br>")}</td></tr>`).join("")}</table>`;
}

export function renderDocumentHtml(input: RenderInput) {
  const { doc, workspace, client } = input;
  const brand = color(workspace.brand_color);
  const t: Template = (["modern", "classic", "minimal", "bold"] as const).includes(doc.template) ? doc.template : "modern";
  const sections = (doc.content?.sections ?? []).map((s) => cleanSection(s));
  const isMoney = doc.kind === "quote" || doc.kind === "invoice" || doc.kind === "commercial_proposal";
  const showBoq = doc.kind === "tender" && input.envelope === "commercial";
  const kindTitle = doc.kind === "tender" && input.envelope === "commercial" ? "Commercial proposal" : KIND_TITLE[doc.kind] ?? "Document";

  const body = [
    sections.length && !showBoq ? sectionsHtml(sections, doc.kind === "pitch_deck") : "",
    doc.kind === "tender" && !showBoq && input.compliance ? complianceHtml(input.compliance) : "",
    doc.kind === "commercial_proposal" && input.lines.length ? `<h2>Price schedule</h2>` : "",
    isMoney || showBoq ? linesHtml(input) : "",
    input.projection && (doc.kind === "projection" || doc.kind === "business_plan") ? projectionHtml(input.projection, doc.currency, input.summary) : "",
    doc.kind === "quote" || doc.kind === "commercial_proposal" ? quoteDetailsHtml(doc) : "",
    isMoney && doc.terms ? `<div class="terms"><strong>Terms</strong><br>${esc(doc.terms).replace(/\n/g, "<br>")}</div>` : "",
    doc.kind === "proposal" || doc.kind === "quote" || doc.kind === "commercial_proposal" ? `<div class="sign"><div>Accepted for ${esc(client?.name ?? "the client")} — name, signature, date</div><div>For ${esc(workspace.name)}</div></div>` : "",
  ].join("\n");

  const contact = [workspace.address, workspace.phone, workspace.email, workspace.website].filter(Boolean).join(" · ");
  const lh = workspace.letterhead?.header ? workspace.letterhead : null;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(doc.title)}</title><style>${css(t, brand)}</style></head><body><div class="wrap">
  ${lh ? `<div class="letterhead" style="margin:-4px 0 14px;line-height:0"><img src="${esc(lh.header!)}" alt="" style="width:100%;height:auto;display:block"></div>
  <div class="lh-meta" style="display:flex;justify-content:flex-end;margin-bottom:6px;font-size:9.5pt;color:#2B2E3A;text-align:right"><div class="meta" style="text-align:right"><div class="kind">${esc(kindTitle)}</div>${doc.number ? `<div>${esc(doc.number)}${doc.revision ? ` · Rev ${doc.revision}` : ""}</div>` : doc.revision ? `<div>Rev ${doc.revision}</div>` : ""}<div>${date(doc.issue_date)}</div>${doc.due_date && isMoney ? `<div>${doc.kind === "invoice" ? "Due" : "Valid until"} ${date(doc.due_date)}</div>` : ""}</div></div>` : `<header class="top"><div>${workspace.logoUrl ? `<span class="logo-chip" style="display:inline-block;background:#fff;padding:6px 10px;border-radius:8px;margin-bottom:8px;line-height:0"><img src="${esc(workspace.logoUrl)}" alt="" style="max-height:40px;max-width:220px"></span><br>` : ""}<div class="co">${esc(workspace.name)}</div>${contact ? `<div class="contact">${esc(contact)}</div>` : ""}</div>
  <div class="meta"><div class="kind">${esc(kindTitle)}</div>${doc.number ? `<div>${esc(doc.number)}${doc.revision ? ` · Rev ${doc.revision}` : ""}</div>` : doc.revision ? `<div>Rev ${doc.revision}</div>` : ""}<div>${date(doc.issue_date)}</div>${doc.due_date && isMoney ? `<div>${doc.kind === "invoice" ? "Due" : "Valid until"} ${date(doc.due_date)}</div>` : ""}</div></header>`}
  <h1 class="title">${esc(doc.title)}</h1>
  ${client ? `<div class="for">Prepared for <strong>${esc(client.name)}</strong>${client.address ? ` · ${esc(client.address)}` : ""}</div>` : ""}
  ${body}
  ${lh?.footer ? `<div class="letterhead-foot" style="margin-top:28px;line-height:0"><img src="${esc(lh.footer)}" alt="" style="width:100%;height:auto;display:block"></div>` : `<footer>${esc(workspace.name)}${contact ? ` · ${esc(contact)}` : ""} · ${esc(kindTitle)}${doc.number ? ` ${esc(doc.number)}` : ""}</footer>`}
  ${workspace.watermark ? `<div class="made-with" style="margin-top:10px;text-align:center;font-size:8pt;color:#8a93a6">Made with <strong style="color:#011D4D">DEARK AI</strong> · deark.ai</div>` : ""}
  </div></body></html>`;
}

/** Envelope guard: find anything that looks like a price in technical-envelope text. */
// Real ISO 4217 codes only, so standards like "ISO 9001" or "API 5L" aren't mistaken for prices.
const CODES = (typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("currency") : ["NGN", "USD", "EUR", "GBP", "KES", "GHS", "ZAR", "INR", "AED", "CAD", "AUD"]).join("|");
const PRICE_RE = new RegExp(
  `(?:[$€£₦₹¥₵₱₩₪₺₴₽]|\\b(?:${CODES})\\b)\\s?\\d[\\d,]*(?:\\.\\d+)?(?:\\s?(?:k|m|million|bn|billion))?` +
  `|\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:(?:${CODES})\\b|naira|dollars|pounds|euros|rupees|shillings|rand|cedis)`, "g");

export function findPrices(text: string) {
  return [...text.matchAll(PRICE_RE)].map((m) => m[0]);
}

export function sectionsText(content: { sections?: Section[] } | null) {
  const list = Array.isArray(content?.sections) ? content.sections : [];
  return list.flatMap((s) => [s?.heading ?? "", ...(s?.paragraphs ?? []).map((p) => p?.text ?? ""), ...(s?.bullets ?? []).map((b) => b?.text ?? ""), ...(s?.table?.rows ?? []).map((r) => (r?.cells ?? []).join(" | "))]).join("\n");
}

export function countGaps(content: { sections?: Section[] } | null) {
  return (sectionsText(content).match(/\[needs info/gi) ?? []).length;
}
