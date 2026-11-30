/**
 * Tidy a drafted section: models sometimes open a section by repeating its heading
 * ("Scope and deliverables" as its own paragraph, or "Understanding of your need Understanding…").
 * Pure and safe to run on old documents at display time.
 */
type Para = { text: string; sources?: string[] };
export type CleanableSection = { heading: string; paragraphs: Para[]; bullets?: Para[] };

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function stripHeading(text: string, heading: string) {
  const h = norm(heading);
  if (!h) return text;
  let t = text.trimStart();
  // Repeatedly remove a leading copy of the heading (with optional ":", "-", "." after it).
  for (let i = 0; i < 2; i++) {
    const prefix = t.slice(0, heading.length + 2);
    if (norm(prefix).startsWith(h) && norm(t.slice(0, heading.length)) === h) {
      t = t.slice(heading.length).replace(/^\s*[:\-–—.]?\s*/, "");
    } else break;
  }
  return t;
}

export function cleanSection<S extends CleanableSection>(s: S): S {
  const paragraphs = s.paragraphs
    .map((p, i) => (i === 0 ? { ...p, text: stripHeading(p.text, s.heading) } : p))
    .filter((p) => p.text.trim() && norm(p.text) !== norm(s.heading));
  const bullets = (s.bullets ?? []).filter((b) => b.text.trim() && norm(b.text) !== norm(s.heading));
  return { ...s, paragraphs, bullets };
}
