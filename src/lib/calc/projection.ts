export type Assumptions = {
  startYear: number;
  avgJobValue: number;        // revenue per job
  jobsMonth1: number;         // jobs in the first month
  monthlyGrowthPct: number;   // growth in jobs per month
  cogsPct: number;            // cost of sales as % of revenue
  staffMonthly: number;
  rentMonthly: number;
  otherOpexMonthly: number;
  opexGrowthYearlyPct: number;
  startingCash: number;
  loanAmount: number;
  loanRatePct: number;        // yearly interest
  loanTermMonths: number;
  taxRatePct: number;         // on positive yearly profit
};

export type Scenario = "cautious" | "base" | "ambitious";
export const SCENARIO_GROWTH: Record<Scenario, number> = { cautious: 0.5, base: 1, ambitious: 1.5 };

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  startYear: new Date().getFullYear() + 1, avgJobValue: 0, jobsMonth1: 0, monthlyGrowthPct: 3, cogsPct: 55,
  staffMonthly: 0, rentMonthly: 0, otherOpexMonthly: 0, opexGrowthYearlyPct: 10, startingCash: 0,
  loanAmount: 0, loanRatePct: 18, loanTermMonths: 36, taxRatePct: 30,
};

const r = (n: number) => Math.round(n);

/** 36-month model computed in code. The AI may explain it but never produces these numbers. */
export function runProjection(a: Assumptions, scenario: Scenario = "base") {
  const g = (a.monthlyGrowthPct * SCENARIO_GROWTH[scenario]) / 100;
  const monthlyRate = a.loanRatePct / 100 / 12;
  const payment = a.loanAmount > 0 && a.loanTermMonths > 0
    ? (monthlyRate === 0 ? a.loanAmount / a.loanTermMonths
      : (a.loanAmount * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -a.loanTermMonths)))
    : 0;

  let cash = a.startingCash + a.loanAmount;
  let balance = a.loanAmount;
  let lowestCash = cash, lowestCashMonth = 0, breakEvenMonth: number | null = null;
  const months: { month: number; jobs: number; revenue: number; cogs: number; opex: number; interest: number; principal: number; profit: number; cash: number }[] = [];
  for (let m = 0; m < 36; m++) {
    const year = Math.floor(m / 12);
    const jobs = a.jobsMonth1 * Math.pow(1 + g, m);
    const revenue = jobs * a.avgJobValue;
    const cogs = revenue * a.cogsPct / 100;
    const opex = (a.staffMonthly + a.rentMonthly + a.otherOpexMonthly) * Math.pow(1 + a.opexGrowthYearlyPct / 100, year);
    const interest = balance * monthlyRate;
    const principal = m < a.loanTermMonths && balance > 0 ? Math.min(payment - interest, balance) : 0;
    balance -= principal;
    const profit = revenue - cogs - opex - interest;
    if (breakEvenMonth === null && profit >= 0 && revenue > 0) breakEvenMonth = m + 1;
    cash += profit - principal;
    if (cash < lowestCash) { lowestCash = cash; lowestCashMonth = m + 1; }
    months.push({ month: m + 1, jobs, revenue, cogs, opex, interest, principal, profit, cash });
  }

  const quarters = Array.from({ length: 12 }, (_, q) => {
    const s = months.slice(q * 3, q * 3 + 3);
    return {
      label: `Q${(q % 4) + 1} ${a.startYear + Math.floor(q / 4)}`,
      revenue: r(s.reduce((t, x) => t + x.revenue, 0)),
      costs: r(s.reduce((t, x) => t + x.cogs + x.opex + x.interest, 0)),
    };
  });

  const years = [0, 1, 2].map((y) => {
    const s = months.slice(y * 12, y * 12 + 12);
    const revenue = s.reduce((t, x) => t + x.revenue, 0);
    const cogs = s.reduce((t, x) => t + x.cogs, 0);
    const opex = s.reduce((t, x) => t + x.opex, 0);
    const interest = s.reduce((t, x) => t + x.interest, 0);
    const pbt = revenue - cogs - opex - interest;
    const tax = pbt > 0 ? pbt * a.taxRatePct / 100 : 0;
    return {
      year: a.startYear + y, revenue: r(revenue), cogs: r(cogs), grossProfit: r(revenue - cogs),
      opex: r(opex), interest: r(interest), profitBeforeTax: r(pbt), tax: r(tax), netProfit: r(pbt - tax),
      netMarginPct: revenue > 0 ? Math.round(((pbt - tax) / revenue) * 1000) / 10 : 0,
      closingCash: r(s[11].cash),
    };
  });

  return { scenario, quarters, years, breakEvenMonth, lowestCash: r(lowestCash), lowestCashMonth, loanPayment: r(payment) };
}
export type Projection = ReturnType<typeof runProjection>;
