/** Finding, filling and leaving out [needs info: …] tags in drafted content. Pure functions, used on client and server. */

type Para = { text: string; sources: string[] };
type Row = { cells: string[]; sources: string[] };
export type GapSection = { id: string; heading: string; paragraphs: Para[]; bullets: Para[]; gaps: string[]; table?: { title: string; columns: string[]; rows: Row[] } };

export type GapRef = { section: number; where: "p" | "b" | "t"; i: number; j?: number; k: number };
export type Gap = GapRef & { key: string; label: string; heading: string; sectionId: string; context: string };

const TAG = /\[needs info:?\s*([^\]]*)\]/gi;

export const gapLabel = (raw: string) => raw.trim().replace(/\s+/g, " ") || "missing detail";

/** The sentence around position `at`, for showing the gap in context. */
function sentenceAround(text: string, at: number, end: number) {
  const before = text.slice(0, at);
  const start = Math.max(before.lastIndexOf(". "), before.lastIndexOf("? "), before.lastIndexOf("! "), before.lastIndexOf("; ")) + 1;
  const m = /[.!?;](\s|$)/.exec(text.slice(end));
  const stop = m ? end + m.index + 1 : text.length;
  return { start: start > 0 ? start + 1 : 0, stop };
}

export function findGaps(sections: GapSection[]): Gap[] {
  const out: Gap[] = [];
  sections.forEach((s, si) => {
    const scan = (text: string, ref: Omit<GapRef, "k">) => {
      let k = 0;
      for (const m of text.matchAll(TAG)) {
        const { start, stop } = sentenceAround(text, m.index!, m.index! + m[0].length);
        out.push({ ...ref, k, key: `${si}:${ref.where}:${ref.i}:${ref.j ?? ""}:${k}`, label: gapLabel(m[1]), heading: s.heading, sectionId: s.id, context: text.slice(start, stop).trim() });
        k++;
      }
    };
    s.paragraphs.forEach((p, i) => scan(p.text, { section: si, where: "p", i }));
    (s.bullets ?? []).forEach((b, i) => scan(b.text, { section: si, where: "b", i }));
    (s.table?.rows ?? []).forEach((r, i) => r.cells.forEach((c, j) => scan(c ?? "", { section: si, where: "t", i, j })));
  });
  return out;
}

/** Replace the k-th tag in `text` using fn(match) → replacement text and the range to cut. */
function editNth(text: string, k: number, fn: (m: RegExpExecArray) => { from: number; to: number; insert: string }) {
  const re = new RegExp(TAG.source, "gi");
  let m: RegExpExecArray | null, n = 0;
  while ((m = re.exec(text))) {
    if (n++ === k) { const { from, to, insert } = fn(m); return tidy(text.slice(0, from) + insert + text.slice(to)); }
  }
  return text;
}

const tidy = (s: string) => s.replace(/\s+([.,;:!?])/g, "$1").replace(/:\s*\./g, ".").replace(/\s{2,}/g, " ").replace(/^\s*[,;:]\s*/, "").trim();

export const fillText = (text: string, k: number, value: string) => editNth(text, k, (m) => ({ from: m.index, to: m.index + m[0].length, insert: value.trim() }));

/** Drop the whole sentence that holds the gap. */
export const leaveOutText = (text: string, k: number) => editNth(text, k, (m) => {
  const { start, stop } = sentenceAround(text, m.index, m.index + m[0].length);
  return { from: start, to: stop, insert: "" };
});

function apply(sections: GapSection[], ref: GapRef, edit: (t: string) => string, source?: string): GapSection[] {
  return sections.map((s, si) => {
    if (si !== ref.section) return s;
    const para = (list: Para[]) => list.map((p, i) => (i === ref.i ? { text: edit(p.text), sources: source && !p.sources.includes(source) ? [...p.sources, source] : p.sources } : p)).filter((p) => p.text.trim());
    if (ref.where === "p") return { ...s, paragraphs: para(s.paragraphs) };
    if (ref.where === "b") return { ...s, bullets: para(s.bullets ?? []) };
    if (!s.table) return s;
    return { ...s, table: { ...s.table, rows: s.table.rows.map((r, i) => (i === ref.i ? { cells: r.cells.map((c, j) => (j === ref.j ? edit(c ?? "") || "—" : c)), sources: source && !r.sources.includes(source) ? [...r.sources, source] : r.sources } : r)) } };
  });
}

/** Drop the section's "facts needed" note that matches this label. */
const dropNote = (sections: GapSection[], si: number, label: string) =>
  sections.map((s, i) => (i === si ? { ...s, gaps: (s.gaps ?? []).filter((g) => g.trim().toLowerCase() !== label.toLowerCase()) } : s));

export const fillGap = (sections: GapSection[], ref: GapRef & { label: string }, value: string, source?: string) =>
  dropNote(apply(sections, ref, (t) => fillText(t, ref.k, value), source), ref.section, ref.label);

export const leaveOutGap = (sections: GapSection[], ref: GapRef & { label: string }) =>
  dropNote(apply(sections, ref, (t) => leaveOutText(t, ref.k)), ref.section, ref.label);

/** Best guess at a fact type from the gap's wording. */
export function factKindFor(label: string) {
  const l = label.toLowerCase();
  if (/contract|project|experience|referee|reference|past/.test(l)) return "project";
  if (/certif|iso|licen[cs]e|permit|registration|accredit/.test(l)) return "certification";
  if (/payment|terms|validity|warranty|retention|tax|vat/.test(l)) return "term";
  if (/personnel|staff|team|manager|engineer|crew|cv/.test(l)) return "team";
  if (/client|customer/.test(l)) return "client";
  return "other";
}
