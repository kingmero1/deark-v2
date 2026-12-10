import { supabaseServer } from "@/lib/supabase/server";

/** Turns the tokens from an email link (read by /auth/finish) into the normal sign-in cookies. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string };
  if (!body.access_token || !body.refresh_token) return Response.json({ ok: false }, { status: 400 });
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 401 });
  return Response.json({ ok: true });
}
