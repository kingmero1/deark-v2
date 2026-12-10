/**
 * DEARK AI financial model (PDQS section 6). Everything is calculated in code; the AI may explain the
 * figures but never produces them.
 *
 * Inputs → operating schedules → financing → statements → returns → scenarios → checks:
 *   - Monthly engine over 3 or 5 years: revenue (volume or subscription driver), cost of sales, operating
 *     costs, capex and straight-line depreciation, working capital (debtor, inventory, creditor days),
 *     loan amortisation, tax with losses carried forward (paid at each year end).
 *   - Yearly profit and loss, cash flow statement, balance sheet and debt schedule.
 *   - Metrics: EBITDA/EBIT margins, NPV, IRR, ROI, payback, DSCR, interest cover, debt-to-equity,
 *     current ratio, break-even revenue and volume, contribution margin, free cash flow, peak funding.
 *   - Scenarios (cautious/base/ambitious), sensitivity (±10% on the main drivers), integrity checks.
 *
 * Old saved models only have the first block of assumptions; the rest default to "not used".
 */
export type Industry = "general" | "services" | "trading" | "manufacturing" | "saas" | "hospitality" | "logistics";

export type Assumptions = {
  startYear: number;
  avgJobValue: number;        // price per job / unit / order; for subscriptions, monthly price per customer (ARPU)
  jobsMonth1: number;         // volume in month 1; for subscriptions, new customers in month 1
  monthlyGrowthPct: number;   // monthly growth in volume (or in new customers)
  cogsPct: number;            // cost of sales as % of revenue
  staffMonthly: number;
  rentMonthly: number;
  otherOpexMonthly: number;
  opexGrowthYearlyPct: number;
  startingCash: number;       // owners' money at the start (equity)
  loanAmount: number;
  loanRatePct: number;        // yearly interest
  loanTermMonths: number;
  taxRatePct: number;         // on positive yearly profit, after losses carried forward
  // Added for the full model (all optional in saved data)
  industry: Industry;
  horizonYears: 3 | 5;
  priceGrowthYearlyPct: number;
  churnMonthlyPct: number;    // subscriptions only
  capexInitial: number;       // equipment and set-up bought in month 1
  capexYearly: number;        // replacement / growth capex at the start of each later year
  depreciationYears: number;
  debtorDays: number;
  inventoryDays: number;
  creditorDays: number;
  discountRatePct: number;    // for NPV
  capacityMonthly: number;    // max volume per month (0 = not used)
};

export type Scenario = "cautious" | "base" | "ambitious";
export const SCENARIO_GROWTH: Record<Scenario, number> = { cautious: 0.5, base: 1, ambitious: 1.5 };
/** Cautious also prices 5% lower and costs 5% more; ambitious prices 5% higher. */
const SCENARIO_PRICE: Record<Scenario, number> = { cautious: 0.95, base: 1, ambitious: 1.05 };
const SCENARIO_COST: Record<Scenario, number> = { cautious: 1.05, base: 1, ambitious: 1 };

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  startYear: new Date().getFullYear() + 1, avgJobValue: 0, jobsMonth1: 0, monthlyGrowthPct: 3, cogsPct: 55,
  staffMonthly: 0, rentMonthly: 0, otherOpexMonthly: 0, opexGrowthYearlyPct: 10, startingCash: 0,
  loanAmount: 0, loanRatePct: 18, loanTermMonths: 36, taxRatePct: 30,
  industry: "general", horizonYears: 3, priceGrowthYearlyPct: 0, churnMonthlyPct: 3, capexInitial: 0, capexYearly: 0, depreciationYears: 5,
  debtorDays: 0, inventoryDays: 0, creditorDays: 0, discountRatePct: 15, capacityMonthly: 0,
};

/** Labels per industry: the same engine, in the words each industry uses. */
export const INDUSTRIES: Record<Industry, { label: string; price: string; volume: string; growth: string; cogs: string; unit: string; subscription?: boolean }> = {
  general: { label: "General business", price: "Average sale value", volume: "Sales in month 1", growth: "Monthly growth in sales", cogs: "Cost of sales", unit: "sales" },
  services: { label: "Professional / field services", price: "Average job value", volume: "Jobs in month 1", growth: "Monthly growth in jobs", cogs: "Direct job costs", unit: "jobs" },
  trading: { label: "Procurement and trading", price: "Average order value", volume: "Orders in month 1", growth: "Monthly growth in orders", cogs: "Landed cost of goods", unit: "orders" },
  manufacturing: { label: "Manufacturing", price: "Price per unit", volume: "Units sold in month 1", growth: "Monthly growth in units", cogs: "Materials and production cost", unit: "units" },
  saas: { label: "Software / subscriptions", price: "Monthly price per customer (ARPU)", volume: "New customers in month 1", growth: "Monthly growth in new customers", cogs: "Hosting, AI and support costs", unit: "customers", subscription: true },
  hospitality: { label: "Hospitality", price: "Average spend per room night", volume: "Room nights sold in month 1", growth: "Monthly growth in room nights", cogs: "Direct guest costs", unit: "room nights" },
  logistics: { label: "Logistics and haulage", price: "Average revenue per trip", volume: "Trips in month 1", growth: "Monthly growth in trips", cogs: "Fuel, tolls and driver costs", unit: "trips" },
};

const r = (n: number) => Math.round(n);
const pct1 = (n: number) => Math.round(n * 10) / 10;
const num = (v: unknown, d: number) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? d : Number(v));

/** Fill in defaults for anything an older saved model doesn't have. */
export function normalise(input: Partial<Assumptions> | null | undefined): Assumptions {
  const a = { ...DEFAULT_ASSUMPTIONS, ...(input ?? {}) } as Assumptions;
  for (const k of Object.keys(DEFAULT_ASSUMPTIONS) as (keyof Assumptions)[]) {
    if (k === "industry") continue;
    (a as Record<string, unknown>)[k] = num(a[k], DEFAULT_ASSUMPTIONS[k] as number);
  }
  a.industry = (a.industry in INDUSTRIES ? a.industry : "general") as Industry;
  a.horizonYears = a.horizonYears === 5 ? 5 : 3;
  a.depreciationYears = Math.max(1, a.depreciationYears);
  return a;
}

type Month = {
  month: number; year: number; volume: number; customers: number; revenue: number; cogs: number; opex: number; ebitda: number; depreciation: number;
  ebit: number; interest: number; pbt: number; tax: number; net: number; principal: number; capex: number;
  receivables: number; inventory: number; payables: number; deltaWc: number; cfo: number; cfi: number; cff: number; cash: number; loan: number; fcf: number;
};

/** The monthly engine. */
function engine(a: Assumptions, opts: { growth: number; price: number; volume: number; cogs: number; opex: number }) {
  const N = a.horizonYears * 12;
  const sub = !!INDUSTRIES[a.industry].subscription;
  const g = (a.monthlyGrowthPct * opts.growth) / 100;
  const monthlyRate = a.loanRatePct / 100 / 12;
  const payment = a.loanAmount > 0 && a.loanTermMonths > 0
    ? (monthlyRate === 0 ? a.loanAmount / a.loanTermMonths : (a.loanAmount * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -a.loanTermMonths)))
    : 0;

  let cash = a.startingCash + a.loanAmount;
  let loan = a.loanAmount;
  let customers = 0;
  let prevWc = 0;
  let lossCf = 0;
  let yearPbt = 0;
  const assets: { cost: number; from: number }[] = [];
  const months: Month[] = [];
  for (let m = 0; m < N; m++) {
    const year = Math.floor(m / 12);
    const price = a.avgJobValue * opts.price * Math.pow(1 + a.priceGrowthYearlyPct / 100, year);
    let volume = a.jobsMonth1 * opts.volume * Math.pow(1 + g, m);
    if (sub) {
      customers = customers * (1 - a.churnMonthlyPct / 100) + volume;
      volume = customers;
    }
    if (a.capacityMonthly > 0) volume = Math.min(volume, a.capacityMonthly);
    const revenue = volume * price;
    const cogs = revenue * Math.min(a.cogsPct * opts.cogs, 100) / 100;
    const opex = (a.staffMonthly + a.rentMonthly + a.otherOpexMonthly) * opts.opex * Math.pow(1 + a.opexGrowthYearlyPct / 100, year);

    // Capex: initial in month 1, yearly at the start of each later year. Straight-line depreciation.
    const capex = (m === 0 ? a.capexInitial : 0) + (m > 0 && m % 12 === 0 ? a.capexYearly : 0);
    if (capex > 0) assets.push({ cost: capex, from: m });
    const depreciation = assets.reduce((t, x) => t + (m - x.from < a.depreciationYears * 12 ? x.cost / (a.depreciationYears * 12) : 0), 0);

    const ebitda = revenue - cogs - opex;
    const ebit = ebitda - depreciation;
    const interest = loan * monthlyRate;
    const principal = m < a.loanTermMonths && loan > 0 ? Math.min(payment - interest, loan) : 0;
    loan -= principal;
    const pbt = ebit - interest;
    yearPbt += pbt;
    // Tax is worked out on the year's profit after losses brought forward, and paid at the year end.
    let tax = 0;
    if (m % 12 === 11) {
      const taxable = yearPbt - lossCf;
      if (taxable > 0) { tax = taxable * a.taxRatePct / 100; lossCf = 0; } else lossCf = -taxable;
      yearPbt = 0;
    }
    const net = pbt - tax;

    const receivables = revenue * a.debtorDays / 30;
    const inventory = cogs * a.inventoryDays / 30;
    const payables = cogs * a.creditorDays / 30;
    const wc = receivables + inventory - payables;
    const deltaWc = wc - prevWc;
    prevWc = wc;

    const cfo = net + depreciation - deltaWc;
    const cfi = -capex;
    const cff = -principal;
    cash += cfo + cfi + cff;
    // Unlevered free cash flow: operating cash before interest, after tax, working capital and capex.
    const fcf = ebitda - tax - deltaWc - capex;
    months.push({ month: m + 1, year, volume, customers, revenue, cogs, opex, ebitda, depreciation, ebit, interest, pbt, tax, net, principal, capex, receivables, inventory, payables, deltaWc, cfo, cfi, cff, cash, loan, fcf });
  }
  return { months, payment };
}

/** IRR by bisection on yearly cash flows (t = 0 … n). Null when there's no sign change. */
export function irr(flows: number[]) {
  if (!(flows.some((f) => f < 0) && flows.some((f) => f > 0))) return null;
  const npvAt = (rate: number) => flows.reduce((t, f, i) => t + f / Math.pow(1 + rate, i), 0);
  let lo = -0.99, hi = 10;
  if (npvAt(lo) * npvAt(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (npvAt(lo) * npvAt(mid) <= 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

function build(a: Assumptions, scenario: Scenario, shift = { price: 1, volume: 1, cogs: 1, opex: 1 }) {
  const { months, payment } = engine(a, {
    growth: SCENARIO_GROWTH[scenario], price: SCENARIO_PRICE[scenario] * shift.price, volume: shift.volume,
    cogs: SCENARIO_COST[scenario] * shift.cogs, opex: SCENARIO_COST[scenario] * shift.opex,
  });
  const N = months.length;
  const funding = a.startingCash + a.loanAmount;
  let lowestCash = funding, lowestCashMonth = 0, breakEvenMonth: number | null = null, cum = 0, peakNeed = 0, paybackMonth: number | null = null, cumFcf = 0, wentNegative = false;
  for (const x of months) {
    if (breakEvenMonth === null && x.pbt >= 0 && x.revenue > 0) breakEvenMonth = x.month;
    if (x.cash < lowestCash) { lowestCash = x.cash; lowestCashMonth = x.month; }
    cum += x.cfo + x.cfi;           // cash the business itself generates or needs, before any financing
    peakNeed = Math.max(peakNeed, -cum);
    cumFcf += x.fcf;
    if (cumFcf < 0) wentNegative = true;
    if (paybackMonth === null && wentNegative && cumFcf >= 0) paybackMonth = x.month;
  }

  let retained = 0;
  const years = Array.from({ length: a.horizonYears }, (_, y) => {
    const s = months.slice(y * 12, y * 12 + 12);
    const sum = (k: keyof Month) => s.reduce((t, x) => t + (x[k] as number), 0);
    const last = s[11];
    const revenue = sum("revenue"), cogs = sum("cogs"), opex = sum("opex"), ebitda = sum("ebitda"), dep = sum("depreciation"), ebit = sum("ebit"), interest = sum("interest");
    const pbt = sum("pbt"), tax = sum("tax"), net = sum("net"), principal = sum("principal");
    const cfo = sum("cfo"), cfi = sum("cfi"), cff = sum("cff");
    retained += net;
    const fixedCost = months.slice(0, (y + 1) * 12).reduce((t, x) => t + x.capex, 0);
    const accDep = months.slice(0, (y + 1) * 12).reduce((t, x) => t + x.depreciation, 0);
    const netFixed = fixedCost - accDep;
    const openingLoan = y === 0 ? 0 : months[y * 12 - 1].loan;
    const drawdown = y === 0 ? a.loanAmount : 0;
    const assetsTotal = last.cash + last.receivables + last.inventory + netFixed;
    const equity = a.startingCash + retained;
    const liabilities = last.payables + last.loan;
    const nextYearPrincipal = months.slice((y + 1) * 12, (y + 2) * 12).reduce((t, x) => t + x.principal, 0);
    const debtService = interest + principal;
    const contribution = revenue > 0 ? (revenue - cogs) / revenue : 0;
    const fixed = opex + dep + interest;
    const breakEvenRevenue = contribution > 0 ? fixed / contribution : null;
    const avgPrice = sum("volume") > 0 ? revenue / sum("volume") : 0;
    return {
      year: a.startYear + y, revenue: r(revenue), cogs: r(cogs), grossProfit: r(revenue - cogs), opex: r(opex), ebitda: r(ebitda), depreciation: r(dep), ebit: r(ebit),
      interest: r(interest), profitBeforeTax: r(pbt), tax: r(tax), netProfit: r(net),
      grossMarginPct: revenue > 0 ? pct1(((revenue - cogs) / revenue) * 100) : 0,
      ebitdaMarginPct: revenue > 0 ? pct1((ebitda / revenue) * 100) : 0,
      netMarginPct: revenue > 0 ? pct1((net / revenue) * 100) : 0,
      growthPct: y > 0 ? null as number | null : null,
      closingCash: r(last.cash), volume: r(sum("volume")), customersEnd: r(last.customers),
      cashFlow: { operating: r(cfo), investing: r(cfi), financing: r(cff + drawdown + (y === 0 ? a.startingCash : 0)), openingCash: r(y === 0 ? 0 : months[y * 12 - 1].cash), closingCash: r(last.cash), freeCashFlow: r(sum("fcf")), workingCapitalChange: r(sum("deltaWc")) },
      balance: {
        cash: r(last.cash), receivables: r(last.receivables), inventory: r(last.inventory), fixedAssets: r(netFixed), totalAssets: r(assetsTotal),
        payables: r(last.payables), loan: r(last.loan), totalLiabilities: r(liabilities), paidInCapital: r(a.startingCash), retainedEarnings: r(retained), totalEquity: r(equity),
        balances: Math.abs(assetsTotal - (liabilities + equity)) < 1,
      },
      debt: { opening: r(openingLoan), drawdown: r(drawdown), interest: r(interest), repayment: r(principal), closing: r(last.loan), reconciles: Math.abs(openingLoan + drawdown - principal - last.loan) < 1 },
      ratios: {
        dscr: debtService > 0 ? Math.round(((ebitda - tax) / debtService) * 100) / 100 : null,
        interestCover: interest > 0 ? Math.round((ebit / interest) * 10) / 10 : null,
        debtToEquity: equity > 0 ? Math.round((last.loan / equity) * 100) / 100 : null,
        currentRatio: last.payables + nextYearPrincipal > 0 ? Math.round(((last.cash + last.receivables + last.inventory) / (last.payables + nextYearPrincipal)) * 100) / 100 : null,
        contributionMarginPct: pct1(contribution * 100),
        breakEvenRevenue: breakEvenRevenue === null ? null : r(breakEvenRevenue),
        breakEvenVolume: breakEvenRevenue !== null && avgPrice > 0 ? r(breakEvenRevenue / avgPrice) : null,
        capacityUsePct: a.capacityMonthly > 0 ? pct1((sum("volume") / (a.capacityMonthly * 12)) * 100) : null,
        workingCapital: r(last.receivables + last.inventory - last.payables),
      },
    };
  });
  for (let y = 1; y < years.length; y++) years[y].growthPct = years[y - 1].revenue > 0 ? pct1(((years[y].revenue - years[y - 1].revenue) / years[y - 1].revenue) * 100) : null;

  const quarters = Array.from({ length: N / 3 }, (_, q) => {
    const s = months.slice(q * 3, q * 3 + 3);
    return { label: `Q${(q % 4) + 1} ${a.startYear + Math.floor(q / 4)}`, revenue: r(s.reduce((t, x) => t + x.revenue, 0)), costs: r(s.reduce((t, x) => t + x.cogs + x.opex + x.interest + x.depreciation, 0)) };
  });

  // Returns on the yearly free cash flow; year 0 is empty (capex sits in month 1 of year 1).
  const fcfYears = years.map((y) => y.cashFlow.freeCashFlow);
  const disc = a.discountRatePct / 100;
  const npv = fcfYears.reduce((t, f, i) => t + f / Math.pow(1 + disc, i + 1), 0);
  const irrValue = irr([0, ...fcfYears].slice(fcfYears[0] < 0 ? 1 : 0));
  const totalNet = years.reduce((t, y) => t + y.netProfit, 0);
  const invested = Math.max(funding, peakNeed);

  const checks = [
    { name: "Balance sheet balances (assets = liabilities + equity) every year", pass: years.every((y) => y.balance.balances) },
    { name: "Cash flow closing cash agrees with the balance sheet", pass: years.every((y) => y.cashFlow.closingCash === y.balance.cash) },
    { name: "Debt: opening + drawdowns − repayments = closing", pass: years.every((y) => y.debt.reconciles) },
    { name: "Loan fully repaid within its term", pass: a.loanAmount === 0 || a.loanTermMonths > N || months[Math.min(N, a.loanTermMonths) - 1].loan < 1 },
    { name: "Cash never goes below zero", pass: lowestCash >= 0, warning: true },
  ];

  return {
    scenario, horizonYears: a.horizonYears, industry: a.industry, quarters, years, months: months.map((x) => ({ month: x.month, revenue: r(x.revenue), net: r(x.net), cash: r(x.cash) })),
    breakEvenMonth, lowestCash: r(lowestCash), lowestCashMonth, loanPayment: r(payment),
    metrics: {
      npv: r(npv), irrPct: irrValue === null ? null : pct1(irrValue * 100), roiPct: invested > 0 ? pct1((totalNet / invested) * 100) : null,
      paybackMonth, peakFundingNeed: r(peakNeed), fundingGap: r(Math.max(0, -lowestCash)), totalNetProfit: r(totalNet), discountRatePct: a.discountRatePct,
      minDscr: years.reduce<number | null>((m, y) => (y.ratios.dscr === null ? m : m === null ? y.ratios.dscr : Math.min(m, y.ratios.dscr)), null),
      mrrEnd: INDUSTRIES[a.industry].subscription ? r(months[N - 1].revenue) : null,
    },
    checks,
  };
}

export type Projection = ReturnType<typeof build> & { scenarios: { scenario: Scenario; revenue: number; netProfit: number; lowestCash: number; npv: number }[]; sensitivity: { driver: string; down: number; up: number }[] };

/** The full model for one scenario, plus the scenario table and sensitivity. */
export function runProjection(input: Partial<Assumptions>, scenario: Scenario = "base"): Projection {
  const a = normalise(input);
  const main = build(a, scenario);
  const lastYear = (p: ReturnType<typeof build>) => p.years[p.years.length - 1];
  const scenarios = (["cautious", "base", "ambitious"] as const).map((s) => {
    const p = s === scenario ? main : build(a, s);
    return { scenario: s, revenue: lastYear(p).revenue, netProfit: p.metrics.totalNetProfit, lowestCash: p.lowestCash, npv: p.metrics.npv };
  });
  const drivers: [string, Partial<Record<"price" | "volume" | "cogs" | "opex", number>>][] = [
    ["Price ±10%", { price: 0.1 }], ["Volume ±10%", { volume: 0.1 }], ["Cost of sales ±10%", { cogs: 0.1 }], ["Operating costs ±10%", { opex: 0.1 }],
  ];
  const sensitivity = drivers.map(([driver, d]) => {
    const shift = (sign: number) => ({ price: 1 + sign * (d.price ?? 0), volume: 1 + sign * (d.volume ?? 0), cogs: 1 + sign * (d.cogs ?? 0), opex: 1 + sign * (d.opex ?? 0) });
    return { driver, down: build(a, scenario, shift(-1)).metrics.totalNetProfit - main.metrics.totalNetProfit, up: build(a, scenario, shift(1)).metrics.totalNetProfit - main.metrics.totalNetProfit };
  });
  return { ...main, scenarios, sensitivity };
}
