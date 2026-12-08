"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type Outline = { id: string; heading: string }[];
type State = { outline: Outline; done: number; progress: number; message: string; startedAt: number | null };

/**
 * Live view while a draft is written: animated progress, the current step, the planned
 * sections ticking off, and placeholder lines where text will appear. Refreshes the page as
 * sections arrive so they show up for reading.
 */
export function DraftProgress({ docId }: { docId: string }) {
  const router = useRouter();
  const [s, setS] = useState<State>({ outline: [], done: 0, progress: 3, message: "Getting started", startedAt: null });
  const last = useRef(-1);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const supabase = supabaseBrowser();
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const [{ data: doc }, { data: job }] = await Promise.all([
        supabase.from("documents").select("status, content").eq("id", docId).single(),
        supabase.from("ai_jobs").select("progress, message, created_at").eq("document_id", docId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      const content = (doc?.content ?? {}) as { outline?: Outline; sections?: unknown[] };
      const done = content.sections?.length ?? 0;
      setS({
        outline: content.outline ?? [],
        done,
        progress: Math.max(3, Math.min(99, job?.progress ?? 3)),
        message: job?.message || "Getting started",
        startedAt: job?.created_at ? Date.parse(job.created_at) : null,
      });
      if (done !== last.current || doc?.status !== "generating") { last.current = done; router.refresh(); }
      if (doc?.status === "generating") timer = setTimeout(tick, 2000);
    };
    tick();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearTimeout(timer); clearInterval(clock); };
  }, [docId, router]);

  const total = s.outline.length;
  const current = total ? s.outline[Math.min(s.done, total - 1)] : null;
  const step = !total ? "Planning the outline for this job" : s.done >= total ? "Checking facts and figures" : `Writing “${current?.heading}”`;
  const secs = s.startedAt ? Math.max(0, Math.round((now - s.startedAt) / 1000)) : 0;

  return (
    <section role="status" aria-live="polite" aria-label="Draft progress" className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-5 pt-5">
        <span aria-hidden="true" className="relative flex h-9 w-9 flex-none items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-brand/20 motion-reduce:animate-none" />
          <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-brand-soft border-t-brand motion-reduce:animate-none" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">{step}</p>
          <p className="text-sm text-muted">
            {total ? `${Math.min(s.done, total)} of ${total} sections done` : "Choosing the sections this client and job need"}
            {secs > 0 && ` · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`} · You can leave this page; it keeps going.
          </p>
        </div>
      </div>

      <div className="mx-5 mt-4 h-2 overflow-hidden rounded-full bg-line-2" aria-hidden="true">
        <div className="progress-stripes h-full rounded-full bg-brand transition-[width] duration-700 ease-out" style={{ width: `${total ? Math.max(s.progress, ((s.done + 0.3) / total) * 100) : s.progress}%` }} />
      </div>

      {total > 0 && (
        <ol className="mt-4 flex flex-col gap-1 px-5" aria-label="Sections">
          {s.outline.map((o, i) => {
            const state = i < s.done ? "done" : i === s.done ? "now" : "todo";
            return (
              <li key={o.id} className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[15px] ${state === "now" ? "bg-brand-soft font-semibold text-brand-ink" : state === "done" ? "text-ink" : "text-muted"}`} style={{ animation: `rise .35s ease-out ${i * 40}ms both` }}>
                {state === "done" ? (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="flex-none text-money" aria-label="Done"><path d="M20 6 9 17l-5-5" /></svg>
                ) : state === "now" ? (
                  <span className="h-[18px] w-[18px] flex-none animate-spin rounded-full border-2 border-brand/30 border-t-brand motion-reduce:animate-none" aria-label="Writing" />
                ) : (
                  <span className="h-[18px] w-[18px] flex-none rounded-full border-2 border-line" aria-hidden="true" />
                )}
                <span className="min-w-0 truncate">{o.heading}</span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="mt-4 flex flex-col gap-2.5 border-t border-line-2 px-5 py-5" aria-hidden="true">
        {[92, 100, 84, 96, 70].map((w, i) => (
          <span key={i} className="shimmer h-3.5 rounded-full" style={{ width: `${w}%`, animationDelay: `${i * 120}ms` }} />
        ))}
      </div>
    </section>
  );
}
