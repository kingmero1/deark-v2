export function money(n: number | null | undefined, currency = "NGN") {
  const v = Number(n ?? 0);
  const symbol = currency === "NGN" ? "₦" : currency === "USD" ? "$" : "";
  const body = v.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return symbol ? `${v < 0 ? "−" : ""}${symbol}${body.replace("-", "")}` : `${body} ${currency}`;
}

export function compactMoney(n: number, currency = "NGN") {
  const symbol = currency === "NGN" ? "₦" : currency === "USD" ? "$" : "";
  const abs = Math.abs(n);
  const s = abs >= 1e9 ? `${(abs / 1e9).toFixed(1)}B` : abs >= 1e6 ? `${(abs / 1e6).toFixed(1)}M` : abs >= 1e3 ? `${(abs / 1e3).toFixed(0)}k` : abs.toFixed(0);
  return `${n < 0 ? "−" : ""}${symbol}${s}`;
}

export function shortDate(d: string | Date | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export const DOC_KIND_LABEL: Record<string, string> = {
  proposal: "Proposal", quote: "Quotation", invoice: "Invoice", projection: "Financial projection",
  business_plan: "Business plan", pitch_deck: "Pitch deck", tender: "Bid / tender",
};
