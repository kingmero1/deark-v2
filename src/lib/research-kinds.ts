export type ResearchKind = "client" | "market" | "competitor" | "opportunity" | "custom";

export const RESEARCH_KINDS: Record<ResearchKind, { label: string; placeholder: string; help: string }> = {
  client: { label: "Client or prospect", placeholder: "e.g. Seplat Energy", help: "Who they are, size, recent news, projects, how they buy." },
  market: { label: "Market", placeholder: "e.g. Marine diesel supply, Niger Delta", help: "Size, growth, buyers, regulation, prices, risks." },
  competitor: { label: "Competitors", placeholder: "e.g. Pipeline inspection services in Nigeria", help: "Who else competes, their contracts, strengths and weaknesses." },
  opportunity: { label: "Tender or project", placeholder: "e.g. NNPC Trans-Niger Pipeline repair tender 2027", help: "Scope, client, budget, timeline, history, likely bidders." },
  custom: { label: "Ask a question", placeholder: "e.g. What local content rules apply to offshore fuel supply?", help: "Any business development question, answered with sources." },
};
