"use client";
import { useActionState } from "react";
import { Logo } from "@/components/logo";
import { setNewPassword, type AuthState } from "../login/actions";

export default function ResetPasswordPage() {
  const [state, action, pending] = useActionState<AuthState, FormData>(setNewPassword, {});
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center"><Logo height={40} /></div>
        <form action={action} className="card flex flex-col gap-4 p-6 md:p-7">
          <h1 className="font-display text-2xl font-extrabold">Choose a new password</h1>
          <label className="label">New password<input name="password" type="password" minLength={8} className="input" autoComplete="new-password" required /></label>
          <label className="label">Repeat it<input name="confirm" type="password" minLength={8} className="input" autoComplete="new-password" required /></label>
          {state.error && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
          <button className="btn-primary" disabled={pending}>{pending ? "Saving…" : "Save password"}</button>
        </form>
      </div>
    </main>
  );
}
