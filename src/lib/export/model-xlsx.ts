import ExcelJS from "exceljs";
import { INDUSTRIES, normalise, type Assumptions, type Projection } from "../calc/projection";

/**
 * The financial model as an Excel workbook, laid out to PDQS 6.6: inputs in blue, calculated figures in
 * black, negatives in brackets, zeros as dashes, the currency named on every sheet, and PASS/FAIL checks.
 * Figures are values calculated by DEARK AI; changing an assumption here does not recalculate.
 */
const BLUE = { argb: "FF0B57D0" };
const HEAD = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FF011D4D" } };
const acctFmt = '#,##0;(#,##0);"–"';
const pctFmt = '0.0"%";(0.0"%");"–"';

export async function modelWorkbook(p: Projection, input: Partial<Assumptions>, meta: { title: string; company: string; currency: string }) {
  const a = normalise(input);
  const wb = new ExcelJS.Workbook();
  wb.creator = "DEARK AI";
  wb.title = meta.title;
  const years = p.years.map((y) => y.year);

  const sheet = (name: string, note?: string) => {
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", xSplit: 1, ySplit: 3 }] });
    ws.getCell("A1").value = `${meta.company} — ${meta.title}`;
    ws.getCell("A1").font = { bold: true, size: 13 };
    ws.getCell("A2").value = `${name} · ${meta.currency}${note ? ` · ${note}` : ""}`;
    ws.getCell("A2").font = { italic: true, color: { argb: "FF5B6070" } };
    ws.getColumn(1).width = 38;
    return ws;
  };
  const table = (ws: ExcelJS.Worksheet, rows: [string, (y: Projection["years"][number]) => number | null, ("pct" | "x" | "bold" | "plain")?][]) => {
    const head = ws.getRow(3);
    head.values = [meta.currency, ...years];
    head.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = HEAD; c.alignment = { horizontal: "right" }; });
    head.getCell(1).alignment = { horizontal: "left" };
    rows.forEach(([label, get, style], i) => {
      const r = ws.getRow(4 + i);
      r.values = [label, ...p.years.map((y) => get(y))];
      for (let c = 2; c <= years.length + 1; c++) {
        const cell = r.getCell(c);
        cell.numFmt = style === "pct" ? pctFmt : style === "x" ? '0.00"×"' : style === "plain" ? "#,##0" : acctFmt;
      }
      if (style === "bold") r.font = { bold: true };
    });
    for (let c = 2; c <= years.length + 1; c++) ws.getColumn(c).width = 18;
  };

  // Inputs
  const ins = sheet("Assumptions", "blue cells are inputs");
  const ind = INDUSTRIES[a.industry];
  const inputs: [string, string | number, string?][] = [
    ["Industry", ind.label], ["First year", a.startYear], ["Years modelled", a.horizonYears], ["Scenario", p.scenario],
    [ind.price, a.avgJobValue, meta.currency], [ind.volume, a.jobsMonth1, ind.unit], [ind.growth, a.monthlyGrowthPct, "% a month"], ["Price rise each year", a.priceGrowthYearlyPct, "%"],
    ...(ind.subscription ? [["Churn", a.churnMonthlyPct, "% a month"] as [string, number, string]] : []),
    ["Capacity per month", a.capacityMonthly, "0 = no limit"], [ind.cogs, a.cogsPct, "% of revenue"], ["Staff costs (monthly)", a.staffMonthly, meta.currency],
    ["Rent & utilities (monthly)", a.rentMonthly, meta.currency], ["Other running costs (monthly)", a.otherOpexMonthly, meta.currency], ["Cost growth per year", a.opexGrowthYearlyPct, "%"],
    ["Owners' money at the start", a.startingCash, meta.currency], ["Loan amount", a.loanAmount, meta.currency], ["Loan interest (yearly)", a.loanRatePct, "%"], ["Loan term", a.loanTermMonths, "months"],
    ["Equipment and set-up at the start", a.capexInitial, meta.currency], ["Equipment added each later year", a.capexYearly, meta.currency], ["Equipment life", a.depreciationYears, "years"],
    ["Days customers take to pay", a.debtorDays, "days"], ["Days of stock held", a.inventoryDays, "days"], ["Days taken to pay suppliers", a.creditorDays, "days"],
    ["Company tax rate", a.taxRatePct, "%"], ["Discount rate for NPV", a.discountRatePct, "%"],
  ];
  ins.getRow(3).values = ["Assumption", "Value", "Unit"];
  ins.getRow(3).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = HEAD; });
  inputs.forEach(([k, v, u], i) => {
    const r = ins.getRow(4 + i);
    r.values = [k, v, u ?? ""];
    r.getCell(2).font = { color: BLUE };
    r.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF4FF" } };
    if (typeof v === "number") r.getCell(2).numFmt = "#,##0.##";
  });
  ins.getColumn(2).width = 20; ins.getColumn(3).width = 16;

  table(sheet("Profit and loss"), [
    ["Revenue", (y) => y.revenue, "bold"], ["Growth", (y) => y.growthPct, "pct"], ["Cost of sales", (y) => -y.cogs], ["Gross profit", (y) => y.grossProfit, "bold"], ["Gross margin", (y) => y.grossMarginPct, "pct"],
    ["Operating costs", (y) => -y.opex], ["EBITDA", (y) => y.ebitda, "bold"], ["EBITDA margin", (y) => y.ebitdaMarginPct, "pct"], ["Depreciation", (y) => -y.depreciation], ["EBIT", (y) => y.ebit],
    ["Interest", (y) => -y.interest], ["Profit before tax", (y) => y.profitBeforeTax, "bold"], ["Tax", (y) => -y.tax], ["Net profit", (y) => y.netProfit, "bold"], ["Net margin", (y) => y.netMarginPct, "pct"],
    [ind.subscription ? "Customers at year end" : `${ind.unit[0].toUpperCase()}${ind.unit.slice(1)} sold`, (y) => (ind.subscription ? y.customersEnd : y.volume), "plain"],
  ]);
  table(sheet("Cash flow"), [
    ["Cash from operations", (y) => y.cashFlow.operating], ["  of which working capital", (y) => -y.cashFlow.workingCapitalChange], ["Cash used in investment", (y) => y.cashFlow.investing],
    ["Cash from financing", (y) => y.cashFlow.financing], ["Opening cash", (y) => y.cashFlow.openingCash], ["Closing cash", (y) => y.cashFlow.closingCash, "bold"], ["Free cash flow", (y) => y.cashFlow.freeCashFlow, "bold"],
  ]);
  table(sheet("Balance sheet", "year end"), [
    ["Cash", (y) => y.balance.cash], ["Receivables", (y) => y.balance.receivables], ["Inventory", (y) => y.balance.inventory], ["Fixed assets (net)", (y) => y.balance.fixedAssets],
    ["Total assets", (y) => y.balance.totalAssets, "bold"], ["Payables", (y) => y.balance.payables], ["Loan", (y) => y.balance.loan], ["Total liabilities", (y) => y.balance.totalLiabilities, "bold"],
    ["Paid-in capital", (y) => y.balance.paidInCapital], ["Retained earnings", (y) => y.balance.retainedEarnings], ["Total equity", (y) => y.balance.totalEquity, "bold"],
    ["Liabilities + equity", (y) => y.balance.totalLiabilities + y.balance.totalEquity, "bold"],
  ]);
  table(sheet("Debt and ratios"), [
    ["Opening loan", (y) => y.debt.opening], ["Drawn", (y) => y.debt.drawdown], ["Interest", (y) => y.debt.interest], ["Repaid", (y) => -y.debt.repayment], ["Closing loan", (y) => y.debt.closing, "bold"],
    ["DSCR", (y) => y.ratios.dscr, "x"], ["Interest cover", (y) => y.ratios.interestCover, "x"], ["Debt to equity", (y) => y.ratios.debtToEquity, "x"], ["Current ratio", (y) => y.ratios.currentRatio, "x"],
    ["Contribution margin", (y) => y.ratios.contributionMarginPct, "pct"], ["Break-even revenue", (y) => y.ratios.breakEvenRevenue], [`Break-even ${ind.unit}`, (y) => y.ratios.breakEvenVolume, "plain"],
    ["Working capital", (y) => y.ratios.workingCapital],
  ]);

  // Returns, scenarios, sensitivity and checks
  const sum = sheet("Returns and checks");
  const m = p.metrics;
  const lines: [string, string | number | null, string?][] = [
    ["Break-even month", p.breakEvenMonth ?? "Not reached"], ["Lowest cash", p.lowestCash, acctFmt], ["Lowest cash month", p.lowestCashMonth || "—"],
    [`NPV at ${m.discountRatePct}%`, m.npv, acctFmt], ["IRR", m.irrPct === null ? "n/a" : m.irrPct / 100, "0.0%"], ["ROI", m.roiPct === null ? "n/a" : m.roiPct / 100, "0.0%"],
    ["Payback month", m.paybackMonth ?? "—"], ["Peak funding need", m.peakFundingNeed, acctFmt], ["Funding gap", m.fundingGap, acctFmt], ["Lowest DSCR", m.minDscr ?? "No loan", '0.00"×"'],
    ["Monthly loan repayment", p.loanPayment, acctFmt],
  ];
  sum.getRow(3).values = ["Metric", "Value"];
  sum.getRow(3).eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = HEAD; });
  let r = 4;
  for (const [k, v, fmt] of lines) { const row = sum.getRow(r++); row.values = [k, v]; if (fmt && typeof v === "number") row.getCell(2).numFmt = fmt; }
  r++;
  sum.getRow(r++).values = ["Scenario", `Revenue ${years[years.length - 1]}`, "Total net profit", "Lowest cash", "NPV"];
  sum.getRow(r - 1).font = { bold: true };
  for (const s of p.scenarios) { const row = sum.getRow(r++); row.values = [s.scenario, s.revenue, s.netProfit, s.lowestCash, s.npv]; for (let c = 2; c <= 5; c++) row.getCell(c).numFmt = acctFmt; }
  r++;
  sum.getRow(r++).values = ["Sensitivity (total net profit)", "−10%", "+10%"];
  sum.getRow(r - 1).font = { bold: true };
  for (const s of p.sensitivity) { const row = sum.getRow(r++); row.values = [s.driver.replace(" ±10%", ""), s.down, s.up]; row.getCell(2).numFmt = acctFmt; row.getCell(3).numFmt = acctFmt; }
  r++;
  sum.getRow(r++).values = ["Model check", "Result"];
  sum.getRow(r - 1).font = { bold: true };
  for (const c of p.checks) {
    const row = sum.getRow(r++);
    row.values = [c.name, c.pass ? "PASS" : "warning" in c ? "WARN" : "FAIL"];
    row.getCell(2).font = { bold: true, color: { argb: c.pass ? "FF0E8A6A" : "warning" in c ? "FFB45309" : "FFB91C1C" } };
  }
  for (let c = 2; c <= 5; c++) sum.getColumn(c).width = 18;
  sum.getColumn(1).width = 56;

  return Buffer.from(await wb.xlsx.writeBuffer());
}
