"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect, useState } from "react";
import { isStaleDeploy, reloadOnce } from "@/lib/stale-deploy";

export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const stale = isStaleDeploy(error);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (stale && reloadOnce()) { setReloading(true); return; } // eslint-disable-line react-hooks/set-state-in-effect
    Sentry.captureException(error);
    console.error(error);
  }, [error, stale]);

  const ref = error.digest ?? `${(error.name || "Error").slice(0, 30)} · ${new Date().toISOString().slice(0, 16).replace("T", " ")}`;

  if (reloading) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-start gap-3 py-16" role="status">
        <h1 className="page-title">Updating DEARK AI…</h1>
        <p className="text-muted">A newer version was released while this page was open. Reloading now — your work is saved.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-lg flex-col items-start gap-3 py-16">
      <h1 className="page-title">Something went wrong</h1>
      <p className="text-muted">
        {stale ? "This page is out of date after an update. Reload it to continue — your work is saved." : "Nothing you entered was lost. Try again, or reload the page."}
      </p>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => retry()} className="btn-primary">Try again</button>
        <button onClick={() => window.location.reload()} className="btn-secondary">Reload page</button>
      </div>
      <details className="text-sm text-muted">
        <summary className="cursor-pointer">Details for support</summary>
        <p className="mt-1 break-words">Reference: {ref}</p>
        {!error.digest && error.message && <p className="mt-1 break-words">{error.message.slice(0, 240)}</p>}
      </details>
    </div>
  );
}
