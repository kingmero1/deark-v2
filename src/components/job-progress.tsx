"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

type Job = { status: string; progress: number; message: string | null; error: string | null };

/** Polls an ai_jobs row until it finishes. */
export function JobProgress({ jobId, onDone, compact }: { jobId: string; onDone?: () => void; compact?: boolean }) {
  const [job, setJob] = useState<Job | null>(null);
  const done = useRef(false);
  const cb = useRef(onDone);
  useEffect(() => { cb.current = onDone; }, [onDone]);
  useEffect(() => {
    const supabase = supabaseBrowser();
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const { data } = await supabase.from("ai_jobs").select("status, progress, message, error").eq("id", jobId).single();
      if (data) setJob(data);
      if (data && (data.status === "done" || data.status === "failed")) {
        if (!done.current) { done.current = true; cb.current?.(); }
        return;
      }
      timer = setTimeout(tick, 1500);
    };
    tick();
    return () => clearTimeout(timer);
  }, [jobId]);

  if (!job) return null;
  const failed = job.status === "failed";
  return (
    <div role="status" className={`flex flex-col gap-2 rounded-xl border px-4 py-3 ${failed ? "border-[#f5c2c2] bg-bad-soft" : "border-line bg-white"} ${compact ? "text-sm" : ""}`}>
      <div className="flex justify-between gap-3 text-[15px]">
        <span className="font-semibold">{failed ? "Something went wrong" : job.status === "done" ? "Done" : job.message ?? "Working…"}</span>
        <span className="tabular-nums text-muted">{job.progress}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-[#e9ebf2]"><div className={`h-1.5 rounded-full ${failed ? "bg-bad" : "bg-brand"} transition-all`} style={{ width: `${job.progress}%` }} /></div>
      {failed && <p className="text-sm text-bad">{job.error?.slice(0, 240)}. Nothing you entered was lost — try again in a moment.</p>}
    </div>
  );
}
