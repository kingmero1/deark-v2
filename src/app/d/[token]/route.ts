import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadRenderInput } from "@/lib/documents";
import { renderDocumentHtml } from "@/lib/export/render";

/** Public client view: anyone with the private link can read and accept. Logs opens to the CRM. */
async function load(token: string) {
  if (!/^[a-f0-9]{36}$/.test(token)) return null;
  const db = supabaseAdmin();
  const { data: doc } = await db.from("documents").select("id, workspace_id, client_id, deal_id, title, status, kind").eq("share_token", token).maybeSingle();
  if (!doc || doc.kind === "tender" || doc.kind === "projection") return null;
  return { db, doc };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await load(token);
  if (!found) return new NextResponse("This link is not valid.", { status: 404 });
  const { db, doc } = found;
  const input = await loadRenderInput(db, doc.workspace_id, doc.id);
  if (!input) return new NextResponse("Not found", { status: 404 });

  if (doc.status === "sent") await db.from("documents").update({ status: "viewed" }).eq("id", doc.id);
  await db.from("activities").insert({ workspace_id: doc.workspace_id, client_id: doc.client_id, document_id: doc.id, deal_id: doc.deal_id, kind: "viewed", summary: `${doc.title} opened by the client`, actor_id: null });

  const accepted = doc.status === "accepted" || new URL(request.url).searchParams.get("accepted") === "1";
  const canAccept = ["proposal", "quote"].includes(doc.kind) && !accepted;
  const bar = `<div style="position:sticky;top:0;z-index:5;display:flex;gap:12px;justify-content:center;align-items:center;flex-wrap:wrap;padding:12px;background:#12131A;color:#fff;font-family:Inter,Arial,sans-serif;font-size:15px">
    ${accepted ? "<strong>Accepted — thank you.</strong>" : canAccept ? `<form method="post" style="display:flex;gap:8px;align-items:center;margin:0"><label>Your name <input name="name" required style="height:36px;border-radius:8px;border:0;padding:0 8px"></label><button style="height:40px;padding:0 16px;border:0;border-radius:10px;background:#0E8A6A;color:#fff;font-weight:700;cursor:pointer">Accept</button></form>` : ""}
    <button onclick="window.print()" style="height:40px;padding:0 16px;border:1px solid #3A3E5C;border-radius:10px;background:transparent;color:#fff;cursor:pointer">Download PDF</button></div>`;
  const html = renderDocumentHtml(input).replace("<body>", `<body>${bar}`);
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await load(token);
  if (!found) return new NextResponse("This link is not valid.", { status: 404 });
  const { db, doc } = found;
  const name = String((await request.formData()).get("name") ?? "").slice(0, 120).trim() || "the client";
  if (["proposal", "quote"].includes(doc.kind) && doc.status !== "accepted") {
    await db.from("documents").update({ status: "accepted" }).eq("id", doc.id);
    await db.from("activities").insert({ workspace_id: doc.workspace_id, client_id: doc.client_id, document_id: doc.id, deal_id: doc.deal_id, kind: "accepted", summary: `${doc.title} accepted by ${name}`, actor_id: null });
    if (doc.deal_id) await db.from("deals").update({ stage: "won", probability: 100 }).eq("id", doc.deal_id).eq("workspace_id", doc.workspace_id);
  }
  return NextResponse.redirect(new URL(`/d/${token}?accepted=1`, request.url), 303);
}
