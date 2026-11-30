import "server-only";

/** HTML → PDF through a Gotenberg container (Chromium). Returns null when Gotenberg is not configured. */
export async function htmlToPdf(html: string): Promise<ArrayBuffer | null> {
  const base = process.env.GOTENBERG_URL;
  if (!base) return null;
  const form = new FormData();
  form.append("files", new Blob([html], { type: "text/html" }), "index.html");
  form.append("printBackground", "true");
  form.append("preferCssPageSize", "true");
  const res = await fetch(`${base.replace(/\/$/, "")}/forms/chromium/convert/html`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`PDF service error ${res.status}`);
  return res.arrayBuffer();
}
