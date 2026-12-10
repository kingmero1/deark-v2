import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { planFromName, planName, priceCents, validSignature, PAID_PLANS } from "../src/lib/billing/paystack";
import { inNoCardTrial } from "../src/lib/billing";
import { planById } from "../src/lib/plans";

describe("billing helpers", () => {
  it("prices plans in cents, yearly = 10 months", () => {
    expect(PAID_PLANS).toEqual(["plus", "pro", "enterprise"]);
    expect(priceCents("enterprise", "monthly")).toBe(9900);
    expect(priceCents("enterprise", "annually")).toBe(99000);
    expect(priceCents("plus", "annually")).toBe(19000);
  });

  it("names Paystack plans so they can be read back", () => {
    for (const p of PAID_PLANS) for (const i of ["monthly", "annually"] as const) expect(planFromName(planName(p, i))).toEqual({ plan: p, interval: i });
    expect(planFromName("Something else")).toBeNull();
    expect(planFromName("DEARK AI Free · monthly")).toBeNull();
  });

  it("checks webhook signatures", () => {
    const body = '{"event":"charge.success"}';
    const sig = createHmac("sha512", "sk_test_x").update(body).digest("hex");
    expect(validSignature(body, sig, "sk_test_x")).toBe(true);
    expect(validSignature(body + " ", sig, "sk_test_x")).toBe(false);
    expect(validSignature(body, null, "sk_test_x")).toBe(false);
    expect(validSignature(body, sig, "")).toBe(false);
  });

  it("knows when a workspace is in its no-card trial", () => {
    const soon = new Date(Date.now() + 86_400_000).toISOString();
    const ws = { id: "w", plan: "enterprise", plan_source: "trial", trial_ends_at: soon, monthly_ai_credits: 25 };
    expect(inNoCardTrial(ws, null)).toBe(true);
    expect(inNoCardTrial(ws, { status: "trialing" } as never)).toBe(false);
    expect(inNoCardTrial({ ...ws, plan_source: "paid" }, null)).toBe(false);
    expect(inNoCardTrial({ ...ws, trial_ends_at: new Date(Date.now() - 1000).toISOString() }, null)).toBe(false);
  });

  it("reads the old Business plan id as Enterprise", () => {
    expect(planById("business").id).toBe("enterprise");
    expect(planById("enterprise").monthly).toBe(99);
  });
});

describe("charging in naira while USD isn't enabled", () => {
  it("converts USD prices at the set rate and back", async () => {
    process.env.PAYSTACK_CURRENCY = "NGN"; process.env.PAYSTACK_USD_RATE = "1550"; process.env.PAYSTACK_SECRET_KEY = "sk_test_x";
    const ps = await import("../src/lib/billing/paystack");
    expect(ps.chargeAmount(4900)).toBe(7_595_000);          // $49 → ₦75,950 in kobo
    expect(ps.toUsdCents(7_595_000, "NGN")).toBe(4900);
    expect(ps.chargeLabel(4900)).toMatch(/75,950/);
    expect(ps.paystackEnabled()).toBe(true);
    process.env.PAYSTACK_USD_RATE = "";
    expect(ps.paystackEnabled()).toBe(false);                // no rate → payments stay off
    process.env.PAYSTACK_CURRENCY = "USD";
    expect(ps.chargeAmount(4900)).toBe(4900);
    expect(ps.chargeLabel(4900)).toBeNull();
    delete process.env.PAYSTACK_CURRENCY; delete process.env.PAYSTACK_USD_RATE; delete process.env.PAYSTACK_SECRET_KEY;
  });
});
