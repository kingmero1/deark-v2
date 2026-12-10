"use client";
import Link from "next/link";
import { use, useActionState } from "react";
import { Logo } from "@/components/logo";
import { requestPasswordReset, type AuthState } from "../actions";

export default function ForgotPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(requestPasswordReset, {});
  const { expired } = use(searchParams);
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo height={40} /></div>
        <form action={action} className="card flex flex-col gap-4 p-6 md:p-7">
          <h1 className="font-display text-2xl font-extrabold">Reset your password</h1>
          <p className="text-muted">Enter your email and we&apos;ll send you a link to choose a new password.</p>
          {expired && !state.message && <p role="alert" className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">That reset link has expired or was already used. Enter your email to get a new one, and use the newest email.</p>}
          <label className="label">Email<input name="email" type="email" className="input" autoComplete="email" required /></label>
          {state.message && <p role="status" className="rounded-xl bg-money-soft px-3 py-2 text-sm text-money-ink">{state.message}</p>}
          <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send reset link"}</button>
          <Link href="/login" className="text-center text-sm font-semibold text-brand">Back to sign in</Link>
        </form>
      </div>
    </main>
  );
}
