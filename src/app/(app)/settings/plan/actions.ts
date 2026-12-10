"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/workspace";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cancelPlan, resumePlan, startCheckout, updateCardLink } from "@/lib/billing";
import { PAID_PLANS, PaystackError, paystackEnabled, type Interval, type PaidPlan } from "@/lib/billing/paystack";

async function ownerContext() {
  const ctx = await requireWorkspace();
  if (ctx.role !== "owner") throw new Error("Only the workspace owner can change the plan.");
  return ctx;
}

const appUrl = async () => process.env.APP_URL || `https://${process.env.APP_HOST || "app.deark.ai"}`;

export async function checkout(form: FormData) {
  const { ws, user } = await ownerContext();
  const plan = String(form.get("plan")) as PaidPlan;
  const interval: Interval = form.get("interval") === "annually" ? "annually" : "monthly";
  if (!PAID_PLANS.includes(plan)) throw new Error("Unknown plan");
  if (!paystackEnabled()) redirect("/settings/plan?error=unavailable");
  let url: string;
  try {
    url = await startCheckout(supabaseAdmin(), { ws, email: user.email!, userId: user.id, plan, interval, appUrl: await appUrl() });
  } catch (e) {
    console.error("[checkout]", e);
    // Show Paystack's own reason (e.g. "Currency not supported by merchant") so it can be fixed in Paystack.
    const reason = e instanceof PaystackError ? e.message.slice(0, 200) : "";
    redirect(`/settings/plan?error=${e instanceof PaystackError ? "paystack" : "unknown"}${reason ? `&reason=${encodeURIComponent(reason)}` : ""}`);
  }
  redirect(url);
}

export async function cancel() {
  const { ws } = await ownerContext();
  try { await cancelPlan(supabaseAdmin(), ws.id); } catch (e) { console.error("[cancel]", e); redirect("/settings/plan?error=cancel"); }
  revalidatePath("/settings/plan");
  redirect("/settings/plan?done=cancelled");
}

export async function resume() {
  const { ws } = await ownerContext();
  try { await resumePlan(supabaseAdmin(), ws.id); } catch (e) { console.error("[resume]", e); redirect("/settings/plan?error=resume"); }
  revalidatePath("/settings/plan");
  redirect("/settings/plan?done=resumed");
}

export async function changeCard() {
  const { ws } = await ownerContext();
  let link: string | null = null;
  try { link = await updateCardLink(supabaseAdmin(), ws.id); } catch (e) { console.error("[card]", e); }
  redirect(link ?? "/settings/plan?error=card");
}
