import Link from "next/link";
import { compactMoney, money } from "@/lib/format";
import { INDUSTRIES, normalise, runProjection, type Assumptions, type Industry, type Projection, type Scenario } from "@/lib/calc/projection";
import { saveProjection } from "@/app/(app)/documents/actions";

type Field = [keyof Assumptions, string, string];

/** Accounting format: negatives in brackets, zero as a dash. */
const acct = (n: number | null | undefined, cur: string) => {
  if (n === null || n === undefined) return "—";
  if (Math.round(n) === 0) return "–";
  return n < 0 ? `(${money(-n, cur)})` : money(n, cur);
};
const pct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n}%`);
const times = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n.toFixed(2)}×`);

function groups(a: Assumptions, cur: string): { title: string; open?: boolean; fields: Field[] }[] {
  const ind = INDUSTRIES[a.industry];
  return [
    { title: "Sales", open: true, fields: [
      ["avgJobValue", ind.price, cur], ["jobsMonth1", ind.volume, ind.unit], ["monthlyGrowthPct", ind.growth, "% a month"],
      ["priceGrowthYearlyPct", "Price rise each year", "%"],
      ...(ind.subscription ? [["churnMonthlyPct", "Customers lost each month (churn)", "%"] as Field] : []),
      ["capacityMonthly", `Most ${ind.unit} you can handle a month`, "0 = no limit"],
    ] },
    { title: "Costs", open: true, fields: [
      ["cogsPct", ind.cogs, "% of revenue"], ["staffMonthly", "Staff costs (monthly)", cur], ["rentMonthly", "Rent & utilities (monthly)", cur],
      ["otherOpexMonthly", "Other running costs (monthly)", cur], ["opexGrowthYearlyPct", "Cost growth per year", "%"],
    ] },
    { title: "Funding", open: true, fields: [
      ["startingCash", "Owners' money at the start", cur], ["loanAmount", "Loan amount", cur], ["loanRatePct", "Loan interest (yearly)", "%"], ["loanTermMonths", "Loan term", "months"],
    ] },
    { title: "Equipment and set-up", fields: [
      ["capexInitial", "Equipment and set-up at the start", cur], ["capexYearly", "Equipment added each later year", cur], ["depreciationYears", "Equipment lasts", "years"],
    ] },
    { title: "Working capital", fields: [
      ["debtorDays", "Days customers take to pay", "days"], ["inventoryDays", "Days of stock held", "days"], ["creditorDays", "Days you take to pay suppliers", "days"],
    ] },
    { title: "Tax and returns", fields: [
      ["taxRatePct", "Company tax rate", "%"], ["discountRatePct", "Discount rate for NPV", "%"],
    ] },
  ];
}

export async function ProjectionView({ docId, editable, currency, saved }: { docId: string; editable: boolean; currency: string; saved: { assumptions: unknown; scenario: string } | null }) {
  const a = normalise(saved?.assumptions as Partial<Assumptions>);
  const scenario = (saved?.scenario ?? "base") as Scenario;
  const p: Projection = runProjection(a, scenario);
  const ready = a.avgJobValue > 0 && a.jobsMonth1 > 0;
  const max = Math.max(1, ...p.quarters.flatMap((q) => [q.revenue, q.costs]));
  const last = p.years[p.years.length - 1];
  const failed = p.checks.filter((c) => !c.pass && !("warning" in c));
  const ind = INDUSTRIES[a.industry];
  const inputCls = "h-10 w-32 flex-none rounded-lg border border-[#d5d9e4] px-2 text-right tabular-nums text-[#0b57d0]";

  const tiles: [string, string, string?, boolean?][] = [
    [`Revenue ${p.years[0].year}`, compactMoney(p.years[0].revenue, currency)],
    ["Break-even", p.breakEvenMonth ? `Month ${p.breakEvenMonth}` : "Not reached"],
    ["Lowest cash", compactMoney(p.lowestCash, currency), p.lowestCashMonth ? `month ${p.lowestCashMonth}` : undefined, p.lowestCash < 0],
    [`Net margin ${last.year}`, pct(last.netMarginPct)],
    [`NPV at ${p.metrics.discountRatePct}%`, compactMoney(p.metrics.npv, currency), undefined, p.metrics.npv < 0],
    ["IRR", p.metrics.irrPct === null ? "n/a" : pct(p.metrics.irrPct), p.metrics.irrPct === null ? "no up-front investment" : undefined],
    ["Peak funding need", compactMoney(p.metrics.peakFundingNeed, currency), p.metrics.fundingGap > 0 ? `${compactMoney(p.metrics.fundingGap, currency)} short` : "covered", p.metrics.fundingGap > 0],
    ["Lowest DSCR", p.metrics.minDscr === null ? "No loan" : times(p.metrics.minDscr), p.metrics.minDscr !== null && p.metrics.minDscr < 1.25 ? "lenders usually want 1.25×+" : undefined, p.metrics.minDscr !== null && p.metrics.minDscr < 1.25],
  ];

  type Row = [string, (y: Projection["years"][number]) => number | null, ("bold" | "pct" | "x" | "plain")?];
  const table = (title: string, id: string, rows: Row[], note?: string) => (
    <section className="card overflow-x-auto" aria-labelledby={id}>
      <h2 id={id} className="px-5 pt-4 font-display text-lg font-bold">{title}</h2>
      {note && <p className="px-5 text-sm text-muted">{note}</p>}
      <table className="mt-2 w-full min-w-[640px] text-[14px] tabular-nums">
        <thead><tr className="bg-[#fafbfd] text-[13px] text-muted"><th className="sticky left-0 bg-[#fafbfd] px-5 py-2 text-left font-semibold">{currency}</th>{p.years.map((y) => <th key={y.year} className="px-3 text-right font-semibold">{y.year}</th>)}</tr></thead>
        <tbody>
          {rows.map(([label, get, style]) => (
            <tr key={label} className={`border-t border-line-2 ${style === "bold" ? "font-bold" : ""}`}>
              <td className="sticky left-0 whitespace-nowrap bg-white px-5 py-2">{label}</td>
              {p.years.map((y) => { const v = get(y); return <td key={y.year} className="whitespace-nowrap px-3 text-right">{style === "pct" ? pct(v) : style === "x" ? times(v) : style === "plain" ? (v === null ? "—" : v.toLocaleString("en")) : acct(v, currency)}</td>; })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );

  return (
    <div className="flex flex-wrap items-start gap-5">
      <form action={saveProjection.bind(null, docId)} className="card flex min-w-0 flex-[1_1_340px] flex-col gap-3 p-5 xl:max-w-[400px]">
        <h2 className="font-display text-lg font-bold">Assumptions</h2>
        <p className="text-sm text-muted">Every figure on this page is calculated from these numbers. <span className="text-[#0b57d0]">Blue</span> = your inputs.</p>
        <label className="label">Industry
          <select name="industry" defaultValue={a.industry} className="input" disabled={!editable}>
            {(Object.keys(INDUSTRIES) as Industry[]).map((k) => <option key={k} value={k}>{INDUSTRIES[k].label}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="label">First year<input name="startYear" type="number" defaultValue={a.startYear} className="input text-[#0b57d0]" disabled={!editable} /></label>
          <label className="label">Years to model
            <select name="horizonYears" defaultValue={a.horizonYears} className="input" disabled={!editable}><option value={3}>3 years</option><option value={5}>5 years</option></select>
          </label>
        </div>
        <fieldset className="flex rounded-xl bg-[#eef0f5] p-1" aria-label="Scenario">
          {(["cautious", "base", "ambitious"] as const).map((s) => (
            <label key={s} className={`flex-1 cursor-pointer rounded-[9px] py-2 text-center text-sm font-semibold capitalize has-[:checked]:bg-white has-[:checked]:shadow-sm ${scenario === s ? "" : "text-[#3a3e4d]"}`}>
              <input type="radio" name="scenario" value={s} defaultChecked={scenario === s} className="sr-only" disabled={!editable} />{s}
            </label>
          ))}
        </fieldset>
        {groups(a, currency).map((g) => (
          <details key={g.title} open={g.open} className="group rounded-xl border border-line-2 px-3 py-2">
            <summary className="cursor-pointer list-none py-1 font-semibold marker:hidden">{g.title} <span className="text-muted group-open:hidden">▾</span></summary>
            <div className="mt-2 flex flex-col gap-2.5">
              {g.fields.map(([k, label, unit]) => (
                <label key={k} className="flex items-center justify-between gap-3 text-[15px]">
                  <span className="text-[14px] font-semibold leading-snug">{label}{unit && <span className="block text-xs font-normal text-muted">{unit}</span>}</span>
                  <input name={k} type="number" step="any" defaultValue={a[k] as number} className={inputCls} disabled={!editable} />
                </label>
              ))}
            </div>
          </details>
        ))}
        {a.monthlyGrowthPct > 6 && <p className="rounded-xl bg-warn-soft p-3 text-sm"><strong>Check this:</strong> {a.monthlyGrowthPct}% monthly growth more than doubles volume each year. Lenders will question it — consider using it only as the Ambitious case.</p>}
        {editable && <button className="btn-primary">Recalculate</button>}
      </form>

      <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-4">
        {!ready && <p className="card p-5 text-muted">Enter at least the {ind.price.toLowerCase()} and {ind.volume.toLowerCase()} to see the model.</p>}

        <section aria-label="Model checks" className={`card flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 text-sm ${failed.length ? "border-bad" : ""}`}>
          <strong className={failed.length ? "text-bad" : "text-money-ink"}>{failed.length ? `${failed.length} check${failed.length === 1 ? "" : "s"} failed` : "All model checks pass"}</strong>
          {p.checks.map((c) => (
            <span key={c.name} className="flex items-center gap-1.5">
              <span className={`rounded px-1.5 py-0.5 text-[11px] font-bold ${c.pass ? "bg-money-soft text-money-ink" : "warning" in c ? "bg-warn-soft text-warn" : "bg-bad-soft text-bad"}`}>{c.pass ? "PASS" : "warning" in c ? "WARN" : "FAIL"}</span>{c.name}
            </span>
          ))}
        </section>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map(([label, value, sub, bad]) => (
            <div key={label} className="card p-4">
              <div className="text-sm text-muted">{label}</div>
              <div className={`font-display text-xl font-extrabold md:text-2xl ${bad ? "text-bad" : ""}`}>{value}</div>
              {sub && <div className="text-xs text-muted">{sub}</div>}
            </div>
          ))}
        </div>

        <section className="card p-5" aria-labelledby="ch-h">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 id="ch-h" className="font-display text-lg font-bold">Revenue vs costs by quarter</h2>
            <div className="flex gap-4 text-sm"><span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-[#ea6a2a]" />Revenue</span><span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-[#3a3e5c]" />Costs</span></div>
          </div>
          <div role="img" aria-label={`Quarterly revenue from ${compactMoney(p.quarters[0].revenue, currency)} to ${compactMoney(p.quarters[p.quarters.length - 1].revenue, currency)}`} className="flex h-52 items-end gap-1 border-b border-[#d5d9e4]">
            {p.quarters.map((q) => (
              <div key={q.label} className="flex flex-1 items-end justify-center gap-px" title={`${q.label}: revenue ${money(q.revenue, currency)}, costs ${money(q.costs, currency)}`}>
                <div className="w-full max-w-3 rounded-t bg-[#ea6a2a]" style={{ height: `${(q.revenue / max) * 200}px` }} />
                <div className="w-full max-w-3 rounded-t bg-[#3a3e5c]" style={{ height: `${(q.costs / max) * 200}px` }} />
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex gap-1 text-[11px] text-muted">{p.years.map((y) => <span key={y.year} className="flex-1 text-center">{y.year}</span>)}</div>
        </section>

        {table("Profit and loss", "pl-h", [
          ["Revenue", (y) => y.revenue], ["Growth", (y) => y.growthPct, "pct"], ["Cost of sales", (y) => -y.cogs], ["Gross profit", (y) => y.grossProfit, "bold"], ["Gross margin", (y) => y.grossMarginPct, "pct"],
          ["Operating costs", (y) => -y.opex], ["EBITDA", (y) => y.ebitda, "bold"], ["EBITDA margin", (y) => y.ebitdaMarginPct, "pct"], ["Depreciation", (y) => -y.depreciation],
          ["EBIT", (y) => y.ebit], ["Interest", (y) => -y.interest], ["Profit before tax", (y) => y.profitBeforeTax, "bold"], ["Tax", (y) => -y.tax],
          ["Net profit", (y) => y.netProfit, "bold"], ["Net margin", (y) => y.netMarginPct, "pct"],
          ...(ind.subscription ? [["Customers at year end", (y: Projection["years"][number]) => y.customersEnd, "plain"] as Row] : [[`${ind.unit[0].toUpperCase()}${ind.unit.slice(1)} sold`, (y: Projection["years"][number]) => y.volume, "plain"] as Row]),
        ])}

        {table("Cash flow", "cf-h", [
          ["Cash from operations", (y) => y.cashFlow.operating], ["  of which working capital", (y) => -y.cashFlow.workingCapitalChange], ["Cash used in investment", (y) => y.cashFlow.investing],
          ["Cash from financing", (y) => y.cashFlow.financing], ["Closing cash", (y) => y.cashFlow.closingCash, "bold"], ["Free cash flow", (y) => y.cashFlow.freeCashFlow, "bold"],
        ], "Financing includes the owners' money and the loan in the first year, less loan repayments.")}

        {table("Balance sheet (year end)", "bs-h", [
          ["Cash", (y) => y.balance.cash], ["Money owed by customers", (y) => y.balance.receivables], ["Stock", (y) => y.balance.inventory], ["Equipment (after depreciation)", (y) => y.balance.fixedAssets],
          ["Total assets", (y) => y.balance.totalAssets, "bold"], ["Owed to suppliers", (y) => y.balance.payables], ["Loan", (y) => y.balance.loan], ["Total liabilities", (y) => y.balance.totalLiabilities, "bold"],
          ["Owners' money", (y) => y.balance.paidInCapital], ["Retained profit", (y) => y.balance.retainedEarnings], ["Total equity", (y) => y.balance.totalEquity, "bold"],
        ])}

        {(a.loanAmount > 0) && table("Debt schedule", "debt-h", [
          ["Opening balance", (y) => y.debt.opening], ["Drawn", (y) => y.debt.drawdown], ["Interest", (y) => y.debt.interest], ["Repaid", (y) => -y.debt.repayment], ["Closing balance", (y) => y.debt.closing, "bold"],
          ["Debt service cover (DSCR)", (y) => y.ratios.dscr, "x"], ["Interest cover", (y) => y.ratios.interestCover, "x"], ["Debt to equity", (y) => y.ratios.debtToEquity, "x"],
        ], p.loanPayment ? `Monthly repayment ${money(p.loanPayment, currency)}.` : undefined)}

        {table("Key ratios", "ratio-h", [
          ["Contribution margin", (y) => y.ratios.contributionMarginPct, "pct"], ["Break-even revenue", (y) => y.ratios.breakEvenRevenue],
          [`Break-even ${ind.unit}`, (y) => y.ratios.breakEvenVolume, "plain"], ["Current ratio", (y) => y.ratios.currentRatio, "x"], ["Working capital", (y) => y.ratios.workingCapital],
          ...(a.capacityMonthly > 0 ? [["Capacity used", (y: Projection["years"][number]) => y.ratios.capacityUsePct, "pct"] as Row] : []),
        ], `ROI over ${p.horizonYears} years: ${pct(p.metrics.roiPct)}. Payback: ${p.metrics.paybackMonth ? `month ${p.metrics.paybackMonth}` : "within the first month or not reached"}.`)}

        <div className="grid gap-4 2xl:grid-cols-2">
          <section className="card overflow-x-auto p-5" aria-labelledby="sc-h">
            <h2 id="sc-h" className="font-display text-lg font-bold">Scenarios</h2>
            <p className="text-sm text-muted">Cautious: half the growth, 5% lower prices, 5% higher costs. Ambitious: 1.5× growth, 5% higher prices.</p>
            <table className="mt-2 w-full min-w-[420px] text-[15px] tabular-nums">
              <thead><tr className="text-[13px] text-muted"><th className="py-2 text-left font-semibold" /><th className="text-right font-semibold">Revenue {last.year}</th><th className="text-right font-semibold">Total net profit</th><th className="text-right font-semibold">Lowest cash</th></tr></thead>
              <tbody>{p.scenarios.map((s) => (
                <tr key={s.scenario} className={`border-t border-line-2 ${s.scenario === scenario ? "font-bold" : ""}`}><td className="py-2 capitalize">{s.scenario}</td><td className="text-right">{compactMoney(s.revenue, currency)}</td><td className="text-right">{compactMoney(s.netProfit, currency)}</td><td className={`text-right ${s.lowestCash < 0 ? "text-bad" : ""}`}>{compactMoney(s.lowestCash, currency)}</td></tr>
              ))}</tbody>
            </table>
          </section>
          <section className="card overflow-x-auto p-5" aria-labelledby="se-h">
            <h2 id="se-h" className="font-display text-lg font-bold">What moves profit most</h2>
            <p className="text-sm text-muted">Change in total net profit over {p.horizonYears} years.</p>
            <table className="mt-2 w-full min-w-[360px] text-[15px] tabular-nums">
              <thead><tr className="text-[13px] text-muted"><th className="py-2 text-left font-semibold" /><th className="text-right font-semibold">−10%</th><th className="text-right font-semibold">+10%</th></tr></thead>
              <tbody>{[...p.sensitivity].sort((x, y) => Math.abs(y.up - y.down) - Math.abs(x.up - x.down)).map((s) => (
                <tr key={s.driver} className="border-t border-line-2"><td className="py-2">{s.driver.replace(" ±10%", "")}</td><td className={`text-right ${s.down < 0 ? "text-bad" : "text-money-ink"}`}>{acct(s.down, currency)}</td><td className={`text-right ${s.up < 0 ? "text-bad" : "text-money-ink"}`}>{acct(s.up, currency)}</td></tr>
              ))}</tbody>
            </table>
          </section>
        </div>
        <Link href="/documents/new?kind=business_plan" className="btn-secondary self-start">Use in a business plan</Link>
      </div>
    </div>
  );
}
