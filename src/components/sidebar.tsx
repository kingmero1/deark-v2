"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./logo";

const NAV = [
  ["/dashboard", "Dashboard"], ["/documents", "Documents"], ["/tenders", "Bids & tenders"], ["/pipeline", "Clients & deals"],
  ["/catalog", "Products & prices"], ["/profile", "Business profile"], ["/settings", "Brand & settings"],
] as const;

export function Sidebar({ workspace, workspaces, credits }: {
  workspace: { id: string; name: string }; workspaces: { id: string; name: string }[]; credits: { used: number; total: number; plan: string };
}) {
  const path = usePathname();
  const pct = Math.min(100, Math.round((credits.used / Math.max(credits.total, 1)) * 100));
  return (
    <nav aria-label="Main" className="flex w-full flex-col gap-5 border-b border-line bg-white px-4 py-6 md:sticky md:top-0 md:h-screen md:w-[260px] md:border-b-0 md:border-r">
      <div className="px-2"><Logo /></div>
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
              className={`flex min-h-11 items-center rounded-[10px] px-3 ${on ? "bg-brand-soft font-semibold text-brand-ink" : "font-medium text-ink-2 hover:bg-canvas"}`}>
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
    </nav>
  );
}
