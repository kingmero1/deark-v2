"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect, useState } from "react";
import { isStaleDeploy, reloadOnce } from "@/lib/stale-deploy";

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const [reloading, setReloading] = useState(false);
  useEffect(() => {
    if (isStaleDeploy(error) && reloadOnce()) { setReloading(true); return; } // eslint-disable-line react-hooks/set-state-in-effect
    Sentry.captureException(error);
  }, [error]);
  const btn = { marginTop: 12, minHeight: 44, padding: "0 20px", border: 0, borderRadius: 12, fontWeight: 600, cursor: "pointer" } as const;
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, background: "#eef2f8", color: "#12131a" }}>
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24 }}>{reloading ? "Updating DEARK AI…" : "Something went wrong"}</h1>
          <p style={{ color: "#5b6070" }}>{reloading ? "A newer version was released. Reloading — your work is saved." : "Your work is saved. Try again, or reload the page."}</p>
          {!reloading && (
            <>
              <button onClick={() => retry()} style={{ ...btn, background: "#0066e6", color: "#fff" }}>Try again</button>{" "}
              <button onClick={() => window.location.reload()} style={{ ...btn, background: "#fff", color: "#12131a", border: "1px solid #d0d5dd" }}>Reload page</button>
              <p style={{ color: "#5b6070", fontSize: 13 }}>Reference: {error.digest ?? (error.message || error.name).slice(0, 160)}</p>
            </>
          )}
        </div>
      </body>
    </html>
  );
}
