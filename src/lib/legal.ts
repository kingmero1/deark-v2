/**
 * Contact details and legal identity shown on the Terms, Privacy, Cancellation and Support pages.
 * Set LEGAL_ENTITY / SUPPORT_EMAIL in the environment once the final details are confirmed.
 */
export const LEGAL = {
  entity: process.env.LEGAL_ENTITY || "DEARK AI",
  country: process.env.LEGAL_COUNTRY || "Nigeria",
  supportEmail: process.env.SUPPORT_EMAIL || "support@deark.ai",
  privacyEmail: process.env.PRIVACY_EMAIL || process.env.SUPPORT_EMAIL || "support@deark.ai",
  updated: "10 December 2026",
};

export const LEGAL_LINKS = [
  { href: "/terms", label: "Terms" },
  { href: "/privacy", label: "Privacy" },
  { href: "/cancellation", label: "Cancellation and refunds" },
  { href: "/support", label: "Support" },
] as const;

/** Paths of the legal and support pages (public on every address). */
export const LEGAL_PATHS: string[] = LEGAL_LINKS.map((l) => l.href);
