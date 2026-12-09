import Link from "next/link";
import { Logo } from "@/components/logo";
import { PricingCards } from "@/components/pricing-cards";
import { PricingFaq } from "@/components/pricing-faq";

export const metadata = { title: "Pricing", description: "Simple plans for proposals, quotes, financials and tenders. Start with a 30-day free trial." };

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="bg-brand-ink">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <Link href="/" aria-label="DEARK AI home"><Logo white height={30} /></Link>
          <nav className="flex items-center gap-2">
            <Link href="/login" className="btn text-white hover:bg-white/10">Sign in</Link>
            <Link href="/login?mode=signup" className="btn bg-white text-brand-ink hover:bg-brand-soft">Start free trial</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-14 px-5 py-12 md:py-16">
        <div className="text-center">
          <h1 className="font-display text-[34px] font-extrabold leading-tight tracking-tight md:text-5xl">Pick a plan. Win more work.</h1>
          <p className="mx-auto mt-3 max-w-xl text-lg text-muted">Every new account gets 30 days of Business free — every feature, no card needed.</p>
        </div>
        <PricingCards />
        <PricingFaq />
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted">
          <Logo height={24} /><span>Prices in USD. © {new Date().getFullYear()} DEARK AI</span>
        </div>
      </footer>
    </div>
  );
}
