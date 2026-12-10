import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { LEGAL, LEGAL_LINKS } from "@/lib/legal";

export type LegalSection = { id: string; heading: string; body: ReactNode };

/** Shared layout for Terms, Privacy, Cancellation and Support. */
export function LegalPage({ title, intro, sections, current }: { title: string; intro: ReactNode; sections: LegalSection[]; current: string }) {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="bg-brand-ink">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <Link href="/" aria-label="DEARK AI home"><Logo white height={26} /></Link>
          <nav className="flex items-center gap-2">
            <Link href="/login" className="btn whitespace-nowrap px-3 text-white hover:bg-white/10 sm:px-4">Sign in</Link>
            <Link href="/login?mode=signup" className="btn whitespace-nowrap bg-white px-3 text-brand-ink hover:bg-brand-soft sm:px-4">Start free trial</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-12 md:grid-cols-[220px_1fr] md:py-16">
        <nav aria-label="Policies" className="flex flex-row flex-wrap gap-2 md:flex-col md:gap-1">
          {LEGAL_LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={l.href === current ? "page" : undefined}
              className={`rounded-xl px-3 py-2 text-[15px] font-semibold ${l.href === current ? "bg-brand-soft text-brand-ink" : "text-muted hover:text-brand"}`}>{l.label}</Link>
          ))}
        </nav>
        <article className="max-w-3xl">
          <h1 className="font-display text-[34px] font-extrabold leading-tight tracking-tight md:text-[42px]">{title}</h1>
          <p className="mt-2 text-sm text-muted">Last updated {LEGAL.updated}</p>
          <div className="mt-5 text-lg leading-relaxed text-ink">{intro}</div>
          {sections.length > 3 && (
            <ol className="mt-8 grid gap-1 rounded-2xl border border-line bg-white p-5 text-[15px] sm:grid-cols-2">
              {sections.map((s, i) => <li key={s.id}><a href={`#${s.id}`} className="text-brand hover:underline">{i + 1}. {s.heading}</a></li>)}
            </ol>
          )}
          <div className="mt-10 flex flex-col gap-9">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} className="scroll-mt-6">
                <h2 className="font-display text-xl font-extrabold tracking-tight">{sections.length > 3 ? `${i + 1}. ` : ""}{s.heading}</h2>
                <div className="legal-body mt-3 flex flex-col gap-3 leading-relaxed text-ink/90">{s.body}</div>
              </section>
            ))}
          </div>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}

export const Mail = ({ to }: { to: string }) => <a className="font-semibold text-brand hover:underline" href={`mailto:${to}`}>{to}</a>;
