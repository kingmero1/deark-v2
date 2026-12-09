import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRenderInput } from "@/lib/documents";
import { findPrices, renderDocumentHtml, sectionsText } from "@/lib/export/render";
import { htmlToPdf } from "@/lib/export/pdf";

const fileName = (s: string) => s.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 80) || "document";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "html";
  const envelope = url.searchParams.get("envelope") === "commercial" ? "commercial" : url.searchParams.get("envelope") === "technical" ? "technical" : undefined;

  const supabase = await supabaseServer();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.redirect(new URL("/login", request.url));
  // RLS limits this to documents in the user's workspaces.
  const { data: meta } = await supabase.from("documents").select("workspace_id").eq("id", id).maybeSingle();
  if (!meta) return new NextResponse("Not found", { status: 404 });
  const input = await loadRenderInput(supabase, meta.workspace_id, id, envelope);
  if (!input) return new NextResponse("Not found", { status: 404 });
  const name = fileName(`${input.doc.number ?? ""} ${input.doc.title}`);

  if (format === "boq") {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Priced BOQ");
    ws.columns = [
      { header: "No.", key: "ref", width: 8 }, { header: "Description", key: "desc", width: 50 }, { header: "Unit", key: "unit", width: 10 },
      { header: "Qty", key: "qty", width: 10 }, { header: "Rate USD", key: "usd", width: 14 }, { header: `Rate ${input.doc.currency}`, key: "ngn", width: 16 },
      { header: "Amount USD", key: "ausd", width: 16 }, { header: `Amount ${input.doc.currency}`, key: "angn", width: 18 },
    ];
    ws.getRow(1).font = { bold: true };
    input.lines.forEach((l, i) => {
      const r = i + 2;
      ws.addRow({ ref: l.ref_no, desc: l.description, unit: l.unit, qty: l.qty, usd: l.unit_price_usd, ngn: l.unit_price });
      ws.getCell(`G${r}`).value = { formula: `D${r}*E${r}` };
      ws.getCell(`H${r}`).value = { formula: `D${r}*F${r}` };
    });
    const last = input.lines.length + 1, tot = last + 2;
    ws.getCell(`B${tot}`).value = "Totals";
    ws.getCell(`G${tot}`).value = { formula: `SUM(G2:G${last})` };
    ws.getCell(`H${tot}`).value = { formula: `SUM(H2:H${last})` };
    ws.getRow(tot).font = { bold: true };
    for (const c of ["E", "F", "G", "H"]) ws.getColumn(c).numFmt = "#,##0.00";
    const buf = await wb.xlsx.writeBuffer();
    return new NextResponse(buf as ArrayBuffer, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}-BOQ.xlsx"` } });
  }

  // Envelope guard: never export a technical envelope that contains prices.
  if (input.doc.kind === "tender" && envelope !== "commercial") {
    const prices = findPrices(sectionsText(input.doc.content));
    if (prices.length) {
      return new NextResponse(`<p style="font-family:sans-serif;padding:24px">Export blocked: the technical envelope mentions prices (${prices.slice(0, 5).join(", ").replace(/[<>&]/g, "")}). Remove them and try again.</p>`, { status: 409, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
  }

  const html = renderDocumentHtml(input);
  if (format === "doc") {
    return new NextResponse(html, { headers: { "Content-Type": "application/msword", "Content-Disposition": `attachment; filename="${name}.doc"` } });
  }
  if (format === "pdf") {
    const pdf = await htmlToPdf(html).catch((e) => { console.error("PDF service failed:", e?.message ?? e); return null; });
    if (pdf) return new NextResponse(pdf, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"` } });
    // No PDF service configured: open the print dialog instead.
    return new NextResponse(html.replace("</body>", "<script>window.onload=()=>window.print()</script></body>"), { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
