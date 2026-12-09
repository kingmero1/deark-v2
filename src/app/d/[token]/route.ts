import { NextResponse, type NextRequest } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadRenderInput } from "@/lib/documents";
import { renderDocumentHtml } from "@/lib/export/render";
import { htmlToPdf } from "@/lib/export/pdf";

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

  const url = new URL(request.url);

  // Clean PDF for the client: the document only, no accept bar, no browser headers.
  if (url.searchParams.get("format") === "pdf") {
    const html = renderDocumentHtml(input);
    const pdf = await htmlToPdf(html).catch((e) => { console.error("PDF service failed:", e?.message ?? e); return null; });
    const name = `${input.doc.number ?? ""} ${input.doc.title}`.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 80) || "document";
    if (pdf) return new NextResponse(pdf, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "X-Robots-Tag": "noindex" } });
    return new NextResponse(html.replace("</body>", "<script>window.onload=()=>window.print()</script></body>"), { headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } });
  }

  if (doc.status === "sent") await db.from("documents").update({ status: "viewed" }).eq("id", doc.id);
  await db.from("activities").insert({ workspace_id: doc.workspace_id, client_id: doc.client_id, document_id: doc.id, deal_id: doc.deal_id, kind: "viewed", summary: `${doc.title} opened by the client`, actor_id: null });

  const accepted = doc.status === "accepted" || url.searchParams.get("accepted") === "1";
  const canAccept = ["proposal", "quote"].includes(doc.kind) && !accepted;
  const kindWord = doc.kind === "quote" ? "quotation" : doc.kind;
  const bar = `<style>
    .dk-bar{position:sticky;top:0;z-index:5;background:#011D4D;color:#fff;font-family:Inter,Arial,sans-serif;font-size:15px}
    .dk-in{max-width:800px;margin:0 auto;padding:12px 20px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between}
    .dk-bar form{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0}
    .dk-bar input{height:40px;border-radius:10px;border:0;padding:0 12px;font-size:16px;min-width:200px}
    .dk-btn{height:40px;padding:0 16px;border-radius:10px;font-weight:700;font-size:15px;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
    .dk-ok{border:0;background:#0E8A6A;color:#fff}.dk-ghost{border:1px solid rgba(255,255,255,.35);color:#fff;background:transparent}
    @media print{.dk-bar{display:none!important}}
  </style>
  <div class="dk-bar" role="region" aria-label="Respond to this ${kindWord}"><div class="dk-in">
    ${accepted ? "<strong>✓ Accepted — thank you. We'll be in touch with next steps.</strong>"
      : canAccept ? `<form method="post"><label for="dk-name">To accept this ${kindWord}, type your full name</label><input id="dk-name" name="name" autocomplete="name" required maxlength="120"><button class="dk-btn dk-ok">Accept</button></form>`
      : `<span>${kindWord.charAt(0).toUpperCase() + kindWord.slice(1)}</span>`}
    <a class="dk-btn dk-ghost" href="?format=pdf">Download PDF</a>
  </div></div>`;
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
