/**
 * DEARK AI plans: one source of truth for prices, credit allowances, seats and features.
 * Prices are USD. Annual = 10 × monthly (2 months free), paid upfront.
 * Keep `credits` and `seats` in sync with private.plan_seats / private.plan_credits in the database.
 */
export type PlanId = "free" | "plus" | "pro" | "business";
export type DocKind = "proposal" | "quote" | "invoice" | "projection" | "business_plan" | "pitch_deck" | "tender";

export type Plan = {
  id: PlanId;
  name: string;
  monthly: number;
  annual: number;
  credits: number;
  /** "once" = a one-time allowance (Free); "month" = resets on the 1st of each month. */
  creditsPeriod: "once" | "month";
  seats: number;
  forWho: string;
  kinds: DocKind[];
  watermark: boolean;
  features: string[];
  highlight?: boolean;
};

const BASIC: DocKind[] = ["proposal", "quote", "invoice"];
const ALL: DocKind[] = ["proposal", "quote", "invoice", "projection", "business_plan", "pitch_deck", "tender"];

export const PLANS: Plan[] = [
  {
    id: "free", name: "Free", monthly: 0, annual: 0, credits: 5, creditsPeriod: "once", seats: 1, kinds: BASIC, watermark: true,
    forWho: "Try it on a real job",
    features: ["5 AI credits to start", "Proposals, quotes and invoices", "Clients and pipeline", "PDF export with DEARK AI mark"],
  },
  {
    id: "plus", name: "Plus", monthly: 19, annual: 190, credits: 25, creditsPeriod: "month", seats: 1, kinds: BASIC, watermark: false,
    forWho: "Solo business owners",
    features: ["25 AI credits a month", "Proposals, quotes and invoices", "Client view links with accept", "PDF and Word export, no watermark", "Clients and pipeline"],
  },
  {
    id: "pro", name: "Pro", monthly: 49, annual: 490, credits: 75, creditsPeriod: "month", seats: 3, kinds: ALL, watermark: false, highlight: true,
    forWho: "Small teams and contractors",
    features: ["75 AI credits a month", "Everything in Plus", "Bids and tenders (technical and commercial)", "Financial projections", "Business plans and pitch decks", "3 users"],
  },
  {
    id: "business", name: "Business", monthly: 99, annual: 990, credits: 150, creditsPeriod: "month", seats: 10, kinds: ALL, watermark: false,
    forWho: "Larger teams in oil & gas, construction and projects",
    features: ["150 AI credits a month", "Everything in Pro", "10 users", "Branded templates", "Priority support"],
  },
];

export const KIND_LABEL: Record<DocKind, string> = {
  proposal: "Proposal", quote: "Quotation", invoice: "Invoice", projection: "Financial projection",
  business_plan: "Business plan", pitch_deck: "Pitch deck", tender: "Bid / tender",
};

export function planById(id: string | null | undefined): Plan {
  return PLANS.find((p) => p.id === id) ?? PLANS[0];
}

/** The cheapest plan that includes a document type. */
export function planFor(kind: DocKind): Plan {
  return PLANS.find((p) => p.kinds.includes(kind)) ?? PLANS[PLANS.length - 1];
}

/**
 * What a workspace can actually do. During the beta, BETA_ALL_ACCESS=true opens every feature
 * and gives at least the Business allowance, so testers aren't blocked before payments exist.
 */
export function effectivePlan(plan: string, monthlyCredits: number, betaAllAccess = process.env.BETA_ALL_ACCESS === "true") {
  const p = planById(plan);
  if (betaAllAccess) {
    const top = PLANS[PLANS.length - 1];
    return { ...top, id: p.id, name: p.name, credits: Math.max(monthlyCredits, top.credits), creditsPeriod: "month" as const, beta: true };
  }
  return { ...p, credits: monthlyCredits, beta: false };
}

/** A credit is roughly one AI task: drafting a document or reading an uploaded file (reading a tender costs 2). */
export const CREDIT_NOTE = "One credit drafts one document or reads one uploaded file. Reading a tender pack uses 2. Rewrites and calculations are free.";
