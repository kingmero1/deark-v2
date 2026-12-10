/**
 * DEARK Professional Document Quality Standards (PDQS) — the structured form of
 * docs/standards/PDQS.md that the drafting engine and the quality checks both use.
 *
 * Front matter (cover page, document control, letter of transmittal, table of contents)
 * is produced by the export layer, not written by the AI, so it is not listed here.
 */
import type { DocLength } from "../jobs/templates";

export type TableSpec = {
  id: string;
  title: string;
  columns: string[];
  guidance: string;
  /** Every row must cite a confirmed fact (e.g. past projects); unsourced rows are dropped. */
  factsOnly?: boolean;
  /** Lowest length at which this table is required. */
  from: DocLength;
};

export type StdSection = {
  id: string;
  heading: string;
  guidance: string;
  /** "mandatory" always appears; "conditional" is chosen by the planner when the job needs it. */
  need: "mandatory" | "conditional";
  /** Lowest length at which a mandatory section is required (brief documents can drop some). */
  from?: DocLength;
  /** Relative share of the word budget. */
  weight: number;
  table?: TableSpec;
};

export type DocStandard = {
  code: string;
  name: string;
  purpose: string;
  questions: string[];
  sections: StdSection[];
  /** Section ids that must stay last, in this order. */
  closing: string[];
};

const RANK: Record<DocLength, number> = { brief: 0, standard: 1, detailed: 2 };
export const atLeast = (length: DocLength, from: DocLength = "brief") => RANK[length] >= RANK[from];

// ---------- shared tables ----------
const T = {
  scope: { id: "scope_matrix", title: "Scope of work matrix", columns: ["Activity", "Description", "Responsibility", "Output"], guidance: "One row per main activity in the scope. Responsibility is us, the client, or shared.", from: "brief" },
  deliverables: { id: "deliverables_register", title: "Deliverables register", columns: ["Deliverable", "Description", "Format", "Acceptance criteria", "Timing"], guidance: "Concrete outputs the client receives and how each is accepted. Timing only if known, else 'To be agreed'.", from: "standard" },
  schedule: { id: "project_schedule", title: "Project schedule", columns: ["Phase / activity", "Duration", "Depends on", "Milestone"], guidance: "Phases in order. Use durations from the brief or client request; otherwise write 'To be confirmed' — never invent dates.", from: "brief" },
  risks: { id: "risk_register", title: "Risk register", columns: ["Risk", "Likelihood", "Impact", "Mitigation", "Owner"], guidance: "Realistic risks for this specific job. Likelihood and impact as Low / Medium / High.", from: "standard" },
  experience: { id: "experience_schedule", title: "Relevant experience", columns: ["Project", "Client", "Year", "Scope / value", "Relevance"], guidance: "Only past projects stated in the facts, each row citing its fact. If none, return no rows.", factsOnly: true, from: "standard" },
  personnel: { id: "personnel_plan", title: "Personnel deployment plan", columns: ["Role", "Number", "Qualifications", "Phase deployed"], guidance: "Roles the work needs. Named people and qualifications only from facts; otherwise describe the required qualification.", from: "standard" },
  equipment: { id: "equipment_schedule", title: "Equipment schedule", columns: ["Equipment", "Quantity", "Purpose", "Owned / to be sourced"], guidance: "Equipment the work needs. Mark 'Owned' only if a fact says so; otherwise 'To be sourced'.", from: "detailed" },
  raci: { id: "raci", title: "Responsibility assignment (RACI)", columns: ["Activity", "Responsible", "Accountable", "Consulted", "Informed"], guidance: "Main activities against roles on both sides.", from: "detailed" },
  itp: { id: "inspection_test_plan", title: "Inspection and test plan", columns: ["Activity", "Check or test", "Standard / criteria", "Frequency", "Record"], guidance: "Quality checks for the main activities and the standard each is checked against.", from: "detailed" },
  swot: { id: "swot", title: "SWOT analysis", columns: ["Strengths", "Weaknesses", "Opportunities", "Threats"], guidance: "3–5 rows; each cell a short point. Strengths only from facts.", from: "brief" },
  competitors: { id: "competitive_benchmark", title: "Competitive benchmarking", columns: ["Competitor", "Offer", "Strengths", "Weaknesses", "How we differ"], guidance: "Only competitors named in the brief or research.", from: "standard" },
  roadmap: { id: "implementation_roadmap", title: "Implementation roadmap", columns: ["Milestone", "Activities", "Timing", "Dependency"], guidance: "Timing from the brief or projection; otherwise 'To be confirmed'.", from: "standard" },
  funds: { id: "use_of_funds", title: "Use of funds", columns: ["Item", "Amount", "Purpose", "Timing"], guidance: "Only amounts from the brief or FINANCIALS; otherwise leave the amount as '[needs info]'.", from: "brief" },
} satisfies Record<string, TableSpec>;

// ---------- PDQS/001 + 005 (light): business proposal sent to a client ----------
export const PROPOSAL_STANDARD: DocStandard = {
  code: "DEARK/PDQS/001",
  name: "Business proposal",
  purpose: "Show the client that we understand their need, can do the work, how we will do it, and why they can trust us.",
  questions: ["Do you understand our requirements?", "Can you execute the work?", "How will you execute it?", "Why should we trust you?"],
  closing: ["pricing", "assumptions", "next"],
  sections: [
    { id: "summary", heading: "Executive summary", need: "mandatory", weight: 1, guidance: "The client's need, what we propose, and the main outcome and value, in one or two paragraphs." },
    { id: "company", heading: "About us", need: "conditional", weight: 0.8, guidance: "Relevant background and capabilities from facts only." },
    { id: "requirements", heading: "Understanding of your requirements", need: "mandatory", weight: 1.3, guidance: "Interpret the client's objectives, constraints and specifications in detail, using their own terms from the client request. Show what success looks like for them." },
    { id: "objectives", heading: "Objectives and success criteria", need: "conditional", weight: 0.6, guidance: "Measurable outcomes the client should expect." },
    { id: "scope", heading: "Scope of work", need: "mandatory", weight: 1.2, guidance: "Activities, responsibilities and boundaries.", table: T.scope },
    { id: "solution", heading: "Proposed solution", need: "conditional", weight: 1.2, guidance: "What we will deliver: services, products, equipment or systems, using the selected price-list items." },
    { id: "methodology", heading: "Execution methodology", need: "mandatory", weight: 1.6, guidance: "Step by step, how the work will be done, the standards applied at each step, and how each step reduces the client's risk." },
    { id: "schedule", heading: "Project schedule", need: "mandatory", weight: 0.8, guidance: "Phases, durations and milestones.", table: T.schedule },
    { id: "team", heading: "Team and resources", need: "conditional", weight: 0.9, guidance: "People and equipment the work needs; named people, qualifications and owned equipment only from facts.", table: T.personnel },
    { id: "logistics", heading: "Procurement and logistics", need: "conditional", weight: 0.9, guidance: "Sourcing, transport, storage, mobilisation and delivery." },
    { id: "quality", heading: "Quality assurance", need: "conditional", weight: 0.8, guidance: "How quality is planned, checked and recorded; certifications only from facts.", table: T.itp },
    { id: "hse", heading: "Health, safety and environment", need: "conditional", weight: 0.8, guidance: "How the work is kept safe and environmentally sound; statistics only from facts." },
    { id: "risks", heading: "Risk management", need: "mandatory", from: "standard", weight: 0.9, guidance: "The main risks of this specific job and how each is controlled.", table: T.risks },
    { id: "deliverables", heading: "Deliverables", need: "mandatory", from: "standard", weight: 0.7, guidance: "Specific outputs and how each is accepted.", table: T.deliverables },
    { id: "experience", heading: "Relevant experience", need: "mandatory", weight: 1, guidance: "Comparable completed projects and clients, from facts only.", table: T.experience },
    { id: "compliance", heading: "Regulatory and standards compliance", need: "conditional", weight: 0.6, guidance: "Permits, certifications and industry standards that apply; held ones only from facts." },
    { id: "pricing", heading: "Pricing and terms", need: "mandatory", weight: 0.4, guidance: "Say pricing is set out in the accompanying quotation (no gap for the quotation itself). State payment terms only if they are in the facts; otherwise one [needs info: payment terms] tag." },
    { id: "assumptions", heading: "Assumptions and exclusions", need: "mandatory", from: "standard", weight: 0.5, guidance: "What this proposal assumes and what is not included; only what is stated or clearly implied by the brief or client request." },
    { id: "next", heading: "Next steps", need: "mandatory", weight: 0.4, guidance: "How to accept: reply or accept online via the link it was sent with; what happens after acceptance. No gaps for contact details or acceptance." },
  ],
};

// ---------- PDQS/001 + 010: technical envelope of a tender ----------
export const TENDER_TECH_STANDARD: DocStandard = {
  code: "DEARK/PDQS/010",
  name: "Tender technical proposal",
  purpose: "Prove technical capability and compliance with every technical requirement, with no commercial pricing.",
  questions: PROPOSAL_STANDARD.questions,
  closing: ["assumptions", "conclusion"],
  sections: [
    { id: "summary", heading: "Executive summary", need: "mandatory", weight: 1, guidance: "Understanding of the project, the proposed solution and our value, without any prices." },
    { id: "company", heading: "Company overview", need: "mandatory", weight: 0.8, guidance: "Corporate background, registrations and capabilities, from facts only." },
    { id: "requirements", heading: "Understanding of client requirements", need: "mandatory", weight: 1.3, guidance: "Detailed interpretation of the tender's objectives and specifications." },
    { id: "objectives", heading: "Project objectives", need: "conditional", weight: 0.5, guidance: "Expected outcomes and success criteria." },
    { id: "scope", heading: "Scope of work", need: "mandatory", weight: 1.2, guidance: "Activities, responsibilities and boundaries, following the tender's scope.", table: T.scope },
    { id: "solution", heading: "Technical solution", need: "conditional", weight: 1.2, guidance: "Proposed technology, equipment, systems or services." },
    { id: "specifications", heading: "Technical specifications and standards", need: "conditional", weight: 0.8, guidance: "Applicable specifications, codes and performance requirements named in the tender." },
    { id: "methodology", heading: "Execution methodology", need: "mandatory", weight: 1.6, guidance: "Step by step, how each scope item will be performed." },
    { id: "execution", heading: "Project execution plan", need: "mandatory", from: "standard", weight: 1, guidance: "Mobilisation, execution, monitoring, completion and handover." },
    { id: "schedule", heading: "Project schedule", need: "mandatory", weight: 0.8, guidance: "Activities, durations, dependencies and milestones.", table: T.schedule },
    { id: "organisation", heading: "Project organisation", need: "mandatory", from: "standard", weight: 0.8, guidance: "Organisation, reporting lines and responsibilities.", table: T.raci },
    { id: "personnel", heading: "Personnel deployment plan", need: "mandatory", weight: 0.9, guidance: "Required personnel, qualifications and experience; named people only from facts.", table: T.personnel },
    { id: "equipment", heading: "Equipment and resource plan", need: "mandatory", from: "standard", weight: 0.8, guidance: "Equipment, tools and materials; owned equipment only from facts.", table: T.equipment },
    { id: "logistics", heading: "Procurement and logistics plan", need: "conditional", weight: 0.7, guidance: "Sourcing, transportation, mobilisation and delivery." },
    { id: "quality", heading: "Quality assurance and quality control", need: "mandatory", weight: 0.9, guidance: "Inspection, testing and quality management; certifications only from facts.", table: T.itp },
    { id: "hse", heading: "Health, safety and environment", need: "mandatory", weight: 0.9, guidance: "HSE management, hazard identification and emergency response; statistics only from facts." },
    { id: "risks", heading: "Risk management", need: "mandatory", weight: 0.9, guidance: "Technical and operational risks and mitigations.", table: T.risks },
    { id: "experience", heading: "Relevant project experience", need: "mandatory", weight: 1, guidance: "Comparable completed projects and references, from facts only.", table: T.experience },
    { id: "local", heading: "Local content plan", need: "conditional", weight: 0.7, guidance: "Local staffing, suppliers and training against any local-content rules in the tender; from facts." },
    { id: "compliance", heading: "Regulatory and standards compliance", need: "mandatory", weight: 0.6, guidance: "Applicable permits, certifications and standards; held ones only from facts." },
    { id: "deliverables", heading: "Deliverables", need: "mandatory", from: "standard", weight: 0.7, guidance: "Specific outputs and acceptance criteria.", table: T.deliverables },
    { id: "assumptions", heading: "Assumptions and exclusions", need: "mandatory", weight: 0.5, guidance: "Technical boundaries and dependencies." },
    { id: "conclusion", heading: "Conclusion", need: "mandatory", weight: 0.4, guidance: "Summary of technical suitability and commitment. No prices." },
  ],
};

// ---------- PDQS/002: business plan ----------
export type PlanType = "lean" | "standard" | "bankable" | "investor";
export const planTypeFor = (audience: string, length: DocLength): PlanType =>
  audience === "lender" ? "bankable" : audience === "investor" ? "investor" : length === "brief" ? "lean" : "standard";

export function businessPlanStandard(type: PlanType): DocStandard {
  const money = type === "bankable" || type === "investor";
  return {
    code: "DEARK/PDQS/002",
    name: `${type[0].toUpperCase()}${type.slice(1)} business plan`,
    purpose: "Show the business is commercially viable, operationally achievable, financially sustainable and has a credible plan.",
    questions: ["How will the business make money?", "Why will customers choose it?", "Can it operate and grow?", "Is it financially sustainable?"],
    closing: ["risks", "conclusion"],
    sections: [
      { id: "summary", heading: "Executive summary", need: "mandatory", weight: 1.2, guidance: "Opportunity, solution, market, business model, financial highlights from FINANCIALS and the funding requirement." },
      { id: "overview", heading: "Business overview", need: "mandatory", weight: 0.8, guidance: "Structure, ownership, background and objectives, from facts." },
      { id: "vision", heading: "Vision, mission and values", need: "conditional", weight: 0.3, guidance: "Strategic direction, only if given in facts or brief." },
      { id: "problem", heading: "Problem and opportunity", need: "mandatory", weight: 0.8, guidance: "Customer problems and unmet needs." },
      { id: "offer", heading: "Products and services", need: "mandatory", weight: 0.9, guidance: "The offerings, from the price list and facts." },
      { id: "value", heading: "Value proposition", need: "mandatory", from: "standard", weight: 0.6, guidance: "Why customers will choose the business." },
      { id: "industry", heading: "Industry and market analysis", need: "mandatory", from: "standard", weight: 1.1, guidance: "Industry trends, market size, demand and segments. Sizes and growth only from RESEARCH (cited) or the brief; otherwise list them as gaps." },
      { id: "customers", heading: "Target customers", need: "mandatory", weight: 0.8, guidance: "Customer profiles and purchasing behaviour." },
      { id: "competition", heading: "Competitive analysis", need: "mandatory", from: "standard", weight: 0.9, guidance: "Competitors and differentiation; only competitors named in the brief or research.", table: T.competitors },
      { id: "swot", heading: "SWOT analysis", need: "mandatory", weight: 0.6, guidance: "Strengths, weaknesses, opportunities and threats.", table: T.swot },
      { id: "pestle", heading: "PESTLE analysis", need: "conditional", weight: 0.6, guidance: "Political, economic, social, technological, legal and environmental factors that matter for this business." },
      { id: "model", heading: "Business model and pricing", need: "mandatory", weight: 0.8, guidance: "Revenue streams, cost structure and pricing approach." },
      { id: "marketing", heading: "Sales and marketing strategy", need: "mandatory", from: "standard", weight: 0.8, guidance: "How customers are acquired, served and kept." },
      { id: "operations", heading: "Operations plan", need: "mandatory", weight: 0.9, guidance: "Facilities, processes, suppliers, technology and people." },
      { id: "management", heading: "Management and organisation", need: "mandatory", weight: 0.7, guidance: "Leadership, governance and staffing from facts." },
      { id: "regulatory", heading: "Regulatory requirements", need: "conditional", weight: 0.5, guidance: "Licences, permits and compliance obligations." },
      { id: "roadmap", heading: "Implementation roadmap", need: "mandatory", from: "standard", weight: 0.7, guidance: "Milestones and timing.", table: T.roadmap },
      { id: "financials", heading: "Financial projections", need: "mandatory", weight: 1.2, guidance: "Revenue, profit, cash flow and break-even quoted exactly from FINANCIALS. Never invent figures." },
      { id: "funding", heading: type === "bankable" ? "Loan request and use of funds" : "Funding requirement and use of funds", need: money ? "mandatory" : "conditional", weight: 0.8, guidance: "Amount, purpose and deployment from the brief or FINANCIALS.", table: T.funds },
      ...(type === "bankable" ? [{ id: "repayment", heading: "Debt service and collateral", need: "mandatory" as const, weight: 0.8, guidance: "Repayment capacity from FINANCIALS (loan payment, cash flow); collateral only if stated." }] : []),
      ...(type === "investor" ? [{ id: "returns", heading: "Investment returns and exit", need: "mandatory" as const, weight: 0.7, guidance: "Returns from FINANCIALS where available; exit options only if stated in the brief." }] : []),
      { id: "risks", heading: "Risk and sensitivity", need: "mandatory", weight: 0.8, guidance: "Main risks, mitigations, and what happens to the numbers if key assumptions change.", table: T.risks },
      { id: "conclusion", heading: "Conclusion and next steps", need: "mandatory", weight: 0.4, guidance: "Why the plan is viable and what is being asked for." },
    ],
  };
}

/** Choose the standard for a drafted document. */
// ---------- PDQS/003: company profile ----------
const PROFILE_T = {
  services: { id: "services_table", title: "Products and services", columns: ["Service / product", "What it includes", "Typical clients"], guidance: "One row per offering, from the price list and facts. No prices.", from: "brief" },
  management: { id: "management_team", title: "Management team", columns: ["Name", "Position", "Relevant experience"], guidance: "Only people named in the facts, each row citing its fact. If none, return no rows.", factsOnly: true, from: "standard" },
  assets: { id: "assets_register", title: "Assets and equipment", columns: ["Asset / equipment", "Quantity", "Capability", "Owned or leased"], guidance: "Only equipment stated in the facts, marked owned or leased exactly as the fact says.", factsOnly: true, from: "standard" },
  certifications: { id: "certifications", title: "Certifications, licences and permits", columns: ["Certification / licence", "Issued by", "Scope", "Valid until"], guidance: "Only certifications and licences stated in the facts; 'Not stated' where a detail is missing.", factsOnly: true, from: "brief" },
} satisfies Record<string, TableSpec>;

export const COMPANY_PROFILE_STANDARD: DocStandard = {
  code: "DEARK/PDQS/003",
  name: "Company profile",
  purpose: "Show any prospective customer or partner who the company is, what it does, what it can deliver and why it can be trusted — persuasive, but with no unsupported claim.",
  questions: ["Who are you?", "What do you do and for whom?", "What can you deliver?", "Why should we engage you?"],
  closing: ["contact"],
  sections: [
    { id: "intro", heading: "Corporate introduction", need: "mandatory", weight: 0.8, guidance: "Who the company is and what it does, in two short paragraphs, from the facts and BRIEF. Not addressed to any single client." },
    { id: "about", heading: "About us", need: "mandatory", weight: 1, guidance: "History, background and identity: founding year, growth and milestones only from facts." },
    { id: "corporate", heading: "Corporate information", need: "conditional", weight: 0.4, guidance: "Registration, headquarters and operating locations, only from facts and the company details." },
    { id: "vision", heading: "Vision, mission and values", need: "conditional", weight: 0.5, guidance: "Use the company's own vision, mission and values when the facts or BRIEF state them; otherwise one [needs info: vision, mission and values] tag. Never write generic slogans." },
    { id: "services", heading: "Products and services", need: "mandatory", weight: 1.4, guidance: "Each offering described concretely: what it includes and the problem it solves.", table: PROFILE_T.services },
    { id: "industries", heading: "Industries served", need: "mandatory", weight: 0.6, guidance: "Sectors and customer types the company serves, from facts and the price list." },
    { id: "capabilities", heading: "Technical capabilities", need: "mandatory", weight: 1.1, guidance: "Expertise, methods, technology and operational capacity. Describe approach and know-how freely; numbers and claims about the company only from facts." },
    { id: "advantages", heading: "Why choose us", need: "mandatory", weight: 0.8, guidance: "Reasons to engage the company, each one backed by a fact. No superlatives without evidence." },
    { id: "management", heading: "Management team", need: "conditional", weight: 0.6, guidance: "Leadership from facts.", table: PROFILE_T.management },
    { id: "organisation", heading: "Organisation", need: "conditional", from: "standard", weight: 0.4, guidance: "How the company is organised: departments and functions, from facts." },
    { id: "assets", heading: "Assets and equipment", need: "conditional", weight: 0.6, guidance: "Owned, leased or available resources, accurately identified.", table: PROFILE_T.assets },
    { id: "experience", heading: "Project experience", need: "mandatory", weight: 1.2, guidance: "Completed and ongoing projects from facts only.", table: T.experience },
    { id: "clients", heading: "Clients and partners", need: "conditional", weight: 0.5, guidance: "Only clients and partners named in the facts." },
    { id: "quality", heading: "Quality, HSE and compliance", need: "mandatory", from: "standard", weight: 0.9, guidance: "Quality policy, health, safety and environment commitments and the licences held; held certifications only from facts.", table: PROFILE_T.certifications },
    { id: "coverage", heading: "Where we work", need: "conditional", weight: 0.4, guidance: "Countries, regions and operating locations from facts." },
    { id: "esg", heading: "Sustainability and community", need: "conditional", from: "detailed", weight: 0.4, guidance: "Commitments and initiatives from facts only." },
    { id: "contact", heading: "Contact us", need: "mandatory", weight: 0.2, guidance: "One sentence inviting the reader to get in touch, using the address, phone, email and website in the company details exactly. No gaps for details that are present." },
  ],
};

// ---------- PDQS/005: commercial proposal ----------
const COMMERCIAL_T = {
  payments: { id: "payment_schedule", title: "Payment milestone schedule", columns: ["Milestone", "Share of contract value", "Amount", "Trigger"], guidance: "Milestones and shares only from PRICES terms, the BRIEF or the client request; amounts computed only if a share and the total in PRICES are both given, otherwise 'To be agreed'.", from: "brief" },
  register: { id: "assumptions_register", title: "Assumptions and exclusions register", columns: ["Item", "Assumption or exclusion", "Commercial effect"], guidance: "What the price assumes and what it excludes, from the BRIEF, client request and terms.", from: "brief" },
  deviations: { id: "deviations_register", title: "Commercial deviations register", columns: ["Client requirement", "Our position", "Reason"], guidance: "Only where the client request asks for something the offer does not meet. If none, return no rows.", from: "standard" },
  compliance: { id: "commercial_compliance", title: "Commercial compliance matrix", columns: ["Commercial requirement", "Complies", "Reference"], guidance: "Commercial conditions in the client request (payment, validity, currency, delivery, warranty, security) and whether the offer meets each.", from: "standard" },
} satisfies Record<string, TableSpec>;

export const COMMERCIAL_PROPOSAL_STANDARD: DocStandard = {
  code: "DEARK/PDQS/005",
  name: "Commercial proposal",
  purpose: "Set out the complete commercial offer: what is supplied, how it is priced, the total value, payment and delivery, and the conditions — so commercial evaluators can approve it.",
  questions: ["What exactly is offered?", "How is it priced and what does it cost?", "On what terms?", "What is excluded and what are the risks?"],
  closing: ["value", "acceptance"],
  sections: [
    { id: "summary", heading: "Executive summary", need: "mandatory", weight: 0.9, guidance: "The commercial offer in brief: what is supplied, the total value quoted exactly from PRICES, the main terms." },
    { id: "requirements", heading: "Understanding of your requirements", need: "mandatory", weight: 0.9, guidance: "The client's commercial needs and constraints in their own terms from the client request." },
    { id: "scope", heading: "Scope of supply and services", need: "mandatory", weight: 1, guidance: "Goods, services and responsibilities included, matching the price schedule lines.", table: T.scope },
    { id: "solution", heading: "Commercial solution", need: "conditional", weight: 0.7, guidance: "How the transaction or service delivery is structured." },
    { id: "pricing_basis", heading: "Basis of pricing", need: "mandatory", weight: 0.8, guidance: "How the prices are built (unit rates, lump sums, what each line covers) and the assumptions behind them. Refer to the price schedule that follows the document text; never restate line prices from memory." },
    { id: "commercial_summary", heading: "Commercial summary", need: "mandatory", weight: 0.5, guidance: "Total contract value, discount and tax quoted exactly from PRICES, and the currency." },
    { id: "payment", heading: "Payment terms", need: "mandatory", weight: 0.7, guidance: "Deposits, milestones and credit periods from the terms in PRICES, the BRIEF or client request; otherwise [needs info: payment terms].", table: COMMERCIAL_T.payments },
    { id: "delivery", heading: "Delivery schedule and terms", need: "mandatory", weight: 0.7, guidance: "Delivery or completion commitments and the Incoterm and named place from PRICES; otherwise [needs info: delivery terms]." },
    { id: "taxes", heading: "Taxes and duties", need: "mandatory", from: "standard", weight: 0.4, guidance: "Which taxes are included (the sales tax in PRICES) and who pays any duties." },
    { id: "currency", heading: "Currency and exchange rate", need: "conditional", weight: 0.3, guidance: "Currency of the offer from PRICES and any exchange-rate basis stated." },
    { id: "validity", heading: "Price validity", need: "mandatory", weight: 0.3, guidance: "Validity from PRICES (valid until date) or terms; otherwise [needs info: validity period]." },
    { id: "adjustment", heading: "Price adjustment", need: "conditional", from: "standard", weight: 0.3, guidance: "Inflation, FX or commodity adjustment only if the BRIEF or terms provide for it." },
    { id: "warranty", heading: "Warranty and guarantees", need: "mandatory", from: "standard", weight: 0.4, guidance: "Warranty from PRICES; otherwise [needs info: warranty]." },
    { id: "security", heading: "Performance security", need: "conditional", weight: 0.3, guidance: "Bonds, guarantees or insurance only where the client request requires them." },
    { id: "compliance", heading: "Commercial compliance", need: "conditional", from: "standard", weight: 0.6, guidance: "How the offer meets the client's commercial conditions.", table: COMMERCIAL_T.compliance },
    { id: "assumptions", heading: "Commercial assumptions and exclusions", need: "mandatory", weight: 0.7, guidance: "The basis of the offer and what is not included.", table: COMMERCIAL_T.register },
    { id: "deviations", heading: "Commercial deviations", need: "conditional", from: "standard", weight: 0.4, guidance: "Exceptions to the client's requirements.", table: COMMERCIAL_T.deviations },
    { id: "risk", heading: "Risk allocation", need: "conditional", from: "standard", weight: 0.5, guidance: "Who carries which commercial risk (price, FX, delay, site conditions)." },
    { id: "value", heading: "Value to you", need: "mandatory", weight: 0.6, guidance: "Financial and operational benefits to the client, without invented figures." },
    { id: "acceptance", heading: "Acceptance and authorisation", need: "mandatory", weight: 0.3, guidance: "How to accept: sign below or accept online via the link it was sent with; what happens next. No gaps for contact details or acceptance." },
  ],
};

export function standardFor(kind: string, brief: Record<string, unknown>, length: DocLength): DocStandard | null {
  if (kind === "proposal") return PROPOSAL_STANDARD;
  if (kind === "company_profile") return COMPANY_PROFILE_STANDARD;
  if (kind === "commercial_proposal") return COMMERCIAL_PROPOSAL_STANDARD;
  if (kind === "tender") return TENDER_TECH_STANDARD;
  if (kind === "business_plan") return businessPlanStandard(planTypeFor(String(brief.audience ?? ""), length));
  return null;
}

/** Sections that must appear for this length. */
export const requiredSections = (std: DocStandard, length: DocLength) =>
  std.sections.filter((s) => s.need === "mandatory" && atLeast(length, s.from));

/** The table a section must contain at this length, if any. */
export const requiredTable = (std: DocStandard | null, sectionId: string, length: DocLength) => {
  const t = std?.sections.find((s) => s.id === sectionId)?.table;
  return t && atLeast(length, t.from) ? t : undefined;
};

// ---------- PDQS/004: quotation (checked, not drafted) ----------
export const QUOTE_STANDARD = { code: "DEARK/PDQS/004", name: "Quotation" } as const;
