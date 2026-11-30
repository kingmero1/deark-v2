import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";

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
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/brand/hero-bg.svg')] bg-cover bg-right opacity-25 lg:opacity-100" />
        <div className="relative mx-auto flex max-w-6xl flex-col px-5 pb-16 pt-6 md:pb-24">
          <header className="flex items-center justify-between">
            <Logo white height={34} />
            <Link href="/login" className="btn border border-white/30 text-white hover:bg-white/10">Sign in</Link>
          </header>

          <div className="mt-14 grid items-center gap-12 md:mt-20 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <h1 className="font-display text-[44px] font-extrabold leading-[1.02] tracking-tight sm:text-[64px]">
                Win more work<span className="text-[#4da3ff]">.</span>
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/80 sm:text-xl">
                Proposals, quotes, plans and tenders — drafted by AI from your own facts. Nothing made up.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/login?mode=signup" className="btn bg-brand px-6 text-white hover:bg-[#0a74ff]">Start free</Link>
                <Link href="/login" className="btn border border-white/30 px-6 text-white hover:bg-white/10">Sign in</Link>
              </div>
              <ul className="mt-8 flex flex-wrap gap-2 text-sm text-white/80" aria-label="What you can create">
                {["Proposals", "Quotes & invoices", "Financial projections", "Business plans", "Pitch decks", "Bids & tenders"].map((t) => (
                  <li key={t} className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5">{t}</li>
                ))}
              </ul>
            </div>

            {/* Product glimpse: a tender's technical envelope with compliance, a source note and a flagged gap */}
            <div aria-hidden="true" className="hidden rotate-[1.5deg] rounded-2xl bg-white p-6 text-ink shadow-[0_30px_80px_rgba(0,0,0,.35)] lg:block">
              <div className="mb-4 flex items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-widest text-brand">Tender · Technical envelope</span>
                <span className="pill bg-money-soft text-money-ink">41 of 46 requirements met</span>
              </div>
              <div className="font-serif text-[22px] font-bold leading-snug">Methodology for pipeline inspection and repair, Delta field — 3 years</div>
              <p className="mt-3 font-serif leading-relaxed text-ink-2">
                A six-person crew supports each in-line inspection run, followed by clamp and sleeve repairs on every defect flagged. Our safety record for the last three years: <mark className="needs-info">[needs info: LTI figures]</mark>.
              </p>
              <div className="mt-4 rounded-xl bg-canvas p-3 text-sm text-muted">Source: “Rehabilitated 40 km of pipeline coating for an operator, 2024” — your profile</div>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-brand-ink px-4 py-3 text-white">
                <span className="text-sm text-white/75">Envelope check</span><span className="text-sm font-semibold text-[#6ee7b7]">✓ No prices in technical envelope</span>
              </div>
            </div>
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

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted">
          <Logo height={24} /><span>© {new Date().getFullYear()} DEARK AI</span>
        </div>
      </footer>
    </div>
  );
}
