"use client";
import { useActionState } from "react";
import { sendDocument } from "@/app/(app)/documents/actions";

export function SendPanel({ docId, defaultTo, defaultMessage, gaps, blockers = [] }: { docId: string; defaultTo: string; defaultMessage: string; gaps: number; blockers?: string[] }) {
  const [state, action, pending] = useActionState<{ error?: string; ok?: boolean }, FormData>(sendDocument.bind(null, docId), {});
  return (
    <form action={action} className="card flex flex-col gap-3 p-5" aria-labelledby="send-h">
      <h2 id="send-h" className="font-display text-lg font-bold">Send to client</h2>
      <label className="label">To<input name="to" type="email" defaultValue={defaultTo} className="input" required /></label>
      <label className="label">Message<textarea name="message" rows={5} defaultValue={defaultMessage} className="textarea" /></label>
      {blockers.length > 0 && (
        <div className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">
          <strong>Not ready to send:</strong>
          <ul className="mt-1 list-disc pl-5">{blockers.map((b, i) => <li key={i}>{b}</li>)}</ul>
          <label className="mt-2 flex items-start gap-2 text-ink"><input type="checkbox" name="override" className="mt-0.5 h-5 w-5" />I&apos;ve checked these and take responsibility for sending anyway</label>
        </div>
      )}
      {gaps > 0 && <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="waive" className="mt-0.5 h-5 w-5" />Send even though {gaps} [needs info] gap{gaps === 1 ? " is" : "s are"} unfilled</label>}
      {state.error && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{state.error}</p>}
      {state.ok && <p role="status" className="rounded-xl bg-money-soft px-3 py-2 text-sm text-money-ink">Sent. You&apos;ll see it in the client&apos;s activity when they open it.</p>}
      <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send"}</button>
      <p className="hint">The client gets a private link where they can read, download and accept.</p>
    </form>
  );
}
