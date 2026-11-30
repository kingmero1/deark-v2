import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/** Switch the current workspace (only to one the user belongs to). */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const ws = String(form.get("ws") ?? "");
  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  const res = NextResponse.redirect(new URL("/dashboard", request.url), 303);
  if (!auth.user) return res;
  const { data } = await supabase.from("members").select("workspace_id").eq("user_id", auth.user.id).eq("workspace_id", ws).maybeSingle();
  if (data) res.cookies.set("ws", ws, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  return res;
}
