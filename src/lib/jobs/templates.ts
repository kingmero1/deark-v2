/** Fixed section plans per document type. The model fills them; it does not invent the structure. */
export type SectionPlan = { id: string; heading: string; guidance: string };

export const PROPOSAL_SECTIONS: SectionPlan[] = [
  { id: "summary", heading: "Executive summary", guidance: "One short paragraph: the client's problem, what we propose, the main outcome." },
  { id: "need", heading: "Understanding of your need", guidance: "Restate the client's situation and requirements from the brief." },
  { id: "solution", heading: "Proposed solution", guidance: "What we will deliver, using the selected services from the price list." },
  { id: "scope", heading: "Scope and deliverables", guidance: "A list of deliverables; what is included and excluded only if stated in the brief." },
  { id: "timeline", heading: "Timeline", guidance: "Phases and durations ONLY if given in the brief; otherwise a gap." },
  { id: "why", heading: "Why us", guidance: "Relevant past projects, clients and certifications from the facts. No generic claims." },
  { id: "pricing", heading: "Pricing and terms", guidance: "Refer to the attached quotation for figures; payment terms from facts." },
  { id: "next", heading: "Next steps", guidance: "How the client accepts and what happens next." },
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
