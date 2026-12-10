import Link from "next/link";
import { Logo } from "@/components/logo";
import { LEGAL_LINKS } from "@/lib/legal";

/** Footer for the public website: pricing plus the legal and support pages. */
export function SiteFooter({ note }: { note?: string }) {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-6 text-sm text-muted">
        <Logo height={24} />
        <nav aria-label="Legal and support" className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link href="/pricing" className="hover:text-brand">Pricing</Link>
          {LEGAL_LINKS.map((l) => <Link key={l.href} href={l.href} className="hover:text-brand">{l.label}</Link>)}
          <span>{note ? `${note} ` : ""}© {new Date().getFullYear()} DEARK AI</span>
        </nav>
      </div>
    </footer>
  );
}
