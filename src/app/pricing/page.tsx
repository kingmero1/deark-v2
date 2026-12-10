import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { Logo } from "@/components/logo";
import { PricingCards } from "@/components/pricing-cards";
import { PricingFaq } from "@/components/pricing-faq";

export const metadata = { title: "Pricing", description: "Simple plans for proposals, quotes, financials and tenders. Start with a free trial." };

export default function PricingPage() {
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

      <main className="mx-auto flex max-w-6xl flex-col gap-14 px-5 py-12 md:py-16">
        <div className="text-center">
          <h1 className="font-display text-[34px] font-extrabold leading-tight tracking-tight md:text-5xl">Pick a plan. Win more work.</h1>
          <p className="mx-auto mt-3 max-w-xl text-lg text-muted">Try Enterprise free for 7 days, no card needed. Add a card and get 30 days — nothing is charged until the trial ends.</p>
        </div>
        <PricingCards />
        <PricingFaq />
      </main>

      <SiteFooter note="Prices in USD." />
    </div>
  );
}
