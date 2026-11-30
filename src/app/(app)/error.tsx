"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <div className="mx-auto flex max-w-lg flex-col items-start gap-3 py-16">
      <h1 className="page-title">Something went wrong</h1>
      <p className="text-muted">We&apos;ve been notified. Nothing you entered was lost — try again in a moment.</p>
      {error.digest && <p className="text-sm text-muted">Reference: {error.digest}</p>}
      <button onClick={reset} className="btn-primary">Try again</button>
    </div>
  );
}
