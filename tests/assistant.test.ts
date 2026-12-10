import { describe, expect, it } from "vitest";
import { actionFor, guessIntent } from "../src/lib/assistant";

const ctx = { company: "Orubo Energy Services", offerings: "pipeline inspection and marine diesel supply" };

describe("assistant routing", () => {
  it.each([
    ["Find new customers for my business", "find_customers"],
    ["Prepare a business proposal", "proposal"],
    ["Update our company profile for vendor registration", "company_profile"],
    ["Prepare a commercial proposal for the Shell RFQ", "commercial_proposal"],
    ["Analyse this tender", "tender"],
    ["Develop a five-year financial model", "projection"],
    ["Follow up on my outstanding quotations", "follow_up"],
    ["Research the market for my new product", "research_market"],
    ["Develop a strategy to double my revenue", "strategy"],
  ])("guesses %s", (text, intent) => {
    expect(guessIntent(text).intent).toBe(intent);
  });

  it("opens a prefilled brief for documents, with the matched client", () => {
    const a = actionFor({ intent: "proposal", title: "Diesel supply", need: "12 months to 2 platforms", reply: "", steps: [] }, { ...ctx, clientId: "c1" });
    expect(a.type).toBe("link");
    if (a.type === "link") expect(a.href).toBe("/documents/new?kind=proposal&title=Diesel+supply&need=12+months+to+2+platforms&client=c1");
  });

  it("turns 'find customers' into cited buyer research based on what the company sells", () => {
    const a = actionFor({ intent: "find_customers", region: "Rivers State", reply: "", steps: [] }, ctx);
    expect(a.type).toBe("research");
    if (a.type === "research") {
      expect(a.research.kind).toBe("market");
      expect(a.research.subject).toContain("pipeline inspection");
      expect(a.research.focus).toContain("most likely to buy");
      expect(a.research.region).toBe("Rivers State");
    }
  });

  it("asks for more when unclear", () => {
    expect(actionFor(guessIntent("hmm"), ctx).type).toBe("none");
  });
});
