import "server-only";

/** HTML → PDF through a Gotenberg container (Chromium). Returns null when Gotenberg is not configured. */
export async function htmlToPdf(html: string): Promise<ArrayBuffer | null> {
  const base = process.env.GOTENBERG_URL;
  if (!base) return null;
  const form = new FormData();
  form.append("files", new Blob([html], { type: "text/html" }), "index.html");
  form.append("printBackground", "true");
  form.append("preferCssPageSize", "true");
  // Optional HTTP Basic auth, for a Gotenberg exposed on a public URL (e.g. Railway's template).
  const user = process.env.GOTENBERG_USERNAME, pass = process.env.GOTENBERG_PASSWORD;
  const headers: Record<string, string> = user && pass ? { Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}` } : {};
  const res = await fetch(`${base.replace(/\/$/, "")}/forms/chromium/convert/html`, { method: "POST", body: form, headers, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`PDF service error ${res.status}`);
  return res.arrayBuffer();
}
