/**
 * Section plans per document type. Proposals and tenders get an outline planned for the job
 * (see planOutline), using these as a library; plans and decks keep the structure lenders and investors expect.
 */
export type SectionPlan = { id: string; heading: string; guidance: string; words?: number };

export type DocLength = "brief" | "standard" | "detailed";
export const LENGTHS: Record<DocLength, { label: string; pages: string; words: number; sections: [number, number]; credits: number }> = {
  brief: { label: "Brief", pages: "1–2 pages", words: 700, sections: [4, 6], credits: 1 },
  standard: { label: "Standard", pages: "3–5 pages", words: 1800, sections: [6, 9], credits: 1 },
  detailed: { label: "Detailed", pages: "6–10 pages", words: 4000, sections: [9, 13], credits: 2 },
};
export const lengthOf = (v: unknown): DocLength => (v === "brief" || v === "detailed" ? v : "standard");

/** Extra sections the outline planner may use for proposals, besides PROPOSAL_SECTIONS. */
export const PROPOSAL_LIBRARY: SectionPlan[] = [
  { id: "approach", heading: "Our approach", guidance: "How we will run the work end to end: stages, sequencing, interfaces with the client, and how each stage reduces their risk." },
  { id: "methodology", heading: "Methodology", guidance: "Step-by-step method for the core work, with the standards and checks applied at each step." },
  { id: "logistics", heading: "Logistics and resources", guidance: "People, equipment, vessels, vehicles, storage, suppliers and how they are mobilised." },
  { id: "team", heading: "Project team", guidance: "Roles and responsibilities; named people and experience only from facts." },
  { id: "quality", heading: "Quality assurance", guidance: "How quality is planned, checked and recorded; certifications only from facts." },
  { id: "hse", heading: "Health, safety and environment", guidance: "How the work is kept safe and environmentally sound; statistics only from facts." },
  { id: "risks", heading: "Risks and how we manage them", guidance: "The main risks for this specific job and the control for each, as a short list." },
  { id: "communication", heading: "Reporting and communication", guidance: "Points of contact, reporting rhythm, meetings and escalation." },
  { id: "assumptions", heading: "Assumptions and exclusions", guidance: "What the proposal assumes and what is not included; only what is stated or clearly implied by the brief." },
  { id: "value", heading: "Value to you", guidance: "The outcomes and benefits for this client, tied to their stated needs." },
];

export const PROPOSAL_SECTIONS: SectionPlan[] = [
  { id: "summary", heading: "Executive summary", guidance: "One short paragraph: the client's problem, what we propose, the main outcome." },
  { id: "need", heading: "Understanding of your need", guidance: "Show you understand the client's situation: their operations, constraints and what success looks like for them. Add detail beyond the summary; do not repeat it." },
  { id: "solution", heading: "Proposed solution", guidance: "What we will deliver, using the selected services from the price list." },
  { id: "scope", heading: "Scope and deliverables", guidance: "Bullets of concrete deliverables. Add exclusions only if stated. No introduction sentence that repeats the heading." },
  { id: "timeline", heading: "Timeline", guidance: "Phases and durations ONLY if given. If none are given, write one sentence saying the schedule will be confirmed with the client on acceptance, and list the missing schedule in gaps (no [needs info] tag in the text)." },
  { id: "why", heading: "Why us", guidance: "Relevant past projects, clients and certifications from the facts. No generic claims." },
  { id: "pricing", heading: "Pricing and terms", guidance: "Say pricing is set out in the accompanying quotation (do not add a gap for the quotation itself). State payment terms only if they are in the facts; otherwise one [needs info: payment terms] tag." },
  { id: "next", heading: "Next steps", guidance: "How to accept: reply to this proposal or accept online using the link it was sent with; use the company's contact details if provided. Then what happens after acceptance. No gaps for contact details or acceptance." },
];

export const PLAN_SECTIONS = (audience: string): SectionPlan[] => [
  { id: "summary", heading: "Executive summary", guidance: "The business, the opportunity, the funding asked for and what it achieves." },
  { id: "company", heading: "Company overview", guidance: "Registration, location, history, legal form — from facts only." },
  { id: "offer", heading: "Products and services", guidance: "From the price list and offering facts." },
  { id: "market", heading: "Market and customers", guidance: "Customer segments and demand drivers from the brief and facts. No invented market sizes." },
  { id: "competition", heading: "Competition", guidance: "Only competitors named in the brief; otherwise a gap." },
  { id: "operations", heading: "Operations", guidance: "How work is delivered: people, equipment, suppliers, locations." },
  { id: "team", heading: "Management team", guidance: "People and experience from team facts." },
  { id: "financials", heading: "Financial summary", guidance: "Describe the projection figures provided in FINANCIALS. Quote them exactly." },
  { id: "funding", heading: audience === "lender" ? "Loan request and use of funds" : "Funding request and use of funds", guidance: "Amount and use of funds from the brief." },
  ...(audience === "lender"
    ? [{ id: "repayment", heading: "Repayment plan and collateral", guidance: "Use the loan payment from FINANCIALS; collateral only if stated." }]
    : []),
  { id: "risks", heading: "Risks and mitigation", guidance: "Realistic operating risks for this business and how they are managed." },
];

export const DECK_SLIDES: SectionPlan[] = [
  { id: "title", heading: "Title", guidance: "Company name and a one-line description." },
  { id: "problem", heading: "Problem", guidance: "The customer problem, from the brief." },
  { id: "solution", heading: "Solution", guidance: "What the company does about it." },
  { id: "market", heading: "Market", guidance: "Who buys and why; no invented market sizes." },
  { id: "traction", heading: "Traction", guidance: "Past projects and clients from facts." },
  { id: "model", heading: "Business model", guidance: "How the company earns money, from price list." },
  { id: "team", heading: "Team", guidance: "Key people from facts." },
  { id: "financials", heading: "Financials", guidance: "Headline figures from FINANCIALS, quoted exactly." },
  { id: "ask", heading: "The ask", guidance: "Amount and use of funds from the brief." },
];

export const TENDER_TECH_SECTIONS: SectionPlan[] = [
  { id: "profile", heading: "Company profile and registration", guidance: "Company facts and registrations." },
  { id: "understanding", heading: "Understanding of the scope", guidance: "Restate the scope from the tender requirements." },
  { id: "methodology", heading: "Methodology and execution plan", guidance: "How each scope item will be executed, step by step." },
  { id: "hse", heading: "HSE plan", guidance: "Health, safety and environment approach; statistics only from facts." },
  { id: "organisation", heading: "Organisation and key personnel", guidance: "Team facts mapped to required roles." },
  { id: "equipment", heading: "Equipment and facilities", guidance: "Only equipment listed in facts." },
  { id: "experience", heading: "Similar experience", guidance: "Matching past projects from facts." },
  { id: "local", heading: "Local content plan", guidance: "Local staffing, suppliers and training from facts, against any local-content rules in the tender; gaps otherwise." },
  { id: "quality", heading: "Quality plan", guidance: "Quality certifications and procedures from facts." },
];
