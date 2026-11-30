/** Pages are saved as "[page N]\n<text>" blocks joined by blank lines. */
export function joinPages(pages: { num: number; text: string }[]) {
  return pages.map((p) => `[page ${p.num}]\n${p.text}`).join("\n\n");
}

export function splitSavedPages(text: string) {
  const pages: { num: number; text: string }[] = [];
  const re = /\[page (\d+)\]\n([\s\S]*?)(?=\n\n\[page \d+\]\n|$)/g;
  for (const m of text.matchAll(re)) pages.push({ num: Number(m[1]), text: m[2] });
  return pages;
}

/** Group pages into batches of roughly maxChars so long tender packs stay within model limits. */
export function batchPages(pages: { num: number; text: string }[], maxChars = 60_000) {
  const batches: { num: number; text: string }[][] = [];
  let cur: { num: number; text: string }[] = [], size = 0;
  for (const p of pages) {
    if (size + p.text.length > maxChars && cur.length) { batches.push(cur); cur = []; size = 0; }
    cur.push(p); size += p.text.length;
  }
  if (cur.length) batches.push(cur);
  return batches;
}
