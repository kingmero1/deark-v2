import { LEGAL_LINKS } from "@/lib/legal";
import { Logo } from "@/components/logo";
import { AuthForm } from "./auth-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; next?: string; expired?: string }> }) {
  const { mode, next, expired } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo height={40} /></div>
        {expired && <p role="alert" className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">That email link has expired or was already used. Sign in, or ask for a new link.</p>}
        <div className="card p-6 md:p-7"><AuthForm mode={mode === "signup" ? "signup" : "signin"} next={next ?? "/dashboard"} /></div>
        <nav aria-label="Legal and support" className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-muted">
          {LEGAL_LINKS.map((l) => <a key={l.href} href={l.href} className="hover:text-brand">{l.label}</a>)}
        </nav>
      </div>
    </main>
  );
}
