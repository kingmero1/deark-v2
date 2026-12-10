import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { validSignature } from "@/lib/billing/paystack";
import { handleEvent } from "@/lib/billing";

/**
 * Paystack webhook. Set this URL in Paystack → Settings → API Keys & Webhooks:
 *   https://app.deark.ai/api/webhooks/paystack
 * Every request is checked against the secret-key signature; repeats of the same event are skipped.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-paystack-signature"))) return new Response("bad signature", { status: 401 });

  let body: { event?: string; data?: Record<string, unknown> };
  try { body = JSON.parse(raw); } catch { return new Response("bad json", { status: 400 }); }
  const event = body.event ?? "", data = body.data ?? {};
  const db = supabaseAdmin();

  const key = String(data.reference ?? data.subscription_code ?? data.invoice_code ?? data.id ?? "");
  const id = createHash("sha256").update(`${event}|${key}|${String(data.status ?? "")}|${String(data.paid ?? "")}`).digest("hex");
  const { error: dupe } = await db.from("billing_events").insert({ id, event });
  if (dupe) return Response.json({ ok: true, outcome: "already handled" });

  try {
    const outcome = await handleEvent(db, event, data);
    return Response.json({ ok: true, outcome });
  } catch (e) {
    // Let Paystack retry: forget the event so the retry is handled.
    await db.from("billing_events").delete().eq("id", id);
    console.error("[paystack webhook]", event, e);
    return new Response("error", { status: 500 });
  }
}
