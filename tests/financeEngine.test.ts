import { describe, expect, it } from "vitest";
import {
  buildDebtSchedule,
  buildFinanceModel,
  buildMonthlyBalanceSheetAndCashFlow,
  buildMonthlyIncomeStatement,
  financials,
  monthlyPayment,
} from "@/lib/financeEngine";

const model = buildFinanceModel();

describe("seasonality", () => {
  it("sums to 12.0", () => {
    const sum = financials.seasonality.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(12.0, 10);
  });

  it("has one factor per month label", () => {
    expect(financials.seasonality).toHaveLength(12);
    expect(financials.monthLabels).toHaveLength(12);
  });
});

describe("monthly income statement", () => {
  const is = buildMonthlyIncomeStatement();
  const revenueFy26 = financials.annual.find((l) => l.label === "Revenue")!.fy26;

  it("rolls up to FY26F revenue within $1", () => {
    const total = is.reduce((a, m) => a + m.revenue, 0);
    expect(Math.abs(total - revenueFy26)).toBeLessThanOrEqual(1);
  });

  it("rolls up to FY26F EBITDA within rounding of the stated anchor", () => {
    const total = is.reduce((a, m) => a + m.ebitda, 0);
    const statedEbitda = financials.annual.find((l) => l.label === "EBITDA")!.fy26;
    // Anchors are stated to 2dp percentages, so a sub-$1k drift is expected.
    expect(Math.abs(total - statedEbitda)).toBeLessThan(1000);
  });

  it("taxes only positive months", () => {
    for (const m of is) {
      if (m.profitBeforeTax <= 0) expect(m.tax).toBe(0);
      else expect(m.tax).toBeCloseTo(m.profitBeforeTax * 0.25, 2);
    }
  });

  it("shows the Christmas shutdown as the weakest months", () => {
    const byMonth = Object.fromEntries(is.map((m) => [m.month, m.revenue]));
    expect(byMonth["Jan 26"]).toBeLessThan(byMonth["Jul 25"]);
    expect(byMonth["Dec 25"]).toBeLessThan(byMonth["Nov 25"]);
  });
});

describe("monthly balance sheet", () => {
  const is = buildMonthlyIncomeStatement();
  const { balanceSheet, cashFlow } = buildMonthlyBalanceSheetAndCashFlow(is);

  it("balances to zero in all 12 months", () => {
    expect(balanceSheet).toHaveLength(12);
    for (const m of balanceSheet) {
      expect(m.balanceCheck, `balance check failed in ${m.month}`).toBe(0);
    }
  });

  it("ties opening cash of each month to the prior month's close", () => {
    for (let i = 1; i < cashFlow.length; i++) {
      expect(cashFlow[i].openingCash).toBe(cashFlow[i - 1].closingCash);
    }
  });

  it("starts from the stated opening balance sheet", () => {
    expect(cashFlow[0].openingCash).toBe(financials.openingBalanceSheet.cash);
  });

  it("depreciates PP&E by the monthly D&A charge", () => {
    const opening = financials.openingBalanceSheet.nonCurrentAssets;
    const perMonth = financials.assumptionAnchors.fy26DaPerMonth;
    expect(balanceSheet[0].propertyPlantEquipment).toBeCloseTo(
      opening - perMonth,
      2,
    );
    expect(balanceSheet[11].propertyPlantEquipment).toBeCloseTo(
      opening - perMonth * 12,
      2,
    );
  });
});

describe("debt schedule", () => {
  const seniorDebt = model.sourcesAndUses.mid.seniorDebt;
  const schedule = buildDebtSchedule(seniorDebt);

  it("draws 2.25x normalised EBITDA on the mid case", () => {
    expect(seniorDebt).toBe(2587500);
  });

  it("runs for the full 84-month term", () => {
    expect(schedule).toHaveLength(84);
  });

  it("fully amortises to zero at month 84", () => {
    expect(Math.abs(schedule[83].closingDebt)).toBeLessThan(0.01);
  });

  it("keeps a level payment across the term", () => {
    const p = monthlyPayment(seniorDebt, 0.075, 84);
    for (const row of schedule) expect(row.payment).toBeCloseTo(p, 6);
  });

  it("shifts the mix from interest toward principal", () => {
    expect(schedule[0].interest).toBeGreaterThan(schedule[83].interest);
    expect(schedule[0].principal).toBeLessThan(schedule[83].principal);
  });

  it("produces annual debt service of ~$476,253", () => {
    expect(model.annualDebtService.mid).toBeGreaterThan(476000);
    expect(model.annualDebtService.mid).toBeLessThan(476500);
  });
});

describe("normalisation bridge", () => {
  it("matches the stated normalised EBITDA for all three cases", () => {
    expect(model.bridges.conservative.normalised).toBe(1010000);
    expect(model.bridges.mid.normalised).toBe(1150000);
    expect(model.bridges.optimistic.normalised).toBe(1291000);
  });

  it("matches the stated normalised margins", () => {
    expect(model.bridges.conservative.marginPct).toBeCloseTo(10.1, 1);
    expect(model.bridges.mid.marginPct).toBeCloseTo(11.5, 1);
    expect(model.bridges.optimistic.marginPct).toBeCloseTo(12.9, 1);
  });
});

describe("valuation matrix (mid case)", () => {
  const rows = model.valuation.mid;

  it("matches the stated enterprise values", () => {
    expect(rows.map((r) => r.enterpriseValue)).toEqual([
      4025000, 4600000, 5175000, 5750000,
    ]);
  });

  it("highlights 4.5x as the base entry", () => {
    const base = rows.filter((r) => r.isBase);
    expect(base).toHaveLength(1);
    expect(base[0].multiple).toBe(4.5);
    expect(base[0].enterpriseValue).toBe(5175000);
  });
});

describe("sources & uses (mid case)", () => {
  const su = model.sourcesAndUses.mid;

  it("matches the stated structure", () => {
    expect(su.enterpriseValue).toBe(5175000);
    expect(su.seniorDebt).toBe(2587500);
    expect(su.sponsorEquity).toBe(2942500);
    expect(su.totalUses).toBe(5530000);
  });

  it("balances sources against uses", () => {
    expect(su.totalSources).toBe(su.totalUses);
  });
});

describe("coverage ratios", () => {
  it("matches the stated DSCR to 2dp", () => {
    expect(model.dscr.mid.fy25).toBeCloseTo(2.12, 2);
    expect(model.dscr.mid.fy26).toBeCloseTo(2.83, 2);
    expect(model.dscr.mid.fy27).toBeCloseTo(3.14, 2);
  });

  it("matches the stated senior debt / EBITDA to 2dp", () => {
    expect(model.seniorDebtToEbitda.mid.fy25).toBeCloseTo(2.57, 2);
    expect(model.seniorDebtToEbitda.mid.fy26).toBeCloseTo(1.92, 2);
    expect(model.seniorDebtToEbitda.mid.fy27).toBeCloseTo(1.73, 2);
  });
});

describe("coverage moves with the normalisation case", () => {
  const cases = ["conservative", "mid", "optimistic"] as const;

  it("strikes senior debt at 2.25x each case's normalised EBITDA", () => {
    for (const c of cases) {
      expect(model.sourcesAndUses[c].seniorDebt).toBeCloseTo(
        model.bridges[c].normalised * 2.25,
        2,
      );
    }
  });

  it("derives debt service from that case's own debt, not the mid case", () => {
    expect(model.annualDebtService.conservative).toBeLessThan(
      model.annualDebtService.mid,
    );
    expect(model.annualDebtService.optimistic).toBeGreaterThan(
      model.annualDebtService.mid,
    );
  });

  it("ties each case's schedule back to its sources & uses", () => {
    for (const c of cases) {
      expect(model.debtSchedule[c][0].openingDebt).toBeCloseTo(
        model.sourcesAndUses[c].seniorDebt,
        2,
      );
      expect(Math.abs(model.debtSchedule[c][83].closingDebt)).toBeLessThan(0.01);
      expect(model.annualDebtService[c]).toBeCloseTo(
        model.debtSchedule[c][0].payment * 12,
        2,
      );
    }
  });

  it("shows lighter leverage as better coverage", () => {
    expect(model.dscr.conservative.fy26).toBeGreaterThan(model.dscr.mid.fy26);
    expect(model.dscr.optimistic.fy26).toBeLessThan(model.dscr.mid.fy26);
    expect(model.seniorDebtToEbitda.conservative.fy26).toBeLessThan(
      model.seniorDebtToEbitda.mid.fy26,
    );
  });
});

describe("proforma opening balance sheet", () => {
  it("balances once goodwill is plugged", () => {
    const total = model.proformaOpeningBalanceSheet.reduce(
      (a, r) => a + r.value,
      0,
    );
    expect(Math.abs(total)).toBeLessThan(0.01);
  });
});

describe("headline figures", () => {
  it("matches the Overview cards", () => {
    expect(model.headline.normalisedEbitdaMid).toBe(1150000);
    expect(model.headline.indicativeEvBase).toBe(5175000);
    expect(model.headline.revenueFy26).toBe(10035184);
    expect(model.headline.dscrFy26).toBeCloseTo(2.83, 2);
  });
});
