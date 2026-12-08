import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { speechToText } from "@/lib/ai/transcribe";

export const runtime = "nodejs";
const MAX_BYTES = 6 * 1024 * 1024; // about 3 minutes of 16 kHz mono WAV
const hits = new Map<string, number[]>();

/** Transcribe a short voice instruction for the signed-in user. */
export async function POST(req: Request) {
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in." }, { status: 401 });

  const now = Date.now();
  const recent = (hits.get(user.id) ?? []).filter((t) => now - t < 10 * 60_000);
  if (recent.length >= 30) return NextResponse.json({ error: "Too many recordings in a short time. Please wait a moment." }, { status: 429 });
  hits.set(user.id, [...recent, now]);

  const type = req.headers.get("content-type") ?? "";
  if (!type.startsWith("audio/wav")) return NextResponse.json({ error: "Unsupported audio." }, { status: 415 });
  const buf = new Uint8Array(await req.arrayBuffer());
  if (buf.byteLength < 2000) return NextResponse.json({ error: "That recording was too short." }, { status: 400 });
  if (buf.byteLength > MAX_BYTES) return NextResponse.json({ error: "That recording is too long. Keep it under 3 minutes." }, { status: 413 });
  if (String.fromCharCode(...buf.slice(0, 4)) !== "RIFF") return NextResponse.json({ error: "Unsupported audio." }, { status: 415 });

  const { data: m } = await supabase.from("members").select("workspace_id, workspaces(name)").eq("user_id", user.id).limit(1).maybeSingle();
  const { data: clients } = m ? await supabase.from("clients").select("name").eq("workspace_id", m.workspace_id).limit(40) : { data: [] };
  try {
    const text = await speechToText(buf, { company: (m?.workspaces as unknown as { name: string } | null)?.name, clients: (clients ?? []).map((c) => c.name) });
    return NextResponse.json({ text });
  } catch {
    return NextResponse.json({ error: "Couldn't transcribe that. Please try again or type it." }, { status: 502 });
  }
}
