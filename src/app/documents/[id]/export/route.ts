import { NextResponse, type NextRequest } from "next/server";
import ExcelJS from "exceljs";
import { supabaseServer } from "@/lib/supabase/server";
import { loadRenderInput } from "@/lib/documents";
import { findPrices, renderDocumentHtml, sectionsText } from "@/lib/export/render";
import { htmlToPdf } from "@/lib/export/pdf";
import { modelWorkbook } from "@/lib/export/model-xlsx";
import { zipSync, strToU8 } from "fflate";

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

  // The financial model as Excel (a projection, or the projection linked to a business plan).
  const modelFor = async () => {
    const projectionId = input.doc.kind === "projection" ? id : (input.doc as { brief?: { projectionId?: string } }).brief?.projectionId;
    if (!projectionId || !input.projection) return null;
    const { data: fm } = await supabase.from("financial_models").select("assumptions").eq("document_id", projectionId).maybeSingle();
    return modelWorkbook(input.projection, (fm?.assumptions ?? {}) as Record<string, unknown>, { title: input.doc.title, company: input.workspace.name, currency: input.doc.currency });
  };
  const xlsxType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (format === "xlsx") {
    const book = await modelFor();
    if (!book) return new NextResponse("There is no financial model to export. Link a projection to this plan first.", { status: 404 });
    return new NextResponse(new Uint8Array(book), { headers: { "Content-Type": xlsxType, "Content-Disposition": `attachment; filename="${name}-model.xlsx"` } });
  }

  // A business plan package: the plan, its financial model in Excel, and a one-page summary.
  if (format === "package" && input.doc.kind === "business_plan") {
    const sections = (input.doc.content?.sections ?? []) as { id?: string }[];
    const summarySection = sections.find((x) => x.id === "summary") ?? sections[0];
    const summaryInput = { ...input, summary: true, doc: { ...input.doc, title: `${input.doc.title} — executive summary`, content: { sections: summarySection ? [summarySection] : [] } } } as typeof input;
    const planHtml = renderDocumentHtml(input), summaryHtml = renderDocumentHtml(summaryInput);
    const [planPdf, summaryPdf, book] = await Promise.all([
      htmlToPdf(planHtml).catch(() => null), htmlToPdf(summaryHtml).catch(() => null), modelFor(),
    ]);
    const files: Record<string, Uint8Array> = {
      [planPdf ? `${name}.pdf` : `${name}.html`]: planPdf ? new Uint8Array(planPdf) : strToU8(planHtml),
      [summaryPdf ? `${name}-summary.pdf` : `${name}-summary.html`]: summaryPdf ? new Uint8Array(summaryPdf) : strToU8(summaryHtml),
    };
    if (book) files[`${name}-financial-model.xlsx`] = new Uint8Array(book);
    const zip = zipSync(files, { level: 6 });
    return new NextResponse(zip as unknown as BodyInit, { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${name}-package.zip"` } });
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
