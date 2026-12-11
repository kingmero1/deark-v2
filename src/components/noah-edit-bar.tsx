"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { keepEdit, noahEdit, undoEdit, type EditResult } from "@/app/(app)/documents/noah-actions";
import { startRecording } from "./voice";

type Done = Extract<EditResult, { ok: true }>;

const SUGGESTIONS: Record<string, string[]> = {
  priced: ["Give a 5% discount", "Make it valid for 30 days", "Add delivery DAP to the client's site", "Remove the last line"],
  text: ["Make the executive summary shorter", "Make it more formal", "Add a section on our safety record", "Move pricing to the end"],
  tender: ["Strengthen the method statement", "Make the summary shorter", "Add a section on local content"],
};
const WORKING = ["Reading your request…", "Planning the change…", "Writing it from your facts…", "Checking every figure…"];

/** "Ask Noah to change this": typed or spoken edits to the open document, applied at once with Keep / Undo. */
export function NoahEditBar({ docId, kind }: { docId: string; kind: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [result, setResult] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [voice, setVoice] = useState<"idle" | "recording" | "transcribing">("idle");
  const rec = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null);
  const priced = kind === "quote" || kind === "invoice";
  const suggestions = priced ? SUGGESTIONS.priced : kind === "tender" ? SUGGESTIONS.tender : kind === "commercial_proposal" ? [...SUGGESTIONS.priced.slice(0, 2), ...SUGGESTIONS.text.slice(0, 2)] : SUGGESTIONS.text;

  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setStage((s) => Math.min(s + 1, WORKING.length - 1)), 2600);
    return () => clearInterval(id);
  }, [busy]);

  // After the page refreshes, point at what changed.
  useEffect(() => {
    if (!result?.sectionIds.length) return;
    const t = setTimeout(() => {
      const els = result.sectionIds.map((id) => document.getElementById(`sec-${id}`)).filter(Boolean) as HTMLElement[];
      els[0]?.scrollIntoView({ behavior: "smooth", block: "start" });
      els.forEach((el) => el.classList.add("noah-changed"));
    }, 400);
    return () => clearTimeout(t);
  }, [result]);
  const clearMarks = () => document.querySelectorAll(".noah-changed").forEach((el) => el.classList.remove("noah-changed"));

  const send = async (value = text) => {
    const q = value.trim();
    if (q.length < 3 || busy) return;
    setBusy(true); setStage(0); setError(null); setResult(null); clearMarks();
    try {
      const r = await noahEdit(docId, q);
      if (!r.ok) setError(r.error);
      else { setResult(r); if (r.changes.length) setText(""); router.refresh(); }
    } catch {
      setError("Something went wrong. Nothing was changed — please try again.");
    } finally { setBusy(false); }
  };

  const keep = async () => { if (result?.editId) await keepEdit(result.editId); clearMarks(); setResult(null); };
  const undo = async () => {
    if (!result?.editId) return;
    setUndoing(true);
    const r = await undoEdit(result.editId);
    setUndoing(false);
    if (!r.ok) { setError(r.error); return; }
    clearMarks(); setResult(null); router.refresh();
  };

  const mic = async () => {
    if (voice === "recording" && rec.current) {
      const r = rec.current; rec.current = null; setVoice("transcribing");
      try {
        const wav = await r.stop();
        const res = await fetch("/api/transcribe", { method: "POST", headers: { "content-type": "audio/wav" }, body: wav });
        const data = (await res.json()) as { text?: string; error?: string };
        if (data.text) { setText(data.text); await send(data.text); } else setError(data.error ?? "Couldn't hear that. Try again or type it.");
      } catch { setError("Couldn't hear that. Try again or type it."); }
      finally { setVoice("idle"); }
      return;
    }
    try { rec.current = await startRecording(); setVoice("recording"); setError(null); }
    catch { setError("Allow the microphone to speak to Noah, or type instead."); }
  };

  return (
    <section aria-label="Ask Noah to change this document" className="card overflow-hidden border-[#b3d1fb]">
      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex items-center gap-2 p-2.5 pl-4">
        <span aria-hidden="true" className="grid h-8 w-8 flex-none place-items-center rounded-full bg-brand text-sm font-bold text-white">N</span>
        <label className="sr-only" htmlFor={`noah-${docId}`}>Ask Noah to change this document</label>
        <input id={`noah-${docId}`} value={text} onChange={(e) => setText(e.target.value)} disabled={busy || voice !== "idle"} maxLength={1500}
          placeholder={voice === "recording" ? "Listening… tap the mic again when you're done" : voice === "transcribing" ? "Writing down what you said…" : (priced ? "Ask Noah to change this — e.g. “give a 5% discount”" : "Ask Noah to change this — e.g. “make the summary shorter”")}
          className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-muted max-sm:placeholder:text-[13px]" />
        <button type="button" onClick={mic} disabled={busy || voice === "transcribing"} aria-label={voice === "recording" ? "Stop and send" : "Speak to Noah"} aria-pressed={voice === "recording"}
          className={`grid h-10 w-10 flex-none place-items-center rounded-full transition ${voice === "recording" ? "bg-bad text-white motion-safe:animate-pulse" : "text-brand hover:bg-brand-soft"}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        </button>
        <button disabled={busy || text.trim().length < 3} className="btn-primary h-10 px-4 disabled:opacity-50">{busy ? "Working…" : "Change"}</button>
      </form>

      {busy && (
        <div role="status" className="flex items-center gap-2.5 border-t border-line-2 bg-canvas px-4 py-3 text-[15px] text-ink-2">
          <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          {WORKING[stage]}
        </div>
      )}

      {!busy && error && <p role="alert" className="border-t border-line-2 bg-bad-soft px-4 py-3 text-[15px] text-bad">{error}</p>}

      {!busy && result && (
        <div role="status" className="flex flex-col gap-2 border-t border-line-2 bg-brand-soft/60 px-4 py-3">
          <p className="text-[15px] font-semibold text-brand-ink">{result.summary}</p>
          {result.changes.length > 0 && (
            <>
              <ul className="flex flex-col gap-1 text-[14px] text-ink-2">
                {result.changes.map((c) => <li key={c} className="flex gap-2"><span aria-hidden="true" className="text-money">✓</span>{c}</li>)}
              </ul>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="button" onClick={keep} className="btn-primary btn-sm">Keep</button>
                <button type="button" onClick={undo} disabled={undoing} className="btn-secondary btn-sm">{undoing ? "Undoing…" : "Undo"}</button>
                {result.sectionIds.length > 0 && <span className="self-center text-xs text-muted">Changed sections are highlighted below.</span>}
              </div>
            </>
          )}
        </div>
      )}

      {!busy && !result && !error && !text && (
        <div className="flex flex-wrap gap-1.5 border-t border-line-2 px-4 py-2.5">
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => setText(s)} className="rounded-full border border-line px-3 py-1 text-[13px] font-semibold text-ink-2 hover:border-brand hover:text-brand">{s}</button>
          ))}
        </div>
      )}
    </section>
  );
}
