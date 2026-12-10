/** Locale-neutral money formatting using each currency's own symbol (₦, £, €, KSh…). */
const cache = new Map<string, Intl.NumberFormat>();
function nf(currency: string, compact = false, cents = false) {
  const key = `${currency}|${compact}|${cents}`;
  let f = cache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat("en", {
        style: "currency", currency, currencyDisplay: "narrowSymbol",
        ...(compact ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: cents ? 2 : 0, minimumFractionDigits: cents ? 2 : 0 }),
      });
    } catch {
      f = new Intl.NumberFormat("en", compact ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 2 });
    }
    cache.set(key, f);
  }
  return f;
}

export function money(n: number | null | undefined, currency = "USD") {
  const v = Math.round(Number(n ?? 0) * 100) / 100;
  return nf(currency, false, !Number.isInteger(v)).format(v);
}

export function compactMoney(n: number, currency = "USD") {
  return nf(currency, true).format(Number(n ?? 0));
}

export function shortDate(d: string | Date | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export const DOC_KIND_LABEL: Record<string, string> = {
  proposal: "Proposal", quote: "Quotation", invoice: "Invoice", projection: "Financial projection",
  business_plan: "Business plan", pitch_deck: "Pitch deck", tender: "Bid / tender", company_profile: "Company profile", commercial_proposal: "Commercial proposal",
};
