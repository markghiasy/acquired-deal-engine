/**
 * Pure computation of the FY26 3-way monthly model, the normalisation bridge,
 * the valuation matrix and the post-acquisition debt schedule.
 *
 * No React, no I/O, no randomness — everything here is a function of
 * data/hero-financials.json. Covered by tests/financeEngine.test.ts.
 */

import raw from "@/data/hero-financials.json";
import type {
  AnnualLine,
  DebtScheduleRow,
  FinanceModel,
  MonthlyBalanceSheet,
  MonthlyCashFlow,
  MonthlyIncomeStatement,
  NormalisationBridge,
  NormalisationCase,
  SourcesAndUses,
  ValuationRow,
} from "./types";

export const financials = raw;

const CASES: NormalisationCase[] = ["conservative", "mid", "optimistic"];

/** Round to cents. Every stored figure passes through this so the balance
 *  check resolves to exactly 0.00 rather than a float residual. The `+ 0`
 *  normalises negative zero, which would otherwise render as "-0". */
export function round2(n: number): number {
  return Math.round(n * 100) / 100 + 0;
}

// ---------------------------------------------------------------------------
// Monthly income statement
// ---------------------------------------------------------------------------

export function buildMonthlyIncomeStatement(): MonthlyIncomeStatement[] {
  const a = raw.assumptionAnchors;
  const revenueFy26 = raw.annual.find((l) => l.label === "Revenue")!.fy26;

  const employeePerMonth = a.employeeBenefitsFy26 / 12;
  const propertyPerMonth = a.propertyFy26 / 12;
  const insurancePerMonth = a.insuranceFy26 / 12;

  return raw.seasonality.map((factor, i) => {
    const revenue = round2((revenueFy26 * factor) / 12);
    const cogs = round2(revenue * a.cogsPctOfRevenue);
    const grossProfit = round2(revenue - cogs);

    const employee = round2(employeePerMonth);
    const property = round2(propertyPerMonth);
    const insurance = round2(insurancePerMonth);
    const motorVehicleTravel = round2(revenue * a.motorVehicleTravelPctOfRevenue);
    const otherExpenses = round2(revenue * a.otherExpensesPctOfRevenue);
    const totalOpex = round2(
      employee + property + insurance + motorVehicleTravel + otherExpenses,
    );

    const ebitda = round2(grossProfit - totalOpex);
    const depreciation = round2(a.fy26DaPerMonth);
    const ebit = round2(ebitda - depreciation);
    const financeCosts = round2(a.fy26FinanceCostPerMonth);
    const profitBeforeTax = round2(ebit - financeCosts);
    // Tax only on positive PBT — the Dec/Jan shutdown months run at a loss.
    const tax = profitBeforeTax > 0 ? round2(profitBeforeTax * a.taxRate) : 0;
    const npat = round2(profitBeforeTax - tax);

    return {
      month: raw.monthLabels[i],
      revenue,
      cogs,
      grossProfit,
      employee,
      property,
      insurance,
      motorVehicleTravel,
      otherExpenses,
      totalOpex,
      ebitda,
      depreciation,
      ebit,
      financeCosts,
      profitBeforeTax,
      tax,
      npat,
    };
  });
}

// ---------------------------------------------------------------------------
// Monthly balance sheet + cash flow
//
// Working capital is driven off annualised run-rates (monthly x 12) against
// the stated days, so the Christmas shutdown genuinely unwinds receivables.
// Cash is the balancing item, derived from the indirect cash flow — which is
// what makes the balance check hold by construction rather than by assertion.
// ---------------------------------------------------------------------------

export function buildMonthlyBalanceSheetAndCashFlow(
  is: MonthlyIncomeStatement[],
): { balanceSheet: MonthlyBalanceSheet[]; cashFlow: MonthlyCashFlow[] } {
  const ob = raw.openingBalanceSheet;
  const wc = raw.workingCapitalDays;

  const balanceSheet: MonthlyBalanceSheet[] = [];
  const cashFlow: MonthlyCashFlow[] = [];

  let prevReceivables = ob.receivables;
  let prevInventory = ob.inventory;
  let prevPayables = ob.payables;
  let prevPpe = ob.nonCurrentAssets;
  let prevCash = ob.cash;
  let retainedEarnings = 0;

  const openingEquity = ob.netAssets;
  const otherCurrentAssets = ob.otherCurrentAssets;
  const otherLiabilities = ob.otherLiabilities;

  for (const m of is) {
    const receivables = round2((m.revenue * 12 * wc.dso) / 365);
    const inventory = round2((m.cogs * 12 * wc.dio) / 365);
    const payables = round2((m.cogs * 12 * wc.dpo) / 365);
    const propertyPlantEquipment = round2(prevPpe - m.depreciation);

    const movementReceivables = round2(receivables - prevReceivables);
    const movementInventory = round2(inventory - prevInventory);
    const movementPayables = round2(payables - prevPayables);

    const netCashFlow = round2(
      m.npat +
        m.depreciation -
        movementReceivables -
        movementInventory +
        movementPayables,
    );
    const cash = round2(prevCash + netCashFlow);

    retainedEarnings = round2(retainedEarnings + m.npat);

    const totalAssets = round2(
      cash +
        receivables +
        inventory +
        otherCurrentAssets +
        propertyPlantEquipment,
    );
    const totalLiabilities = round2(payables + otherLiabilities);
    const totalEquity = round2(openingEquity + retainedEarnings);

    balanceSheet.push({
      month: m.month,
      cash,
      receivables,
      inventory,
      otherCurrentAssets,
      propertyPlantEquipment,
      totalAssets,
      payables,
      otherLiabilities,
      totalLiabilities,
      openingEquity,
      retainedEarnings,
      totalEquity,
      balanceCheck: round2(totalAssets - totalLiabilities - totalEquity),
    });

    cashFlow.push({
      month: m.month,
      npat: m.npat,
      depreciation: m.depreciation,
      movementReceivables,
      movementInventory,
      movementPayables,
      netCashFlow,
      openingCash: prevCash,
      closingCash: cash,
    });

    prevReceivables = receivables;
    prevInventory = inventory;
    prevPayables = payables;
    prevPpe = propertyPlantEquipment;
    prevCash = cash;
  }

  return { balanceSheet, cashFlow };
}

// ---------------------------------------------------------------------------
// Normalisation bridge / valuation / structure
// ---------------------------------------------------------------------------

export function buildBridges(): Record<NormalisationCase, NormalisationBridge> {
  const n = raw.normalisation;
  const revenueFy26 = raw.annual.find((l) => l.label === "Revenue")!.fy26;

  const out = {} as Record<NormalisationCase, NormalisationBridge>;
  for (const c of CASES) {
    const k = n.cases[c];
    const normalised = n.annualisedBase + k.ownerComp + k.rentProxy + k.addBacks;
    out[c] = {
      base: n.annualisedBase,
      ownerComp: k.ownerComp,
      rentProxy: k.rentProxy,
      addBacks: k.addBacks,
      normalised,
      marginPct: round2((normalised / revenueFy26) * 100),
    };
  }
  return out;
}

export function buildValuation(
  bridges: Record<NormalisationCase, NormalisationBridge>,
): Record<NormalisationCase, ValuationRow[]> {
  const out = {} as Record<NormalisationCase, ValuationRow[]>;
  for (const c of CASES) {
    out[c] = raw.valuation.multiples.map((multiple) => ({
      multiple,
      enterpriseValue: round2(bridges[c].normalised * multiple),
      isBase: multiple === raw.valuation.baseMultiple,
    }));
  }
  return out;
}

export function buildSourcesAndUses(
  bridges: Record<NormalisationCase, NormalisationBridge>,
): Record<NormalisationCase, SourcesAndUses> {
  const s = raw.structure;
  const out = {} as Record<NormalisationCase, SourcesAndUses>;

  for (const c of CASES) {
    const normalised = bridges[c].normalised;
    const enterpriseValue = round2(normalised * raw.valuation.baseMultiple);
    const seniorDebt = round2(normalised * s.seniorDebtMultiple);
    const totalUses = round2(
      enterpriseValue + s.transactionFees + s.workingCapitalInjection,
    );
    const sponsorEquity = round2(totalUses - seniorDebt);

    out[c] = {
      seniorDebt,
      sponsorEquity,
      totalSources: round2(seniorDebt + sponsorEquity),
      enterpriseValue,
      transactionFees: s.transactionFees,
      workingCapitalInjection: s.workingCapitalInjection,
      totalUses,
    };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Debt schedule — standard P&I amortisation
// ---------------------------------------------------------------------------

export function monthlyPayment(
  principal: number,
  annualRate: number,
  months: number,
): number {
  const r = annualRate / 12;
  if (r === 0) return principal / months;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

export function buildDebtSchedule(seniorDebt: number): DebtScheduleRow[] {
  const s = raw.structure;
  const r = s.interestRatePa / 12;
  const payment = monthlyPayment(seniorDebt, s.interestRatePa, s.termMonths);

  const rows: DebtScheduleRow[] = [];
  // Kept unrounded through the loop so the balance amortises cleanly to zero
  // at month 84; rounding happens at the display layer.
  let openingDebt = seniorDebt;

  for (let month = 1; month <= s.termMonths; month++) {
    const interest = openingDebt * r;
    const principal = payment - interest;
    const closingDebt = openingDebt - principal;
    rows.push({ month, openingDebt, interest, principal, payment, closingDebt });
    openingDebt = closingDebt;
  }

  return rows;
}

// ---------------------------------------------------------------------------
// Proforma opening balance sheet (NewCo, cash-free / debt-free)
// ---------------------------------------------------------------------------

function buildProformaOpeningBalanceSheet(su: SourcesAndUses) {
  const ob = raw.openingBalanceSheet;
  const a = raw.assumptionAnchors;
  const s = raw.structure;

  const cash = s.workingCapitalInjection;
  const knownAssets =
    cash +
    ob.receivables +
    ob.inventory +
    ob.otherCurrentAssets +
    a.newCoPpeAtFmv;
  const liabilitiesAndEquity = ob.payables + su.seniorDebt + su.sponsorEquity;
  const goodwill = round2(liabilitiesAndEquity - knownAssets);

  return [
    { label: "Cash (working capital injection)", value: cash },
    { label: "Trade receivables", value: ob.receivables },
    { label: "Inventory", value: ob.inventory },
    { label: "Other current assets", value: ob.otherCurrentAssets },
    {
      label: "Property, plant & equipment (at FMV)",
      value: a.newCoPpeAtFmv,
      note: "Stepped down from carrying value; drives NewCo D&A of $100k p.a.",
    },
    {
      label: "Goodwill & intangibles",
      value: goodwill,
      note: "Balancing item on the base-case entry price.",
    },
    { label: "Trade payables", value: -ob.payables },
    { label: "Senior debt", value: -su.seniorDebt },
    {
      label: "Sponsor equity",
      value: -su.sponsorEquity,
      note: "Vendor's other liabilities excluded — acquired cash-free / debt-free.",
    },
  ];
}

// ---------------------------------------------------------------------------
// Assumptions appendix
// ---------------------------------------------------------------------------

function buildAssumptions() {
  const a = raw.assumptionAnchors;
  const wc = raw.workingCapitalDays;
  const s = raw.structure;
  return [
    {
      label: "Cost of sales",
      value: `${(a.cogsPctOfRevenue * 100).toFixed(2)}% of revenue`,
      sourceNote: "FY23–FY25 GL average; stable across the turnaround.",
    },
    {
      label: "Employee benefits (FY26)",
      value: `$${a.employeeBenefitsFy26.toLocaleString("en-AU")} fixed`,
      sourceNote: `FY25 actual $${a.employeeBenefitsFy25.toLocaleString("en-AU")} + ${(a.employeeBenefitsGrowth * 100).toFixed(1)}%.`,
    },
    {
      label: "Property",
      value: `$${a.propertyFy26.toLocaleString("en-AU")} p.a.`,
      sourceNote: "Related-party premises; normalised separately in the bridge.",
    },
    {
      label: "Insurance",
      value: `$${a.insuranceFy26.toLocaleString("en-AU")} p.a.`,
      sourceNote: "FY25 renewal schedule.",
    },
    {
      label: "Motor vehicle & travel",
      value: `${(a.motorVehicleTravelPctOfRevenue * 100).toFixed(1)}% of revenue`,
      sourceNote: "Service fleet scales with installed base.",
    },
    {
      label: "Other expenses",
      value: `${(a.otherExpensesPctOfRevenue * 100).toFixed(2)}% of revenue`,
      sourceNote: "Residual GL categories, three-year average.",
    },
    {
      label: "FY27 revenue growth",
      value: `${(a.fy27RevenueGrowth * 100).toFixed(1)}%`,
      sourceNote: "Below FY26 run-rate; no new capacity assumed.",
    },
    {
      label: "Tax rate",
      value: `${(a.taxRate * 100).toFixed(0)}%`,
      sourceNote: "Australian base-rate entity.",
    },
    {
      label: "Working capital days",
      value: `DSO ${wc.dso} · DIO ${wc.dio} · DPO ${wc.dpo}`,
      sourceNote: `FY25 actual DSO ${wc.fy25Actual.dso} · DIO ~${wc.fy25Actual.dio} · DPO ~${wc.fy25Actual.dpo}; modelled at a tightened run-rate.`,
    },
    {
      label: "NewCo PP&E / D&A",
      value: `$${a.newCoPpeAtFmv.toLocaleString("en-AU")} at FMV; $${a.newCoDaPerYear.toLocaleString("en-AU")} p.a.`,
      sourceNote: "Fair-value step-down at completion.",
    },
    {
      label: "Senior debt",
      value: `${s.seniorDebtMultiple}x normalised EBITDA @ ${(s.interestRatePa * 100).toFixed(1)}% p.a.`,
      sourceNote: `${s.termMonths}-month amortising P&I.`,
    },
    {
      label: "Seasonality",
      value: "Jul–Jun factors summing to 12.0",
      sourceNote: "Dec/Jan reflect the Christmas shutdown across logistics customers.",
    },
  ];
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

export function buildFinanceModel(): FinanceModel {
  const annual = raw.annual as AnnualLine[];
  const bridges = buildBridges();
  const valuation = buildValuation(bridges);
  const sourcesAndUses = buildSourcesAndUses(bridges);

  const monthlyIncomeStatement = buildMonthlyIncomeStatement();
  const { balanceSheet, cashFlow } =
    buildMonthlyBalanceSheetAndCashFlow(monthlyIncomeStatement);

  const midSu = sourcesAndUses.mid;
  const ebitda = annual.find((l) => l.label === "EBITDA")!;
  const revenue = annual.find((l) => l.label === "Revenue")!;

  const debtSchedule = {} as Record<NormalisationCase, DebtScheduleRow[]>;
  const annualDebtService = {} as Record<NormalisationCase, number>;
  const dscr = {} as FinanceModel["dscr"];
  const seniorDebtToEbitda = {} as FinanceModel["seniorDebtToEbitda"];

  for (const c of CASES) {
    const debt = sourcesAndUses[c].seniorDebt;
    const schedule = buildDebtSchedule(debt);
    const service = round2(schedule[0].payment * 12);

    debtSchedule[c] = schedule;
    annualDebtService[c] = service;
    dscr[c] = {
      fy25: ebitda.fy25 / service,
      fy26: ebitda.fy26 / service,
      fy27: ebitda.fy27 / service,
    };
    seniorDebtToEbitda[c] = {
      fy25: debt / ebitda.fy25,
      fy26: debt / ebitda.fy26,
      fy27: debt / ebitda.fy27,
    };
  }

  return {
    annual,
    bridges,
    valuation,
    sourcesAndUses,
    proformaOpeningBalanceSheet: buildProformaOpeningBalanceSheet(midSu),
    monthlyIncomeStatement,
    monthlyBalanceSheet: balanceSheet,
    monthlyCashFlow: cashFlow,
    debtSchedule,
    annualDebtService,
    dscr,
    seniorDebtToEbitda,
    headline: {
      normalisedEbitdaMid: bridges.mid.normalised,
      indicativeEvBase: midSu.enterpriseValue,
      dscrFy26: dscr.mid.fy26,
      revenueFy26: revenue.fy26,
    },
    assumptions: buildAssumptions(),
  };
}
