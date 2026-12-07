/**
 * Code-side checks on AI drafts. The model cites sources; this verifies them
 * and flags figures that cannot be traced, so unsupported claims never pass silently.
 */
export type Para = { text: string; sources: string[] };

// Real ISO 4217 codes only, so standards like "ISO 9001" or "API 5L" aren't read as money.
const CODES = (typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("currency") : ["NGN", "USD", "EUR", "GBP", "KES", "GHS", "ZAR"]).join("|");
const SYM = `[$€£₦₹¥₵₱₩₪₺₴₽]|\\b(?:${CODES})\\b`;
const NUM = new RegExp(`(?:${SYM})?\\s?\\d[\\d,]*(?:\\.\\d+)?\\s?(?:%|[kK][wW][pPhH]?|[kKmM]\\b|bn|BN|[mM]illion|[bB]illion)?`, "g");
const HAS_MONEY = new RegExp(`[%$€£₦₹¥₵₱₩₪₺₴₽]|\\b(?:${CODES})\\b`);

export function normaliseNumber(s: string) {
  return s.replace(new RegExp(`[$€£₦₹¥₵₱₩₪₺₴₽,\\s]|\\b(?:${CODES})\\b`, "g"), "").toLowerCase();
}

/** Numbers that appear in source material (facts, brief, price list) and may be repeated. */
export function allowedNumbers(texts: string[]) {
  const set = new Set<string>();
  for (const t of texts) for (const m of t.match(NUM) ?? []) set.add(normaliseNumber(m));
  return set;
}

/** Numbers that are part of a standard's name ("ISO 9001", "API 5L", "ASME B31.3"), not figures. */
const STANDARD_BEFORE = /\b(?:ISO|IEC|API|ASME|ASTM|BS|EN|DIN|NFPA|OHSAS|SANS|NIS|IEEE|AWS|UL|NEC|NEMA|ANSI)(?:[\s/-]+[A-Z]{1,4})?[\s/-]*[A-Z]?$/;

export function verifyParagraph(p: Para, validSourceIds: Set<string>, allowed: Set<string>) {
  const sources = p.sources.filter((s) => validSourceIds.has(s));
  const invalidSources = p.sources.filter((s) => !validSourceIds.has(s));
  const untraced: string[] = [];
  for (const hit of p.text.matchAll(NUM)) {
    const m = hit[0];
    if (!/\d/.test(m)) continue;
    if (STANDARD_BEFORE.test(p.text.slice(Math.max(0, (hit.index ?? 0) - 14), hit.index ?? 0).trimEnd())) continue;
    const n = normaliseNumber(m);
    const digits = n.replace(/[^\d]/g, "");
    // Ignore small counts and years; flag money, percentages and large figures not found in sources.
    const significant = HAS_MONEY.test(m) || digits.length >= 4;
    const isYear = /^(19|20)\d{2}$/.test(digits) && !HAS_MONEY.test(m);
    if (significant && !isYear && !allowed.has(n)) untraced.push(m.trim());
  }
  let text = p.text;
  for (const u of untraced) text = text.replace(u, `${u} [needs info: confirm this figure]`);
  return { text, sources, invalidSources, untraced, unsupported: sources.length === 0 && !/\[needs info/.test(text) };
}
