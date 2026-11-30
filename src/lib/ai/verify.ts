/**
 * Code-side checks on AI drafts. The model cites sources; this verifies them
 * and flags figures that cannot be traced, so unsupported claims never pass silently.
 */
export type Para = { text: string; sources: string[] };

const NUM = /(?:₦|\$|NGN|USD)?\s?\d[\d,]*(?:\.\d+)?\s?(?:%|k|m|bn|million|billion|kwp|kw|kwh)?/gi;

export function normaliseNumber(s: string) {
  return s.toLowerCase().replace(/[₦$,\s]|ngn|usd/g, "");
}

/** Numbers that appear in source material (facts, brief, price list) and may be repeated. */
export function allowedNumbers(texts: string[]) {
  const set = new Set<string>();
  for (const t of texts) for (const m of t.match(NUM) ?? []) set.add(normaliseNumber(m));
  return set;
}

export function verifyParagraph(p: Para, validSourceIds: Set<string>, allowed: Set<string>) {
  const sources = p.sources.filter((s) => validSourceIds.has(s));
  const invalidSources = p.sources.filter((s) => !validSourceIds.has(s));
  const untraced: string[] = [];
  for (const m of p.text.match(NUM) ?? []) {
    const n = normaliseNumber(m);
    const digits = n.replace(/[^\d]/g, "");
    // Ignore small counts and years; flag money, percentages and large figures not found in sources.
    const significant = /%|₦|\$/.test(m) || digits.length >= 4;
    const isYear = /^(19|20)\d{2}$/.test(digits) && !/[%₦$]/.test(m);
    if (significant && !isYear && !allowed.has(n)) untraced.push(m.trim());
  }
  let text = p.text;
  for (const u of untraced) text = text.replace(u, `${u} [needs info: confirm this figure]`);
  return { text, sources, invalidSources, untraced, unsupported: sources.length === 0 && !/\[needs info/.test(text) };
}
