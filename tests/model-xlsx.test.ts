import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { modelWorkbook } from "../src/lib/export/model-xlsx";
import { runProjection, DEFAULT_ASSUMPTIONS } from "../src/lib/calc/projection";

describe("Excel model export", () => {
  it("writes inputs, statements and checks", async () => {
    const a = { ...DEFAULT_ASSUMPTIONS, startYear: 2027, avgJobValue: 1000, jobsMonth1: 10, staffMonthly: 2000, loanAmount: 5000, loanTermMonths: 24 };
    const buf = await modelWorkbook(runProjection(a), a, { title: "Plan", company: "Orubo", currency: "NGN" });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Assumptions", "Profit and loss", "Cash flow", "Balance sheet", "Debt and ratios", "Returns and checks"]);
    const pl = wb.getWorksheet("Profit and loss")!;
    expect(pl.getCell("A4").value).toBe("Revenue");
    expect(pl.getRow(3).getCell(2).value).toBe(2027);
    const inputs = wb.getWorksheet("Assumptions")!;
    expect(inputs.getCell("B4").font?.color?.argb).toBe("FF0B57D0");
    const checks = wb.getWorksheet("Returns and checks")!;
    const values: string[] = [];
    checks.eachRow((r) => values.push(String(r.getCell(2).value)));
    expect(values).toContain("PASS");
  });
});
