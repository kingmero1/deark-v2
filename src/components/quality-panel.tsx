import type { Quality } from "@/lib/quality";

const TONE = {
  bad: { ring: "#B42318", chip: "bg-bad-soft text-bad" },
  warn: { ring: "#B45309", chip: "bg-warn-soft text-warn" },
  ok: { ring: "#0066E6", chip: "bg-brand-soft text-brand-ink" },
  good: { ring: "#0F7B4C", chip: "bg-money-soft text-money-ink" },
} as const;

/** DEARK Quality Score: readiness, what blocks release, and what to improve. */
export function QualityPanel({ q }: { q: Quality }) {
  const t = TONE[q.readiness.tone];
  const r = 26, c = 2 * Math.PI * r;
  return (
    <section className="card flex flex-col gap-3 p-5" aria-labelledby="dqs-h">
      <div className="flex items-center gap-4">
        <svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label={`Quality score ${q.score} out of 100`} className="flex-none">
          <circle cx="34" cy="34" r={r} fill="none" stroke="#E3E6EE" strokeWidth="7" />
          <circle cx="34" cy="34" r={r} fill="none" stroke={t.ring} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(q.score / 100) * c} ${c}`} transform="rotate(-90 34 34)" />
          <text x="34" y="39" textAnchor="middle" fontSize="16" fontWeight="800" fill="#12131A">{q.score}</text>
        </svg>
        <div className="min-w-0">
          <h2 id="dqs-h" className="font-display text-lg font-bold">Quality check</h2>
          <span className={`pill ${t.chip}`}>{q.readiness.label}</span>
          <p className="mt-1 text-sm text-muted">{q.readiness.status}</p>
        </div>
      </div>

      {q.criticals.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Critical issues">
          {q.criticals.map((i, k) => (
            <li key={k} className="rounded-xl bg-bad-soft px-3 py-2 text-[14px] text-bad"><strong>Must fix:</strong> {i.text}{i.fix && <span className="block text-[13px] opacity-90">{i.fix}</span>}</li>
          ))}
        </ul>
      )}
      {q.issues.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-label="Improvements">
          {q.issues.slice(0, 6).map((i, k) => (
            <li key={k} className="flex gap-2 text-[14px] leading-snug">
              <span aria-hidden="true" className={`mt-1.5 h-2 w-2 flex-none rounded-full ${i.level === "major" ? "bg-[#B45309]" : "bg-[#9aa3b5]"}`} />
              <span>{i.text}{i.fix && <span className="block text-[13px] text-muted">{i.fix}</span>}</span>
            </li>
          ))}
          {q.issues.length > 6 && <li className="text-[13px] text-muted">+{q.issues.length - 6} more</li>}
        </ul>
      )}
      {!q.criticals.length && !q.issues.length && <p className="text-[14px] text-money-ink">No issues found by the automatic checks. Give it a final read before sending.</p>}

      <details className="text-[14px]">
        <summary className="cursor-pointer font-semibold text-brand">How this is scored</summary>
        <ul className="mt-2 flex flex-col gap-1">
          {q.criteria.filter((c) => c.score !== null).map((c) => (
            <li key={c.key} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <span className="h-1.5 w-20 overflow-hidden rounded-full bg-line-2"><span className="block h-full rounded-full bg-brand" style={{ width: `${Math.round((c.score ?? 0) * 100)}%` }} /></span>
              <span className="w-10 text-right tabular-nums text-muted">{c.weight}%</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[12px] text-muted">Automatic checks against DEARK&apos;s professional document standards. Critical issues block sending whatever the score.</p>
      </details>
    </section>
  );
}
