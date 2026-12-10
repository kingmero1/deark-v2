import { LEGAL_LINKS } from "@/lib/legal";
import { Logo } from "@/components/logo";
import { AuthForm } from "./auth-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; next?: string }> }) {
  const { mode, next } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo height={40} /></div>
        <div className="card p-6 md:p-7"><AuthForm mode={mode === "signup" ? "signup" : "signin"} next={next ?? "/dashboard"} /></div>
        <nav aria-label="Legal and support" className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-muted">
          {LEGAL_LINKS.map((l) => <a key={l.href} href={l.href} className="hover:text-brand">{l.label}</a>)}
        </nav>
      </div>
    </main>
  );
}
