import { supabaseServer } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** The phone app registers its push token here after the user signs in. */
export async function POST(request: Request) {
  const { data } = await (await supabaseServer()).auth.getUser();
  if (!data.user) return new Response("Sign in first", { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { token?: string; platform?: string };
  const token = String(body.token ?? "").trim();
  const platform = body.platform === "ios" ? "ios" : body.platform === "android" ? "android" : null;
  if (!platform || token.length < 20 || token.length > 4096) return new Response("Bad request", { status: 400 });
  await supabaseAdmin().from("devices").upsert({ token, user_id: data.user.id, platform, last_seen_at: new Date().toISOString() });
  return Response.json({ ok: true });
}

/** Sign-out on the phone removes the token so notifications stop. */
export async function DELETE(request: Request) {
  const { data } = await (await supabaseServer()).auth.getUser();
  const body = (await request.json().catch(() => ({}))) as { token?: string };
  if (data.user && body.token) await supabaseAdmin().from("devices").delete().eq("token", String(body.token)).eq("user_id", data.user.id);
  return Response.json({ ok: true });
}
