"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { askAssistant, startResearchFromAsk, type AskResult } from "@/app/(app)/assistant-actions";
import { startRecording } from "./voice";

type Rec = Awaited<ReturnType<typeof startRecording>>;
const MAX_SECONDS = 180;

export function AskBox({ suggestions }: { suggestions: { label: string; prompt?: string; href?: string }[] }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<AskResult | null>(null);
  const [pending, start] = useTransition();
  const [starting, setStarting] = useState(false);
  const [rec, setRec] = useState<Rec | null>(null);
  const [secs, setSecs] = useState(0);
  const [voiceState, setVoiceState] = useState<"idle" | "recording" | "transcribing">("idle");
  const [voiceError, setVoiceError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);


  const ask = (value = text) => {
    if (value.trim().length < 3) return;
    setResult(null);
    start(async () => setResult(await askAssistant(value)));
  };

  const stopRecording = async (r: Rec) => {
    setRec(null);
    setVoiceState("transcribing");
    try {
      const wav = await r.stop();
      const res = await fetch("/api/transcribe", { method: "POST", headers: { "content-type": "audio/wav" }, body: wav });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) throw new Error(data.error || "Couldn't hear that. Please try again.");
      const next = (text ? `${text} ` : "") + data.text;
      setText(next);
      input.current?.focus();
    } catch (e) {
      setVoiceError(e instanceof Error ? e.message : "Couldn't transcribe that.");
    } finally {
      setVoiceState("idle");
    }
  };

  // Count the seconds while recording, and stop automatically at the limit.
  const recRef = useRef<Rec | null>(null);
  const stopRef = useRef(stopRecording);
  useEffect(() => { recRef.current = rec; stopRef.current = stopRecording; });
  useEffect(() => {
    if (voiceState !== "recording") return;
    let n = 0;
    const t = setInterval(() => {
      n += 1;
      setSecs(n);
      if (n >= MAX_SECONDS && recRef.current) void stopRef.current(recRef.current);
    }, 1000);
    return () => clearInterval(t);
  }, [voiceState]);

  const toggleMic = async () => {
    setVoiceError("");
    if (rec) return stopRecording(rec);
    try {
      const r = await startRecording();
      setRec(r); setSecs(0); setVoiceState("recording");
    } catch {
      setVoiceError("Microphone access was blocked. Allow it in your browser to speak instead of typing.");
    }
  };

  const ok = result && !("error" in result) ? result : null;

  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="rounded-2xl bg-white p-2 shadow-[0_10px_30px_rgba(1,29,77,.18)]">
        <label htmlFor="ask" className="sr-only">What would you like DEARK AI to do for your business today?</label>
        <textarea id="ask" ref={input} rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(); } }}
          placeholder={voiceState === "recording" ? "Listening… tap the mic again when you're done" : "e.g. Prepare a proposal for Halcyon's diesel supply, or find new customers in Rivers State"}
          className="block w-full resize-none border-0 bg-transparent px-3 py-2.5 text-[17px] text-ink outline-none placeholder:text-[#8a93a6]" />
        <div className="flex items-center justify-between gap-2 px-1">
          <button type="button" onClick={toggleMic} disabled={voiceState === "transcribing"}
            aria-label={voiceState === "recording" ? "Stop recording" : "Speak your request"}
            className={`flex h-11 items-center gap-2 rounded-full px-3 text-[15px] font-semibold ${voiceState === "recording" ? "bg-bad text-white" : "text-ink-2 hover:bg-canvas"}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></svg>
            {voiceState === "recording" ? `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")} · Stop` : voiceState === "transcribing" ? "Transcribing…" : "Speak"}
          </button>
          <button className="btn-primary" disabled={pending || text.trim().length < 3}>{pending ? "Thinking…" : "Go"}</button>
        </div>
      </form>
      {voiceError && <p role="alert" className="text-sm font-semibold text-[#ffd4d4]">{voiceError}</p>}

      {!result && !pending && (
        <div className="flex flex-wrap gap-2" aria-label="Suggestions">
          {suggestions.map((s) => s.href
            ? <Link key={s.label} href={s.href} className="rounded-full bg-white/12 px-3.5 py-2 text-[15px] text-white hover:bg-white/20">{s.label}</Link>
            : <button key={s.label} type="button" onClick={() => { setText(s.prompt ?? s.label); ask(s.prompt ?? s.label); }} className="rounded-full bg-white/12 px-3.5 py-2 text-[15px] text-white hover:bg-white/20">{s.label}</button>)}
        </div>
      )}

      {result && "error" in result && <p role="alert" className="rounded-xl bg-white p-4 text-bad">{result.error}</p>}
      {ok && (
        <div role="status" className="rounded-2xl bg-white p-5 text-ink shadow-[0_10px_30px_rgba(1,29,77,.18)]">
          <p className="text-[17px] font-semibold">{ok.reply}</p>
          {ok.steps.length > 0 && (
            <ol className="mt-3 flex list-decimal flex-col gap-1 pl-5 text-[15px] text-ink-2">{ok.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {ok.locked ? (
              <><span className="text-[15px] text-muted">{ok.locked}</span><Link href="/settings/plan?need=research" className="btn-primary">See plans</Link></>
            ) : ok.action.type === "link" ? (
              <Link href={ok.action.href} className="btn-primary">{ok.action.label}</Link>
            ) : ok.action.type === "research" ? (
              <button className="btn-primary" disabled={starting} onClick={async () => {
                if (ok.action.type !== "research") return;
                setStarting(true);
                try { await startResearchFromAsk(ok.action.research); } finally { setStarting(false); }
              }}>{starting ? "Starting…" : ok.action.label}</button>
            ) : null}
            <button type="button" className="btn border border-line text-ink-2" onClick={() => { setResult(null); input.current?.focus(); }}>Change request</button>
          </div>
        </div>
      )}
    </div>
  );
}
