"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { bulkFacts } from "@/app/(app)/profile/actions";

export type FactRow = { id: string; kind: string; text: string; file: string | null };

const KIND_LABEL: Record<string, string> = {
  company: "Company", offering: "What you sell", project: "Past project", client: "Client", certification: "Certification",
  team: "Team", term: "Terms & tax", other: "Other",
};
const KIND_STYLE: Record<string, string> = {
  project: "bg-brand-soft text-brand-ink", client: "bg-money-soft text-money-ink", certification: "bg-warn-soft text-warn",
  team: "bg-plan-soft text-plan", term: "bg-bid-soft text-bid-ink",
};

/** Confirmed facts with search, filters and multi-select removal. */
export function FactsManager({ facts }: { facts: FactRow[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState("");
  const [file, setFile] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [arm, setArm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const files = useMemo(() => [...new Set(facts.map((f) => f.file ?? "Added by hand"))].sort(), [facts]);
  const kinds = useMemo(() => Object.keys(KIND_LABEL).filter((k) => facts.some((f) => f.kind === k)), [facts]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return facts.filter((f) => (!kind || f.kind === kind) && (!file || (f.file ?? "Added by hand") === file) && (!needle || f.text.toLowerCase().includes(needle)));
  }, [facts, q, kind, file]);

  const allShownPicked = shown.length > 0 && shown.every((f) => picked.has(f.id));
  const toggleAll = () => setPicked((p) => {
    const n = new Set(p);
    if (allShownPicked) shown.forEach((f) => n.delete(f.id)); else shown.forEach((f) => n.add(f.id));
    return n;
  });
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const remove = () => {
    if (!arm) { setArm(true); return; }
    const ids = [...picked];
    start(async () => {
      const r = await bulkFacts(ids, "delete");
      setArm(false); setPicked(new Set());
      setMsg(r.error ? `Removed ${r.done}; then an error: ${r.error}` : `Removed ${r.done} fact${r.done === 1 ? "" : "s"}.`);
      router.refresh();
    });
  };

  return (
    <section aria-labelledby="known-h" className="flex flex-col gap-3">
      <h2 id="known-h" className="section-title">Your confirmed facts · {facts.length}</h2>

      <div className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search facts, e.g. Cornerstone" aria-label="Search facts" className="input h-11 min-w-[220px] flex-1" />
          <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Filter by type" className="input h-11 w-auto">
            <option value="">All types</option>{kinds.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
          {files.length > 1 && (
            <select value={file} onChange={(e) => setFile(e.target.value)} aria-label="Filter by source" className="input h-11 w-auto max-w-[240px]">
              <option value="">All sources</option>{files.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-[15px] font-semibold">
            <input type="checkbox" className="h-5 w-5" checked={allShownPicked} onChange={toggleAll} disabled={!shown.length} />
            Select all {shown.length !== facts.length ? `${shown.length} shown` : shown.length}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {picked.size > 0 && <button type="button" className="btn-secondary btn-sm" onClick={() => { setPicked(new Set()); setArm(false); }}>Clear</button>}
            <button type="button" onClick={remove} disabled={!picked.size || pending} className={`btn btn-sm ${arm ? "bg-bad text-white" : "bg-bad-soft text-bad"} disabled:opacity-50`}>
              {pending ? "Removing…" : arm ? `Tap again to remove ${picked.size}` : `Remove selected${picked.size ? ` (${picked.size})` : ""}`}
            </button>
          </div>
        </div>
        {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      </div>

      <ul className="card overflow-hidden">
        {shown.map((f) => (
          <li key={f.id} className={`flex items-start gap-3 border-b border-line-2 px-4 py-3 last:border-0 ${picked.has(f.id) ? "bg-brand-soft/40" : ""}`}>
            <input type="checkbox" className="mt-1 h-5 w-5 flex-none" checked={picked.has(f.id)} onChange={() => toggle(f.id)} aria-label={`Select fact: ${f.text.slice(0, 60)}`} />
            <div className="min-w-0 flex-1">
              <span className={`pill mr-2 ${KIND_STYLE[f.kind] ?? "bg-[#eef0f5] text-[#3a3e4d]"}`}>{KIND_LABEL[f.kind] ?? f.kind}</span>
              <span className="leading-relaxed">{f.text}</span>
              {f.file && <div className="mt-0.5 text-[13px] text-muted">From {f.file}</div>}
            </div>
          </li>
        ))}
        {!shown.length && <li className="px-4 py-6 text-muted">No facts match.</li>}
      </ul>
    </section>
  );
}
