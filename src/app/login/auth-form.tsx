"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signIn, signUp, type AuthState } from "./actions";
import { LEGAL_LINKS } from "@/lib/legal";

export function AuthForm({ mode, next }: { mode: "signin" | "signup"; next: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "signup" ? signUp : signIn, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <h1 className="font-display text-xl font-extrabold md:text-2xl">{mode === "signup" ? "Create your account" : "Sign in"}</h1>
      <input type="hidden" name="next" value={next} />
      {mode === "signup" && (
        <label className="label">Your name<input name="name" className="input" autoComplete="name" required /></label>
      )}
      <label className="label">Email<input name="email" type="email" className="input" autoComplete="email" required /></label>
      <label className="label">
        <span className="flex items-baseline justify-between">Password{mode === "signin" && <Link href="/login/forgot" className="text-sm font-semibold text-brand">Forgot password?</Link>}</span>
        <input name="password" type="password" className="input" minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} required />
      </label>
      {state.error && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      {state.message && <p className="rounded-xl bg-money-soft px-3 py-2 text-sm text-money-ink">{state.message}</p>}
      {mode === "signup" && (
        <div className="rounded-xl border border-line bg-canvas px-4 py-3 text-sm leading-relaxed text-muted">
          <p><strong className="text-ink">Free trial, cancel any time.</strong> No charge without a reminder email first; cancel in one click from Settings → Plan.</p>
          <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            {LEGAL_LINKS.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noopener" className="font-semibold text-brand hover:underline">{l.label}</a>)}
          </p>
        </div>
      )}
      {mode === "signup" && (
        <label className="flex items-start gap-2.5 text-sm leading-snug text-ink">
          <input type="checkbox" name="accept" required className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-brand)]" />
          <span>I agree to the <a href="/terms" target="_blank" rel="noopener" className="font-semibold text-brand hover:underline">Terms of service</a> and <a href="/privacy" target="_blank" rel="noopener" className="font-semibold text-brand hover:underline">Privacy policy</a>.</span>
        </label>
      )}
      <button className="btn-primary" disabled={pending}>{pending ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</button>
      <p className="text-center text-sm text-muted">
        {mode === "signup" ? <>Already have an account? <Link className="font-semibold text-brand" href="/login">Sign in</Link></>
          : <>New to DEARK AI? <Link className="font-semibold text-brand" href="/login?mode=signup">Create an account</Link></>}
      </p>
    </form>
  );
}
