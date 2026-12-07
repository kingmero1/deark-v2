"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { createResearch } from "../actions";
import { RESEARCH_KINDS, type ResearchKind } from "@/lib/research-kinds";

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn-primary min-h-[52px] px-6 text-[17px]" disabled={pending}>{pending ? "Starting…" : "Start research"}</button>;
}

export function ResearchForm({ clients, initial }: { clients: { id: string; name: string }[]; initial: { kind?: string; subject?: string; clientId?: string } }) {
  const [kind, setKind] = useState<ResearchKind>(initial.kind && initial.kind in RESEARCH_KINDS ? (initial.kind as ResearchKind) : "client");
  const k = RESEARCH_KINDS[kind];
  return (
    <form action={createResearch} className="card flex flex-col gap-5 p-6">
      <input type="hidden" name="kind" value={kind} />
      <div role="radiogroup" aria-label="What to research" className="flex flex-wrap gap-2.5">
        {(Object.keys(RESEARCH_KINDS) as ResearchKind[]).map((id) => (
          <button key={id} type="button" role="radio" aria-checked={kind === id} onClick={() => setKind(id)}
            className={`btn ${kind === id ? "border-2 border-brand bg-brand-soft text-brand-ink" : "border border-line bg-white text-ink-2"}`}>{RESEARCH_KINDS[id].label}</button>
        ))}
      </div>
      <p className="text-muted">{k.help}</p>
      <label className="label">{kind === "custom" ? "Your question" : "What to research"}
        {kind === "custom"
          ? <textarea name="subject" rows={3} className="textarea" required minLength={10} maxLength={300} defaultValue={initial.subject} placeholder={k.placeholder} />
          : <input name="subject" className="input" required minLength={3} maxLength={300} defaultValue={initial.subject} placeholder={k.placeholder} />}
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="label">Country or region <span className="hint">Optional</span><input name="region" className="input" placeholder="e.g. Nigeria, West Africa, Texas" /></label>
        <label className="label">Link to a client <span className="hint">Optional</span>
          <select name="client_id" className="input" defaultValue={initial.clientId ?? ""}>
            <option value="">— None —</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <label className="label">Anything to focus on? <span className="hint">Optional</span>
        <input name="focus" className="input" maxLength={600} placeholder="e.g. their offshore maintenance spend and how they choose contractors" />
      </label>
      <div className="flex flex-wrap items-center gap-3 pt-1"><Submit /><span className="text-sm text-muted">Uses 3 credits · usually 1–3 minutes</span></div>
    </form>
  );
}
