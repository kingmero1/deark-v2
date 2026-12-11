"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { chatAssistant, startResearchFromAsk, type ChatResult } from "@/app/(app)/assistant-actions";
import { keepEdit, undoEdit } from "@/app/(app)/documents/noah-actions";
import { startRecording } from "./voice";

type Msg =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; links?: { label: string; href: string }[]; plan?: Extract<ChatResult, { reply: string }>["plan"]; edit?: Extract<ChatResult, { reply: string }>["edit"] & { state?: "kept" | "undone" | "undoing" } }
  | { role: "note"; text: string };

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** What the user is looking at, in words, plus a few starter questions for that page. */
function pageInfo(path: string): { label: string; starters: string[] } {
  if (/^\/documents\//.test(path) && UUID.test(path)) return { label: "this document", starters: ["Make the executive summary shorter", "What's missing before I can send this?", "Add a section on our safety record", "Which sections are weakest?"] };
  if (/^\/clients\//.test(path)) return { label: "this client", starters: ["Where do we stand with this client?", "What should I do next with them?", "Draft a follow-up email to them"] };
  if (/^\/research\//.test(path) && UUID.test(path)) return { label: "this research", starters: ["What are the 3 key takeaways?", "Who should I contact first?", "Turn this into a proposal"] };
  if (path.startsWith("/documents") || path.startsWith("/tenders")) return { label: "your documents", starters: ["Which proposals are waiting on clients?", "What did I send this week?", "Which documents still have gaps?"] };
  if (path.startsWith("/pipeline")) return { label: "your pipeline", starters: ["Which deals need attention?", "What's my biggest open deal?", "Which next steps are overdue?"] };
  if (path.startsWith("/profile")) return { label: "your business profile", starters: ["What important facts am I missing?", "Do any facts look like they're about another company?", "What do my facts say we're best at?"] };
  return { label: "your workspace", starters: ["What needs my attention today?", "Find new customers for my business", "Prepare a proposal for a new client"] };
}

export function AssistantPanel() {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState<"idle" | "recording" | "transcribing">("idle");
  const rec = useRef<Awaited<ReturnType<typeof startRecording>> | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const lastPath = useRef(path);
  const info = pageInfo(path);

  // Ctrl/Cmd + K opens and closes; Escape closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 50); }, [open]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" }); }, [msgs, busy]);

  // Mark page changes in the conversation, so it's clear what the assistant is now looking at.
  useEffect(() => {
    if (path === lastPath.current) return;
    lastPath.current = path;
    setMsgs((m) => (m.length && m.at(-1)?.role !== "note" ? [...m, { role: "note", text: `Now looking at ${pageInfo(path).label}` }] : m));
  }, [path]);

  const send = async (value = text) => {
    const q = value.trim();
    if (q.length < 2 || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text: q }];
    setMsgs(next); setText(""); setBusy(true);
    const history = next.filter((m): m is Extract<Msg, { role: "user" | "assistant" }> => m.role !== "note").map((m) => ({ role: m.role, text: m.text }));
    try {
      const r = await chatAssistant(history, path);
      setMsgs((m) => [...m, "error" in r ? { role: "assistant", text: r.error } : { role: "assistant", text: r.reply, links: r.links, plan: r.plan, edit: r.edit }]);
      if (!("error" in r) && r.edit?.changes.length) {
        router.refresh();
        const ids = r.edit.sectionIds;
        setTimeout(() => ids.forEach((id, k) => { const el = document.getElementById(`sec-${id}`); el?.classList.add("noah-changed"); if (k === 0) el?.scrollIntoView({ behavior: "smooth", block: "start" }); }), 500);
      }
    } catch {
      setMsgs((m) => [...m, { role: "assistant", text: "Something went wrong. Please try again." }]);
    } finally { setBusy(false); }
  };

  const mic = async () => {
    if (voice === "recording" && rec.current) {
      const r = rec.current; rec.current = null; setVoice("transcribing");
      try {
        const wav = await r.stop();
        const res = await fetch("/api/transcribe", { method: "POST", headers: { "content-type": "audio/wav" }, body: wav });
        const data = (await res.json()) as { text?: string; error?: string };
        if (data.text) setText((t) => (t ? `${t} ${data.text}` : data.text!));
        else setMsgs((m) => [...m, { role: "note", text: data.error || "Couldn't hear that." }]);
      } catch { setMsgs((m) => [...m, { role: "note", text: "Couldn't transcribe that." }]); }
      finally { setVoice("idle"); input.current?.focus(); }
      return;
    }
    try { rec.current = await startRecording(); setVoice("recording"); }
    catch { setMsgs((m) => [...m, { role: "note", text: "Microphone not available. Check your browser's permission." }]); }
  };

  const runPlan = async (plan: NonNullable<Extract<Msg, { role: "assistant" }>["plan"]>) => {
    if (plan.action.type === "link") { router.push(plan.action.href); return; }
    if (plan.action.type === "research") { setBusy(true); await startResearchFromAsk(plan.action.research); }
  };

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Ask Noah (Ctrl+K)" title="Ask Noah (Ctrl+K)"
          className="fixed bottom-5 right-5 z-40 flex h-14 items-center gap-2 rounded-full bg-brand px-5 font-semibold text-white shadow-[0_8px_24px_rgba(0,102,230,.35)] transition hover:bg-brand-ink focus-visible:outline-offset-4 print:hidden">
          <Spark /> <span className="hidden sm:inline">Ask Noah</span>
        </button>
      )}

      {open && (
        <aside role="dialog" aria-label="Ask Noah" className="fixed inset-0 z-50 flex flex-col bg-white shadow-2xl sm:inset-y-3 sm:left-auto sm:right-3 sm:w-[420px] sm:rounded-2xl sm:border sm:border-line print:hidden">
          <header className="flex items-center justify-between gap-2 border-b border-line-2 px-4 py-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 font-display text-lg font-bold"><span className="text-brand"><Spark /></span>Ask Noah</p>
              <p className="truncate text-[13px] text-muted">Looking at {info.label}</p>
            </div>
            <div className="flex items-center gap-1">
              {msgs.length > 0 && <button type="button" className="btn-secondary btn-sm" onClick={() => setMsgs([])}>New chat</button>}
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:bg-canvas hover:text-ink">✕</button>
            </div>
          </header>

          <div ref={list} className="flex-1 overflow-y-auto px-4 py-4" aria-live="polite">
            {msgs.length === 0 && (
              <div className="flex flex-col gap-3">
                <p className="text-[15px] text-muted">Ask about what&apos;s on screen, or tell me what you&apos;d like done.</p>
                <div className="flex flex-col gap-2">
                  {info.starters.map((s) => (
                    <button key={s} type="button" onClick={() => void send(s)} className="rounded-xl border border-line px-3 py-2.5 text-left text-[15px] hover:border-brand hover:bg-brand-soft">{s}</button>
                  ))}
                </div>
                <p className="text-[13px] text-muted">Tip: press Ctrl+K (⌘K on Mac) on any page to open this.</p>
              </div>
            )}
            <div className="flex flex-col gap-3">
              {msgs.map((m, i) => m.role === "note" ? (
                <p key={i} className="text-center text-[12px] font-semibold uppercase tracking-wide text-muted">{m.text}</p>
              ) : m.role === "user" ? (
                <p key={i} className="max-w-[85%] self-end whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand px-3.5 py-2.5 text-[15px] text-white">{m.text}</p>
              ) : (
                <div key={i} className="max-w-[92%] self-start rounded-2xl rounded-bl-md bg-canvas px-3.5 py-2.5 text-[15px] leading-relaxed text-ink">
                  <Rich text={m.text} />
                  {m.edit && m.edit.changes.length > 0 && (
                    <div className="mt-2 rounded-xl border border-line bg-white p-3">
                      <ul className="mb-2 flex flex-col gap-1 text-[14px] text-ink-2">{m.edit.changes.map((c) => <li key={c} className="flex gap-2"><span aria-hidden="true" className="text-money">✓</span>{c}</li>)}</ul>
                      {m.edit.state === "kept" ? <p className="text-sm font-semibold text-money-ink">Kept.</p>
                        : m.edit.state === "undone" ? <p className="text-sm font-semibold text-muted">Undone — back as it was.</p>
                        : m.edit.editId && (
                          <div className="flex gap-2">
                            <button type="button" className="btn-primary btn-sm" onClick={async () => { await keepEdit(m.edit!.editId!); document.querySelectorAll(".noah-changed").forEach((el) => el.classList.remove("noah-changed")); setMsgs((all) => all.map((x, j) => (j === i && x.role === "assistant" && x.edit ? { ...x, edit: { ...x.edit, state: "kept" } } : x))); }}>Keep</button>
                            <button type="button" className="btn-secondary btn-sm" disabled={m.edit.state === "undoing"} onClick={async () => {
                              setMsgs((all) => all.map((x, j) => (j === i && x.role === "assistant" && x.edit ? { ...x, edit: { ...x.edit, state: "undoing" } } : x)));
                              const r = await undoEdit(m.edit!.editId!);
                              document.querySelectorAll(".noah-changed").forEach((el) => el.classList.remove("noah-changed"));
                              setMsgs((all) => all.map((x, j) => (j === i && x.role === "assistant" && x.edit ? (r.ok ? { ...x, edit: { ...x.edit, state: "undone" } } : { ...x, text: `${x.text}\n\n${r.error}`, edit: { ...x.edit, state: undefined } }) : x)));
                              if (r.ok) router.refresh();
                            }}>{m.edit.state === "undoing" ? "Undoing…" : "Undo"}</button>
                          </div>
                        )}
                    </div>
                  )}
                  {m.plan && (
                    <div className="mt-2 rounded-xl border border-line bg-white p-3">
                      {m.plan.steps.length > 0 && <ol className="mb-2 list-decimal pl-5 text-[14px] text-muted">{m.plan.steps.map((s, j) => <li key={j}>{s}</li>)}</ol>}
                      {m.plan.locked ? <p className="text-sm text-warn">{m.plan.locked} <Link className="font-semibold underline" href="/settings/plan">See plans</Link></p>
                        : <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={() => void runPlan(m.plan!)}>{m.plan.action.type === "none" ? "OK" : m.plan.action.label}</button>}
                    </div>
                  )}
                  {m.links && m.links.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {m.links.map((l) => <Link key={l.href} href={l.href} className="rounded-lg bg-white px-2.5 py-1.5 text-[13px] font-semibold text-brand ring-1 ring-line hover:ring-brand">{l.label} →</Link>)}
                    </div>
                  )}
                </div>
              ))}
              {busy && (
                <div className="flex items-center gap-1.5 self-start rounded-2xl bg-canvas px-4 py-3" role="status" aria-label="Thinking">
                  {[0, 1, 2].map((d) => <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted motion-reduce:animate-none" style={{ animationDelay: `${d * 120}ms` }} />)}
                </div>
              )}
            </div>
          </div>

          <form className="border-t border-line-2 p-3" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <div className="flex items-end gap-2 rounded-2xl border border-line px-2 py-1.5 focus-within:border-brand">
              <label htmlFor="assistant-input" className="sr-only">Message</label>
              <textarea id="assistant-input" ref={input} rows={1} value={text} onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                placeholder={voice === "recording" ? "Listening… tap the mic to stop" : `Ask about ${info.label}…`}
                className="max-h-40 min-h-[44px] flex-1 resize-none border-0 bg-transparent px-1.5 py-2.5 text-[16px] outline-none" />
              <button type="button" onClick={() => void mic()} disabled={voice === "transcribing"} aria-label={voice === "recording" ? "Stop recording" : "Speak"}
                className={`flex h-11 w-11 flex-none items-center justify-center rounded-xl ${voice === "recording" ? "bg-bad text-white" : "text-muted hover:bg-canvas hover:text-ink"}`}>
                {voice === "transcribing" ? "…" : <Mic />}
              </button>
              <button disabled={busy || text.trim().length < 2} aria-label="Send" className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-brand text-white disabled:opacity-40">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
              </button>
            </div>
          </form>
        </aside>
      )}
    </>
  );
}

/** Plain text with paragraphs and "- " bullet lines. */
function Rich({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return <>{blocks.map((b, i) => {
    const lines = b.split("\n");
    if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) return <ul key={i} className="mb-1 list-disc pl-5 last:mb-0">{lines.map((l, j) => <li key={j}>{l.replace(/^\s*[-•*]\s+/, "").replace(/\*\*/g, "")}</li>)}</ul>;
    return <p key={i} className="mb-2 whitespace-pre-wrap last:mb-0">{b.replace(/\*\*/g, "")}</p>;
  })}</>;
}

const Spark = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2zm6.5 11l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6z" /></svg>
);
const Mic = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
);
