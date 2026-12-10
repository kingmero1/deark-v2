import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { billingReport, isAdmin, paymentsCsv } from "@/lib/billing/report";

export async function GET() {
  const { data } = await (await supabaseServer()).auth.getUser();
  if (!isAdmin(data.user?.email)) return new Response("Not found", { status: 404 });
  const r = await billingReport(supabaseAdmin());
  return new Response(paymentsCsv(r.payments), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="deark-payments-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
