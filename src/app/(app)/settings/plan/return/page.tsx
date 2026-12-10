import { redirect } from "next/navigation";
import { requireWorkspace } from "@/lib/workspace";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { applyCharge } from "@/lib/billing";
import { verifyTransaction } from "@/lib/billing/paystack";

export const metadata = { title: "Confirming payment" };

/** Paystack sends the customer back here. Confirm the payment now rather than waiting for the webhook. */
export default async function PaymentReturn({ searchParams }: { searchParams: Promise<{ reference?: string; trxref?: string }> }) {
  const { reference, trxref } = await searchParams;
  const ref = reference ?? trxref;
  const { ws } = await requireWorkspace();
  if (!ref || !ref.startsWith("dk_")) redirect("/settings/plan");

  const db = supabaseAdmin();
  const { data: row } = await db.from("payments").select("workspace_id, kind").eq("reference", ref).maybeSingle();
  if (!row || row.workspace_id !== ws.id) redirect("/settings/plan");

  let outcome = "failed";
  try {
    const tx = await verifyTransaction(ref);
    if (tx.status === "success") {
      await applyCharge(db, tx);
      outcome = row.kind === "card_check" ? "card" : "paid";
    } else {
      await db.from("payments").update({ status: "failed" }).eq("reference", ref).eq("status", "pending");
      outcome = tx.status === "abandoned" ? "abandoned" : "failed";
    }
  } catch (e) {
    console.error("[payment return]", e);
    outcome = "pending";
  }
  redirect(`/settings/plan?done=${outcome}`);
}
