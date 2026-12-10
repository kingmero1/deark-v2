const STYLES: Record<string, string> = {
  draft: "bg-[#eef0f5] text-[#3a3e4d]", generating: "bg-brand-soft text-brand-ink", in_review: "bg-warn-soft text-warn",
  sent: "bg-brand-soft text-brand-ink", viewed: "bg-warn-soft text-warn", accepted: "bg-money-soft text-money-ink",
  declined: "bg-bad-soft text-bad", paid: "bg-money-soft text-money-ink", overdue: "bg-bad-soft text-bad", submitted: "bg-bid-soft text-bid-ink",
  done: "bg-money-soft text-money-ink", failed: "bg-bad-soft text-bad", running: "bg-brand-soft text-brand-ink", queued: "bg-[#eef0f5] text-[#3a3e4d]",
  met: "bg-money-soft text-money-ink", gap: "bg-bad-soft text-bad", not_applicable: "bg-[#eef0f5] text-[#3a3e4d]",
};
const LABEL: Record<string, string> = { in_review: "In review", not_applicable: "N/A" };

export function StatusPill({ status }: { status: string }) {
  return <span className={`pill ${STYLES[status] ?? STYLES.draft}`}>{LABEL[status] ?? status.charAt(0).toUpperCase() + status.slice(1)}</span>;
}

export const KIND_COLOR: Record<string, string> = {
  proposal: "#0066E6", quote: "#0E8A6A", invoice: "#0E8A6A", projection: "#C2410C", business_plan: "#BE185D", pitch_deck: "#BE185D", tender: "#011D4D", company_profile: "#6D28D9", commercial_proposal: "#0E8A6A",
};
