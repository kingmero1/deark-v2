/**
 * The home-screen assistant: turns a request in plain words into one of DEARK's workflows,
 * with a short plan the user confirms before anything runs.
 */
export const INTENTS = [
  "proposal", "quote", "invoice", "tender", "projection", "business_plan", "pitch_deck", "company_profile", "commercial_proposal",
  "research_client", "research_market", "research_competitor", "research_opportunity", "research_question",
  "find_customers", "follow_up", "strategy", "unclear",
] as const;
export type Intent = (typeof INTENTS)[number];

export type Understood = {
  intent: Intent;
  title?: string; need?: string; subject?: string; region?: string; focus?: string; clientName?: string;
  reply: string; steps: string[];
};

export type PlanAction =
  | { type: "link"; href: string; label: string }
  | { type: "research"; label: string; research: { kind: string; subject: string; region?: string; focus?: string; clientId?: string } }
  | { type: "none" };

const DOC_KINDS = new Set(["proposal", "quote", "invoice", "tender", "projection", "business_plan", "pitch_deck", "company_profile", "commercial_proposal"]);
const RESEARCH: Record<string, string> = {
  research_client: "client", research_market: "market", research_competitor: "competitor",
  research_opportunity: "opportunity", research_question: "custom", find_customers: "market", strategy: "custom",
};

/** Turn what was understood into the single action the Start button performs. */
export function actionFor(u: Understood, ctx: { clientId?: string; company: string; offerings: string }): PlanAction {
  if (DOC_KINDS.has(u.intent)) {
    const q = new URLSearchParams({ kind: u.intent });
    if (u.title) q.set("title", u.title.slice(0, 120));
    if (u.need) q.set("need", u.need.slice(0, 1500));
    if (ctx.clientId) q.set("client", ctx.clientId);
    const label = u.intent === "tender" ? "Set up the tender" : "Open the brief";
    return { type: "link", href: `/documents/new?${q}`, label };
  }
  if (u.intent === "follow_up") return { type: "link", href: "/documents?view=follow-up", label: "See what needs a follow-up" };
  if (u.intent in RESEARCH) {
    let subject = u.subject || u.title || "";
    let focus = u.focus;
    if (u.intent === "find_customers") {
      subject = subject || `Buyers of ${ctx.offerings || "our services"}`;
      focus = [focus, "Name the organisations most likely to buy, why now, and how each one buys (portals, vendor registration, decision-making roles)"].filter(Boolean).join(". ");
    }
    if (u.intent === "strategy") {
      subject = subject || `How ${ctx.company} can grow revenue`;
      focus = [focus, "Give a practical strategy with options, evidence from the market, and first steps"].filter(Boolean).join(". ");
    }
    if (!subject) return { type: "none" };
    return { type: "research", label: "Start research · 3 credits", research: { kind: RESEARCH[u.intent], subject: subject.slice(0, 300), region: u.region, focus: focus?.slice(0, 600), clientId: ctx.clientId } };
  }
  return { type: "none" };
}

/** Works without the AI: a keyword guess, used if the model is unavailable. */
export function guessIntent(text: string): Understood {
  const t = text.toLowerCase();
  const pick = (intent: Intent, reply: string, steps: string[]): Understood => ({ intent, reply, steps, need: text, subject: text });
  if (/follow[\s-]?up|chase|outstanding|awaiting|unpaid|overdue/.test(t)) return pick("follow_up", "I'll show you the quotes and invoices waiting on a reply.", ["List quotes and invoices awaiting a response", "Open each one to send a reminder"]);
  if (/tender|bid|itt|rfp|rfq/.test(t) && /analy|review|check|read/.test(t)) return pick("tender", "I'll set up the tender so I can read it and build the compliance matrix.", ["Create the tender", "Upload the tender documents", "Extract every requirement and flag gaps"]);
  if (/find (new )?(customers|clients|buyers)|prospect|leads?/.test(t)) return pick("find_customers", "I'll research who is most likely to buy from you and how they buy.", ["Search for likely buyers", "Check how each one buys", "Write a cited brief"]);
  if (/financial (model|projection)|cash ?flow|forecast|p&l/.test(t)) return pick("projection", "I'll open a financial projection for you to fill in.", ["Open a projection", "Enter your assumptions", "Get P&L, cash flow and break-even"]);
  if (/business plan/.test(t)) return pick("business_plan", "I'll start a business plan.", ["Open the brief", "Draft the plan from your facts"]);
  if (/company profile|capability statement|corporate profile|our profile/.test(t)) return pick("company_profile", "I'll start your company profile.", ["Open the brief", "Draft it from your confirmed facts"]);
  if (/commercial (proposal|offer|bid)/.test(t)) return pick("commercial_proposal", "I'll start a commercial proposal.", ["Open the brief", "Price it from your quote or price list", "Draft the commercial terms"]);
  if (/pitch|deck/.test(t)) return pick("pitch_deck", "I'll start a pitch deck.", ["Open the brief", "Draft the slides from your facts"]);
  if (/invoice/.test(t)) return pick("invoice", "I'll open a new invoice.", ["Pick the client and items", "Send it"]);
  if (/quot/.test(t)) return pick("quote", "I'll open a new quotation.", ["Pick the client and items", "Send it"]);
  if (/proposal/.test(t)) return pick("proposal", "I'll start a proposal.", ["Open the brief", "Draft it from your facts"]);
  if (/strategy|double|grow (my )?revenue/.test(t)) return pick("strategy", "I'll research a growth strategy for your business, with sources.", ["Research your market", "Write a cited strategy brief"]);
  if (/market|competitor|research/.test(t)) return pick(/competitor/.test(t) ? "research_competitor" : "research_market", "I'll research that on the web and write a brief with sources.", ["Search the web", "Write a cited brief"]);
  return { intent: "unclear", reply: "Tell me a little more: what should the result be — a document, research, or a follow-up?", steps: [] };
}
