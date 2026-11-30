"use client";
import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, background: "#eef2f8", color: "#12131a" }}>
        <div style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
          <p style={{ color: "#5b6070" }}>We&apos;ve been notified. Your work is saved — try again in a moment.</p>
          {error.digest && <p style={{ color: "#5b6070", fontSize: 13 }}>Reference: {error.digest}</p>}
          <button onClick={reset} style={{ marginTop: 12, minHeight: 44, padding: "0 20px", border: 0, borderRadius: 12, background: "#0066e6", color: "#fff", fontWeight: 600, cursor: "pointer" }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
