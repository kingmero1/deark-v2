import Link from "next/link";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";

export default async function Home() {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  if (data.user) redirect("/dashboard");
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-6 py-8">
      <header className="flex items-center justify-between"><Logo height={36} /><Link href="/login" className="btn-secondary">Sign in</Link></header>
      <section className="my-auto max-w-2xl py-12 sm:py-20">
        <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-brand">For small businesses, contractors and consultancies</p>
        <h1 className="font-display text-[32px] font-extrabold leading-tight tracking-tight sm:text-5xl">Proposals, quotes, financials and tenders — written from your real business facts.</h1>
        <p className="mt-4 text-base leading-relaxed text-muted sm:mt-5 sm:text-lg">Set up your business profile once. Every draft draws only on facts you have confirmed, and anything missing is flagged instead of made up.</p>
        <div className="mt-8 flex gap-3"><Link href="/login?mode=signup" className="btn-primary">Create an account</Link><Link href="/login" className="btn-secondary">Sign in</Link></div>
      </section>
    </main>
  );
}
