import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";

export type Workspace = {
  id: string; name: string; currency: string; vat_rate: number; tax_label: string; brand_color: string;
  logo_path: string | null; plan: string; monthly_ai_credits: number; country: string;
  address: string | null; phone: string | null; email: string | null; website: string | null;
};

/** Signed-in user + their current workspace. Redirects when either is missing. */
export async function requireWorkspace() {
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data: rows } = await supabase
    .from("members")
    .select("role, workspaces(id, name, currency, vat_rate, tax_label, brand_color, logo_path, plan, monthly_ai_credits, country, address, phone, email, website)")
    .eq("user_id", auth.user.id);
  const list = (rows ?? []).flatMap((r) =>
    r.workspaces ? [{ role: r.role as string, ws: r.workspaces as unknown as Workspace }] : [],
  );
  if (list.length === 0) redirect("/onboarding");

  const wanted = (await cookies()).get("ws")?.value;
  const current = list.find((m) => m.ws.id === wanted) ?? list[0];
  return { supabase, user: auth.user, ws: current.ws, role: current.role, workspaces: list.map((m) => m.ws) };
}

export const canEdit = (role: string) => role === "owner" || role === "editor";
