"use client";
import { useEffect, useState } from "react";
import { Logo } from "@/components/logo";

/**
 * Email links land here. The sign-in tokens are in the #fragment, which only the browser can read:
 * hand them to the server to set the session cookies, then carry on to the page the link was for.
 */
export default function FinishSignIn() {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const url = new URL(location.href);
    const nextParam = url.searchParams.get("next") ?? "/dashboard";
    const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/dashboard";
    // A code-flow link (older emails) goes to the code handler.
    const code = url.searchParams.get("code");
    if (code) { location.replace(`/auth/callback?code=${encodeURIComponent(code)}&next=${encodeURIComponent(next)}`); return; }
    const hash = new URLSearchParams(location.hash.slice(1));
    const access_token = hash.get("access_token"), refresh_token = hash.get("refresh_token");
    if (!access_token || !refresh_token || hash.get("error")) {
      location.replace(next.startsWith("/reset-password") ? "/login/forgot?expired=1" : "/login?expired=1");
      return;
    }
    fetch("/auth/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ access_token, refresh_token }) })
      .then((r) => { if (r.ok) location.replace(next); else setFailed(true); })
      .catch(() => setFailed(true));
  }, []);
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo height={40} />
      {failed
        ? <p role="alert" className="max-w-sm text-muted">That link didn&apos;t work. <a href="/login/forgot" className="font-semibold text-brand">Ask for a new one</a> or <a href="/login" className="font-semibold text-brand">sign in</a>.</p>
        : <p role="status" className="text-muted">Signing you in…</p>}
    </main>
  );
}
