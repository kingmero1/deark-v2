"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "./logo";
import { signOut } from "@/app/login/actions";

const NAV = [
  ["/dashboard", "Home", "M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10"],
  ["/documents", "Documents", "M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9zM14 3v6h6M8 13h8M8 17h5"],
  ["/research", "Research", "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.35-4.35M8 11h6M11 8v6"],
  ["/tenders", "Bids & tenders", "M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6"],
  ["/pipeline", "Clients & deals", "M16 20v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2M9 10a4 4 0 100-8 4 4 0 000 8zM22 20v-2a4 4 0 00-3-3.87M16 2.13a4 4 0 010 7.75"],
  ["/catalog", "Products & prices", "M20.6 13.4l-7.2 7.2a2 2 0 01-2.8 0L3 13V3h10l7.6 7.6a2 2 0 010 2.8zM7.5 7.5h.01"],
  ["/profile", "Business profile", "M3 21V7l9-4 9 4v14M9 21v-4h6v4M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"],
  ["/settings", "Brand & settings", "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"],
] as const;

export function Sidebar({ workspace, workspaces, credits, user }: {
  workspace: { id: string; name: string }; workspaces: { id: string; name: string }[];
  credits: { used: number; total: number; plan: string; once?: boolean; trialDays?: number | null }; user: { name: string | null; email: string; admin?: boolean };
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setOpen(false); }
  const pct = Math.min(100, Math.round((credits.used / Math.max(credits.total, 1)) * 100));
  const initials = (user.name || user.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");

  return (
    <nav aria-label="Main" className="sticky top-0 z-20 flex w-full flex-col gap-4 bg-brand-ink px-4 py-3 text-white md:h-screen md:w-[264px] md:gap-5 md:py-6">
      <div className="flex items-center justify-between px-1 md:px-2">
        <Link href="/dashboard" aria-label="Dashboard"><Logo white /></Link>
        <button type="button" className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/20 md:hidden" aria-expanded={open} aria-controls="main-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((o) => !o)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
        </button>
      </div>

      <div id="main-menu" className={`${open ? "flex" : "hidden"} max-h-[calc(100vh-72px)] flex-col gap-4 overflow-y-auto pb-2 md:flex md:max-h-none md:flex-1 md:gap-5 md:overflow-y-auto md:pb-0`}>
        <form action="/api/workspace" method="post" className="flex flex-col gap-0.5 rounded-xl bg-white/[0.07] px-3 py-2">
          <label htmlFor="ws-switch" className="text-xs text-white/60">Workspace</label>
          {workspaces.length > 1 ? (
            <select id="ws-switch" name="ws" defaultValue={workspace.id} className="bg-transparent font-semibold text-white outline-none [&>option]:text-ink" onChange={(e) => e.currentTarget.form?.requestSubmit()}>
              {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          ) : <span id="ws-switch" className="font-semibold">{workspace.name}</span>}
        </form>

        <Link href="/documents/new" className="btn bg-brand text-white hover:bg-[#0a74ff]">+ New document</Link>

        <div className="flex flex-col gap-0.5">
          {NAV.map(([href, label, icon]) => {
            const on = path === href || (href !== "/dashboard" && path.startsWith(href));
            return (
              <Link key={href} href={href} aria-current={on ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] ${on ? "bg-white/[0.12] font-semibold text-white" : "font-medium text-white/75 hover:bg-white/[0.06] hover:text-white"}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
                {label}
              </Link>
            );
          })}
        </div>

        <div className="mt-auto flex flex-col gap-3">
          <div className="flex flex-col gap-2 rounded-2xl bg-white/[0.07] p-3.5">
            <div className="text-sm font-semibold">{credits.once ? "Free credits" : "Credits this month"}</div>
            <div className="h-1.5 rounded-full bg-white/15"><div className="h-1.5 rounded-full bg-[#4da3ff]" style={{ width: `${pct}%` }} /></div>
            <div className="text-[13px] text-white/65">{credits.used} of {credits.total} used · {credits.trialDays ? `${credits.plan} trial` : `${credits.plan} plan`}</div>
            {credits.trialDays ? <div className={`text-[13px] font-semibold ${credits.trialDays <= 5 ? "text-[#fdba74]" : "text-white/85"}`}>{credits.trialDays} day{credits.trialDays === 1 ? "" : "s"} left in your trial</div> : null}
            <Link href="/settings/plan" className="text-[13px] font-semibold text-[#7fbcff] hover:text-white">{credits.plan === "Enterprise" ? "View plan" : "Upgrade plan"} →</Link>
            {user.admin && <Link href="/admin/billing" className="mt-1 block text-[13px] font-semibold text-white/60 hover:text-white">Payments report →</Link>}
          </div>
          <div className="flex flex-col gap-2 rounded-2xl border border-white/10 p-3">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-brand text-sm font-bold" aria-hidden="true">{initials}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{user.name || "Your account"}</span>
                <span className="truncate text-xs text-white/60">{user.email}</span>
              </span>
            </div>
            <form action={signOut}>
              <button className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/15 text-sm font-semibold text-white/85 hover:bg-white/10 hover:text-white">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" /></svg>
                Sign out
              </button>
            </form>
          </div>
        </div>
      </div>
    </nav>
  );
}
