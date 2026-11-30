"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { registerUpload } from "@/app/(app)/files-actions";
import { JobProgress } from "./job-progress";

const ACCEPT = { facts: ".pdf,.docx,.txt", requirements: ".pdf,.docx,.txt", boq: ".xlsx" } as const;

export function Uploader({ workspaceId, purpose, documentId, title, body, button = "Upload files" }: {
  workspaceId: string; purpose: "facts" | "requirements" | "boq"; documentId?: string; title: string; body: string; button?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<string[]>([]);
  const router = useRouter();

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setError(null);
    const supabase = supabaseBrowser();
    for (const f of Array.from(files)) {
      if (f.size > 25 * 1024 * 1024) { setError(`${f.name} is over 25 MB`); continue; }
      const safe = f.name.replace(/[^\w.\-]+/g, "_");
      const path = `${workspaceId}/uploads/${crypto.randomUUID()}-${safe}`;
      const { error: upErr } = await supabase.storage.from("files").upload(path, f, { contentType: f.type || undefined });
      if (upErr) { setError(upErr.message); continue; }
      const r = await registerUpload({ path, name: f.name, mime: f.type, size: f.size, purpose, documentId });
      if (!r.ok) setError(r.error); else setJobs((j) => [...j, r.jobId]);
    }
    setBusy(false);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border-2 border-dashed border-[#b3d1fb] bg-[#f7faff] p-5">
        <div className="min-w-[240px] flex-1">
          <div className="text-[17px] font-bold">{title}</div>
          <div className="text-[15px] text-muted">{body}</div>
        </div>
        <input ref={input} type="file" multiple accept={ACCEPT[purpose]} className="sr-only" id={`up-${purpose}`} onChange={(e) => onFiles(e.target.files)} />
        <label htmlFor={`up-${purpose}`} className={`btn-primary cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>{busy ? "Uploading…" : button}</label>
      </div>
      {error && <p role="alert" className="rounded-xl bg-bad-soft px-3 py-2 text-sm text-bad">{error}</p>}
      {jobs.map((id) => <JobProgress key={id} jobId={id} onDone={() => router.refresh()} />)}
    </div>
  );
}
