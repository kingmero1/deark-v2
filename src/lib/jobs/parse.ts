import "server-only";
import ExcelJS from "exceljs";

export type ParsedPage = { num: number; text: string };

/** Turn an uploaded file into page-numbered text. Scanned PDFs return little text (OCR is a later step). */
export async function parseFile(buf: Buffer, name: string, mime?: string | null): Promise<ParsedPage[]> {
  const lower = name.toLowerCase();
  if (mime === "application/pdf" || lower.endsWith(".pdf")) {
    // pdf-parse/worker must load first: it installs DOMMatrix (via @napi-rs/canvas), which pdf.js needs on a server.
    const { CanvasFactory } = await import("pdf-parse/worker");
    const { PDFParse } = await import("pdf-parse");
    const parser = new PDFParse({ data: new Uint8Array(buf), CanvasFactory });
    try {
      const r = await parser.getText();
      return r.pages.map((p) => ({ num: p.num, text: p.text }));
    } finally {
      await parser.destroy?.();
    }
  }
  if (lower.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: buf });
    return chunkPages(value);
  }
  if (lower.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    return wb.worksheets.map((ws, i) => {
      const lines: string[] = [];
      ws.eachRow((row) => {
        const vals = (row.values as unknown[]).slice(1).map(cellText).filter(Boolean);
        if (vals.length) lines.push(vals.join(" | "));
      });
      return { num: i + 1, text: `Sheet: ${ws.name}\n${lines.join("\n")}` };
    });
  }
  return chunkPages(buf.toString("utf8"));
}

/** Split long text into ~3,000-character "pages" so citations stay useful. */
function chunkPages(text: string): ParsedPage[] {
  const out: ParsedPage[] = [];
  for (let i = 0; i < text.length; i += 3000) out.push({ num: out.length + 1, text: text.slice(i, i + 3000) });
  return out.length ? out : [{ num: 1, text: "" }];
}

export function cellText(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object") {
    const o = v as { result?: unknown; text?: string; richText?: { text: string }[] };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.text) return o.text;
    if (o.result != null) return String(o.result);
    return "";
  }
  return String(v).trim();
}
