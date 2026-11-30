import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";
import { HeroShowcase } from "@/components/hero-showcase";
import { PricingCards } from "@/components/pricing-cards";

const STEPS = [
  ["Teach it your business", "Upload your company profile and past work. You confirm every fact the AI is allowed to use."],
  ["Brief it in two minutes", "Pick a document, answer a few questions, choose items from your price list."],
  ["Send it, track it, win it", "Review, export to PDF or Word, send a link, and see when the client opens and accepts."],
];

export default async function Home() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect("/dashboard");

  return (
    <div className="min-h-screen bg-canvas">
      <section className="relative overflow-hidden bg-brand-ink text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-20 h-96 w-96 rounded-full bg-[#0171fe] opacity-20 blur-3xl motion-safe:animate-[glow_9s_ease-in-out_infinite]" />
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/brand/hero-bg.svg')] bg-cover bg-right opacity-25 motion-safe:animate-[drift_24s_ease-in-out_infinite_alternate] lg:opacity-100" />
        <div className="relative mx-auto flex max-w-6xl flex-col px-5 pb-16 pt-6 md:pb-24">
          <header className="flex items-center justify-between">
            <Logo white height={34} />
            <nav className="flex items-center gap-1">
              <Link href="#pricing" className="btn text-white/85 hover:bg-white/10 hover:text-white">Pricing</Link>
              <Link href="/login" className="btn border border-white/30 text-white hover:bg-white/10">Sign in</Link>
            </nav>
          </header>

          <div className="mt-14 grid items-center gap-12 md:mt-20 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <h1 className="font-display text-[44px] font-extrabold leading-[1.02] tracking-tight sm:text-[64px] motion-safe:animate-[rise_.8s_both]">
                Win more work<span className="text-[#4da3ff]">.</span>
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/80 sm:text-xl motion-safe:animate-[rise_.8s_.15s_both]">
                Proposals, quotes, plans and tenders — drafted by AI from your own facts. Nothing made up.
              </p>
              <div className="mt-8 flex flex-wrap gap-3 motion-safe:animate-[rise_.8s_.3s_both]">
                <Link href="/login?mode=signup" className="btn bg-white px-6 text-brand-ink shadow-[0_8px_24px_rgba(0,0,0,.25)] hover:bg-brand-soft">Start free</Link>
                <Link href="/login" className="btn border border-white/30 px-6 text-white hover:bg-white/10">Sign in</Link>
              </div>
              <ul className="mt-8 flex flex-wrap gap-2 text-sm text-white/80 motion-safe:animate-[rise_.8s_.45s_both]" aria-label="What you can create">
                {["Proposals", "Quotes & invoices", "Financial projections", "Business plans", "Pitch decks", "Bids & tenders"].map((t) => (
                  <li key={t} className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5">{t}</li>
                ))}
              </ul>
            </div>

            <HeroShowcase />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-14 md:py-20" aria-labelledby="how-h">
        <h2 id="how-h" className="font-display text-2xl font-extrabold tracking-tight md:text-3xl">How it works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map(([t, b], i) => (
            <li key={t} className="card flex flex-col gap-2 p-6">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-ink font-bold text-white">{i + 1}</span>
              <span className="mt-1 text-lg font-bold">{t}</span>
              <span className="leading-relaxed text-muted">{b}</span>
            </li>
          ))}
        </ol>
      </section>

      <section id="pricing" className="scroll-mt-6 border-t border-line bg-white" aria-labelledby="pricing-h">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-14 md:py-20">
          <div className="text-center">
            <h2 id="pricing-h" className="font-display text-2xl font-extrabold tracking-tight md:text-3xl">Simple pricing</h2>
            <p className="mt-2 text-muted">Start free. Upgrade when DEARK AI is winning you jobs. <Link href="/pricing" className="font-semibold text-brand">Compare plans →</Link></p>
          </div>
          <PricingCards />
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted">
          <Logo height={24} /><span><Link href="/pricing" className="hover:text-brand">Pricing</Link> · © {new Date().getFullYear()} DEARK AI</span>
        </div>
      </footer>
    </div>
  );
}
