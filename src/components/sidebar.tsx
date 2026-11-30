"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "./logo";

const NAV = [
  ["/dashboard", "Dashboard"], ["/documents", "Documents"], ["/tenders", "Bids & tenders"], ["/pipeline", "Clients & deals"],
  ["/catalog", "Products & prices"], ["/profile", "Business profile"], ["/settings", "Brand & settings"],
] as const;

export function Sidebar({ workspace, workspaces, credits }: {
  workspace: { id: string; name: string }; workspaces: { id: string; name: string }[]; credits: { used: number; total: number; plan: string };
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setOpen(false); }
  const pct = Math.min(100, Math.round((credits.used / Math.max(credits.total, 1)) * 100));
  return (
    <nav aria-label="Main" className="sticky top-0 z-20 flex w-full flex-col gap-4 border-b border-line bg-white px-4 py-3 md:h-screen md:w-[260px] md:gap-5 md:border-b-0 md:border-r md:py-6">
      <div className="flex items-center justify-between px-1 md:px-2">
        <Logo />
        <button type="button" className="flex h-11 w-11 items-center justify-center rounded-xl border border-line md:hidden" aria-expanded={open} aria-controls="main-menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((o) => !o)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">{open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}</svg>
        </button>
      </div>
      <div id="main-menu" className={`${open ? "flex" : "hidden"} max-h-[calc(100vh-72px)] flex-col gap-4 overflow-y-auto pb-2 md:flex md:max-h-none md:flex-1 md:gap-5 md:overflow-visible md:pb-0`}>
      <form action="/api/workspace" method="post" className="flex flex-col gap-1 rounded-xl border border-line bg-canvas px-3 py-2">
        <label htmlFor="ws-switch" className="text-xs text-muted">Workspace</label>
        {workspaces.length > 1 ? (
          <select id="ws-switch" name="ws" defaultValue={workspace.id} className="bg-transparent font-semibold outline-none" onChange={(e) => e.currentTarget.form?.requestSubmit()}>
            {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        ) : <span id="ws-switch" className="font-semibold">{workspace.name}</span>}
      </form>
      <Link href="/documents/new" className="btn-primary">+ New document</Link>
      <div className="flex flex-col gap-1">
        {NAV.map(([href, label]) => {
          const on = path === href || (href !== "/dashboard" && path.startsWith(href));
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-[10px] px-3 text-[15px] md:text-base ${on ? "bg-brand-soft font-semibold text-brand-ink" : "font-medium text-ink-2 hover:bg-canvas"}`}>
              {label}
            </Link>
          );
        })}
      </div>
      <div className="mt-auto flex flex-col gap-2 rounded-2xl border border-line bg-[#fbfbfe] p-3.5">
        <div className="text-sm font-semibold">AI credits this month</div>
        <div className="h-2 rounded-full bg-[#e9ebf2]"><div className="h-2 rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
        <div className="text-[13px] text-muted">{credits.used} of {credits.total} used · {credits.plan} plan</div>
      </div>
      </div>
    </nav>
  );
}
