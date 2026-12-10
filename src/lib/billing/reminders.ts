import "server-only";
import { Resend } from "resend";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PLANS } from "@/lib/plans";
import { chargeLabel, priceCents } from "./paystack";
import type { Sub } from "./index";

const DAY = 86_400_000;
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);

/** The reminder sent 3 days before a card trial turns into a paid plan. */
export function reminderEmail(a: { name: string; workspace: string; plan: string; interval: string; amount: number; date: string; appUrl: string; charged?: string | null }) {
  const price = `$${(a.amount / 100).toFixed(2)}${a.charged ? ` (${a.charged})` : ""}${a.interval === "annually" ? " a year" : " a month"}`;
  const link = `${a.appUrl}/settings/plan`;
  const subject = `Your DEARK AI trial ends on ${a.date}`;
  const text = `Hi ${a.name},

Your free trial for ${a.workspace} ends on ${a.date}. On that day your ${a.plan} plan starts and we'll charge ${price} to the card you added.

Nothing to do if you want to continue. To stop it, cancel in one click before ${a.date}: ${link}

Your documents stay either way.

— DEARK AI`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#12131A;max-width:520px">
<p>Hi ${esc(a.name)},</p>
<p>Your free trial for <strong>${esc(a.workspace)}</strong> ends on <strong>${esc(a.date)}</strong>. On that day your <strong>${esc(a.plan)}</strong> plan starts and we'll charge <strong>${esc(price)}</strong> to the card you added.</p>
<p>Nothing to do if you want to continue. To stop it, cancel in one click before ${esc(a.date)}.</p>
<p><a href="${link}" style="display:inline-block;background:#0066E6;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Manage my plan</a></p>
<p style="color:#5B6070">Your documents stay either way.<br>— DEARK AI</p></div>`;
  return { subject, text, html };
}

/** Send reminders for card trials whose first charge is 3 days (or less) away. Safe to run often. */
export async function sendTrialReminders(now = Date.now()) {
  if (!process.env.RESEND_API_KEY) return 0;
  const db = supabaseAdmin();
  const { data } = await db.from("subscriptions").select("*")
    .eq("status", "trialing").eq("cancel_at_period_end", false).is("reminder_sent_at", null)
    .gt("current_period_end", new Date(now).toISOString()).lte("current_period_end", new Date(now + 3 * DAY + 3_600_000).toISOString());
  const resend = new Resend(process.env.RESEND_API_KEY);
  const appUrl = process.env.APP_URL || "https://app.deark.ai";
  let sent = 0;
  for (const sub of (data ?? []) as Sub[]) {
    // Claim it first so two servers never send twice.
    const { data: claimed } = await db.from("subscriptions").update({ reminder_sent_at: new Date().toISOString() })
      .eq("workspace_id", sub.workspace_id).is("reminder_sent_at", null).select("workspace_id").maybeSingle();
    if (!claimed) continue;
    const { data: ws } = await db.from("workspaces").select("name, created_by").eq("id", sub.workspace_id).maybeSingle();
    if (!ws) continue;
    const { data: owner } = await db.auth.admin.getUserById(ws.created_by);
    const to = owner.user?.email;
    if (!to) continue;
    const mail = reminderEmail({
      name: (owner.user?.user_metadata?.full_name as string | undefined)?.split(" ")[0] || "there",
      workspace: ws.name, plan: PLANS.find((p) => p.id === sub.plan)?.name ?? sub.plan, interval: sub.interval,
      amount: priceCents(sub.plan, sub.interval), charged: chargeLabel(priceCents(sub.plan, sub.interval)),
      date: new Date(sub.current_period_end!).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }),
      appUrl,
    });
    const { error } = await resend.emails.send({ from: process.env.EMAIL_FROM || "DEARK AI <documents@deark.ai>", to, ...mail });
    if (error) {
      console.error("[billing] reminder", sub.workspace_id, error.message);
      await db.from("subscriptions").update({ reminder_sent_at: null }).eq("workspace_id", sub.workspace_id);
    } else sent++;
  }
  return sent;
}
