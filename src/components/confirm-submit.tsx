"use client";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

/**
 * A destructive submit button that asks first. Put it inside a <form action={…}>.
 * First click shows "Are you sure?" with Cancel and the real submit button.
 */
export function ConfirmSubmit({ label, question, confirmLabel, className = "text-sm font-semibold text-muted hover:text-bad" }: { label: string; question: string; confirmLabel?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const { pending } = useFormStatus();
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) yes.current?.focus(); }, [open]);

  if (!open) return <button type="button" className={className} onClick={() => setOpen(true)}>{label}</button>;
  return (
    <span role="alertdialog" aria-label={question} className="inline-flex flex-wrap items-center gap-2 rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad"
      onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}>
      <span className="font-semibold">{question}</span>
      <button type="button" className="btn-secondary btn-sm" onClick={() => setOpen(false)} disabled={pending}>Cancel</button>
      <button ref={yes} type="submit" className="btn btn-sm bg-bad text-white hover:opacity-90" disabled={pending}>{pending ? "Deleting…" : confirmLabel ?? label}</button>
    </span>
  );
}
