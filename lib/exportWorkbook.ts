import "server-only";

import ExcelJS from "exceljs";
import { XERO_FILES } from "./adapters/xero";
import { buildFundingStack } from "./buyerEngine";
import type { BuyerAssessment, FinanceModel, NormalisationCase } from "./types";

/**
 * The credit submission workbook — the terminal artefact of the pipeline.
 *
 * Three documents concatenated into one file, in the order a credit desk
 * reads them: the deal (can it carry the debt), the buyer (can they close it),
 * and the term sheet (how). The data room appears as a manifest because the
 * shared files are Xero references, not bytes we hold.
 *
 * Built server-side. exceljs pulls in Node stream internals, so it must never
 * end up in the client bundle — the API route is the only caller.
 */

const AUD = '#,##0;(#,##0)';
const AUD2 = '#,##0.00;(#,##0.00)';
const MULT = '0.00"x"';
const PCT = '0.0"%"';

const INK = "FF0B1524";
const MINT = "FF2DE0BE";
const HEAD = "FF1E2F47";

const CASES: NormalisationCase[] = ["conservative", "mid", "optimistic"];
const CASE_LABEL: Record<NormalisationCase, string> = {
  conservative: "Conservative",
  mid: "Mid",
  optimistic: "Optimistic",
};

type Sheet = ExcelJS.Worksheet;

function titleRow(ws: Sheet, text: string, span = 6) {
  const row = ws.addRow([text]);
  row.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  row.height = 22;
  ws.mergeCells(row.number, 1, row.number, span);
  row.getCell(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: INK },
  };
  row.getCell(1).alignment = { vertical: "middle", indent: 1 };
  return row;
}

function sectionRow(ws: Sheet, text: string, span = 6) {
  ws.addRow([]);
  const row = ws.addRow([text]);
  row.font = { bold: true, size: 11, color: { argb: "FF0B1524" } };
  ws.mergeCells(row.number, 1, row.number, span);
  row.getCell(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFD9F5EE" },
  };
  return row;
}

function headerRow(ws: Sheet, cells: string[]) {
  const row = ws.addRow(cells);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD } };
    c.alignment = { vertical: "middle", wrapText: true };
  });
  return row;
}

function money(row: ExcelJS.Row, from: number, format = AUD) {
  row.eachCell((cell, col) => {
    if (col >= from) cell.numFmt = format;
  });
  return row;
}

function emphasise(row: ExcelJS.Row) {
  row.font = { bold: true };
  row.eachCell((c) => {
    c.border = { top: { style: "thin" }, bottom: { style: "double" } };
  });
  return row;
}

function widths(ws: Sheet, cols: number[]) {
  cols.forEach((w, i) => (ws.getColumn(i + 1).width = w));
}

function note(ws: Sheet, text: string, span = 6) {
  const row = ws.addRow([text]);
  row.font = { italic: true, size: 9, color: { argb: "FF5A6B82" } };
  row.alignment = { wrapText: true, vertical: "top" };
  ws.mergeCells(row.number, 1, row.number, span);
  row.height = Math.max(14, Math.ceil(text.length / 110) * 13);
  return row;
}

// ---------------------------------------------------------------------------
// 1 — Credit submission cover
// ---------------------------------------------------------------------------

function coverSheet(
  wb: ExcelJS.Workbook,
  model: FinanceModel,
  a: BuyerAssessment,
  generatedAt: string,
) {
  const ws = wb.addWorksheet("Credit Submission");
  widths(ws, [42, 20, 20, 20, 16, 16]);

  titleRow(ws, "CREDIT SUBMISSION — MERIDIAN DOOR SYSTEMS PTY LTD");
  ws.addRow([]);
  ws.addRow(["Prepared for", "Business bank — credit desk"]);
  ws.addRow(["Prepared by", "Acquired — AI Deal Engine (prototype)"]);
  ws.addRow(["Generated", generatedAt]);
  ws.addRow(["Facility sought", "Senior acquisition debt"]);
  ws.addRow(["Borrower", "Acquisition vehicle — newly incorporated"]);
  ws.addRow(["Guarantor", a.buyer.name]);

  sectionRow(ws, "THE DEAL");
  headerRow(ws, ["Measure", "Value", "Basis"]);
  const deal: [string, number, string, string][] = [
    ["Revenue FY26F", model.headline.revenueFy26, AUD, "Modelled from FY23–FY25 general ledger"],
    ["Normalised EBITDA (mid)", model.headline.normalisedEbitdaMid, AUD, "Owner comp, rent proxy and add-backs"],
    ["Enterprise value @ 4.5x", model.headline.indicativeEvBase, AUD, "Base multiple, mid case"],
    ["Senior debt", a.requirement.seniorDebt, AUD, "2.25x normalised EBITDA"],
    ["Total uses", a.requirement.totalUses, AUD, "EV + fees + working capital injection"],
    ["DSCR FY26F", model.headline.dscrFy26, MULT, "EBITDA / annual debt service, mid case"],
    ["Senior debt / EBITDA FY26F", model.seniorDebtToEbitda.mid.fy26, MULT, "Mid case"],
  ];
  for (const [label, value, fmt, basis] of deal) {
    const r = ws.addRow([label, value, basis]);
    r.getCell(2).numFmt = fmt;
  }

  sectionRow(ws, "THE BUYER");
  headerRow(ws, ["Measure", "Value", "Basis"]);
  const buyer: [string, number, string, string][] = [
    ["Net worth", a.netWorth, AUD, "Total assets less total liabilities"],
    ["Available to close", a.availableToClose, AUD, "Liquid funds plus property equity release"],
    ["Equity required", a.requirement.equityRequired, AUD, "Sponsor equity, mid case"],
    ["Shortfall", a.shortfall, AUD, "Bridged — see term sheet"],
    ["Equity contribution", a.equityContributionPct, PCT, "Buyer equity as a share of total uses"],
    ["Equifax score", a.credit.score, "0", `${a.credit.band} — scale ${a.credit.scoreMin}–${a.credit.scoreMax}`],
  ];
  for (const [label, value, fmt, basis] of buyer) {
    const r = ws.addRow([label, value, basis]);
    r.getCell(2).numFmt = fmt;
  }

  sectionRow(ws, "FUNDING STACK");
  headerRow(ws, ["Source", "Party", "Amount"]);
  const stack = buildFundingStack(a);
  for (const row of stack.rows) {
    money(ws.addRow([row.label, row.party, row.value]), 3);
  }
  emphasise(money(ws.addRow(["Total funding", "", stack.totalFunding]), 3));
  money(ws.addRow(["Total uses", "", stack.totalUses]), 3);
  money(ws.addRow(["Surplus", "", stack.surplus]), 3);

  note(
    ws,
    "The financial model and the buyer assessment are prepared independently. The model establishes whether the business can carry the facility irrespective of purchaser; the buyer assessment establishes whether this purchaser can complete. No buyer-side instrument forms part of the senior facility or alters the modelled capital structure.",
  );
  note(
    ws,
    "Prototype artefact. Figures are computed from seeded demonstration data and are not an offer, a valuation, or credit advice.",
  );
  return ws;
}

// ---------------------------------------------------------------------------
// 2 — The model
// ---------------------------------------------------------------------------

function annualSheet(wb: ExcelJS.Workbook, model: FinanceModel) {
  const ws = wb.addWorksheet("P&L Annual");
  widths(ws, [34, 16, 16, 16, 16, 16]);
  titleRow(ws, "ANNUAL PROFIT & LOSS — FY23 TO FY27F");
  ws.addRow([]);
  headerRow(ws, ["", "FY23", "FY24", "FY25", "FY26F", "FY27F"]);
  for (const line of model.annual) {
    const r = ws.addRow([line.label, line.fy23, line.fy24, line.fy25, line.fy26, line.fy27]);
    money(r, 2, line.isPercent ? PCT : AUD);
    if (line.emphasis) r.font = { bold: true };
  }
  ws.views = [{ state: "frozen", xSplit: 1, ySplit: 3 }];
  return ws;
}

function normalisationSheet(wb: ExcelJS.Workbook, model: FinanceModel) {
  const ws = wb.addWorksheet("Normalisation");
  widths(ws, [34, 18, 18, 18]);
  titleRow(ws, "NORMALISATION BRIDGE", 4);
  ws.addRow([]);
  headerRow(ws, ["", ...CASES.map((c) => CASE_LABEL[c])]);

  const rows: [string, (c: NormalisationCase) => number][] = [
    ["Reported EBITDA (annualised)", (c) => model.bridges[c].base],
    ["Owner compensation", (c) => model.bridges[c].ownerComp],
    ["Rent proxy — related-party premises", (c) => model.bridges[c].rentProxy],
    ["Other add-backs", (c) => model.bridges[c].addBacks],
  ];
  for (const [label, get] of rows) {
    money(ws.addRow([label, ...CASES.map(get)]), 2);
  }
  emphasise(money(ws.addRow(["Normalised EBITDA", ...CASES.map((c) => model.bridges[c].normalised)]), 2));
  money(ws.addRow(["EBITDA margin", ...CASES.map((c) => model.bridges[c].marginPct)]), 2, PCT);

  sectionRow(ws, "COVERAGE BY CASE", 4);
  headerRow(ws, ["", ...CASES.map((c) => CASE_LABEL[c])]);
  money(ws.addRow(["Senior debt", ...CASES.map((c) => model.sourcesAndUses[c].seniorDebt)]), 2);
  money(ws.addRow(["Annual debt service", ...CASES.map((c) => model.annualDebtService[c])]), 2);
  money(ws.addRow(["DSCR FY26F", ...CASES.map((c) => model.dscr[c].fy26)]), 2, MULT);
  money(ws.addRow(["Senior debt / EBITDA FY26F", ...CASES.map((c) => model.seniorDebtToEbitda[c].fy26)]), 2, MULT);

  note(
    ws,
    "Senior debt is struck at 2.25x normalised EBITDA, so it moves with the case. Debt service, DSCR and leverage are therefore computed per case rather than held at the mid-case figure.",
    4,
  );
  return ws;
}

function valuationSheet(wb: ExcelJS.Workbook, model: FinanceModel, a: BuyerAssessment) {
  const ws = wb.addWorksheet("Valuation & Structure");
  widths(ws, [38, 18, 18, 18]);
  titleRow(ws, "VALUATION & TRANSACTION STRUCTURE", 4);

  sectionRow(ws, "ENTERPRISE VALUE MATRIX — MID CASE", 4);
  headerRow(ws, ["Multiple", "Enterprise value", "Basis"]);
  for (const row of model.valuation.mid) {
    const r = ws.addRow([row.multiple, row.enterpriseValue, row.isBase ? "Base multiple" : ""]);
    r.getCell(1).numFmt = MULT;
    r.getCell(2).numFmt = AUD;
    if (row.isBase) r.font = { bold: true };
  }

  sectionRow(ws, "SOURCES & USES — MID CASE", 4);
  headerRow(ws, ["Item", "Amount"]);
  const su = model.sourcesAndUses.mid;
  const lines: [string, number][] = [
    ["Senior debt", su.seniorDebt],
    ["Sponsor equity", su.sponsorEquity],
    ["Total sources", su.totalSources],
    ["Enterprise value", su.enterpriseValue],
    ["Transaction fees", su.transactionFees],
    ["Working capital injection", su.workingCapitalInjection],
    ["Total uses", su.totalUses],
  ];
  for (const [label, value] of lines) {
    const r = money(ws.addRow([label, value]), 2);
    if (label.startsWith("Total")) emphasise(r);
  }

  sectionRow(ws, "PROFORMA OPENING BALANCE SHEET", 4);
  headerRow(ws, ["Item", "Amount", "Note"]);
  for (const line of model.proformaOpeningBalanceSheet) {
    money(ws.addRow([line.label, line.value, line.note ?? ""]), 2);
  }
  note(ws, "Acquired cash-free / debt-free. The vendor's other liabilities are excluded and goodwill is the balancing item.", 4);

  sectionRow(ws, "EQUITY REQUIREMENT CARRIED TO THE BUYER ASSESSMENT", 4);
  headerRow(ws, ["Item", "Amount"]);
  money(ws.addRow(["Sponsor equity — mid case", a.requirement.equityRequired]), 2);
  note(ws, "This is the only figure that crosses from the model into the buyer assessment, and it crosses one way.", 4);
  return ws;
}

function monthlySheets(wb: ExcelJS.Workbook, model: FinanceModel) {
  const months = model.monthlyIncomeStatement.map((m) => m.month);

  const pl = wb.addWorksheet("Monthly P&L");
  widths(pl, [30, ...months.map(() => 14)]);
  titleRow(pl, "FY26 MONTHLY PROFIT & LOSS", months.length + 1);
  pl.addRow([]);
  headerRow(pl, ["", ...months]);
  const plRows: [string, keyof (typeof model.monthlyIncomeStatement)[number], boolean][] = [
    ["Revenue", "revenue", false],
    ["Cost of sales", "cogs", false],
    ["Gross profit", "grossProfit", true],
    ["Employee benefits", "employee", false],
    ["Property", "property", false],
    ["Insurance", "insurance", false],
    ["Motor vehicle & travel", "motorVehicleTravel", false],
    ["Other expenses", "otherExpenses", false],
    ["Total operating expenses", "totalOpex", true],
    ["EBITDA", "ebitda", true],
    ["Depreciation", "depreciation", false],
    ["EBIT", "ebit", true],
    ["Finance costs", "financeCosts", false],
    ["Profit before tax", "profitBeforeTax", true],
    ["Tax", "tax", false],
    ["NPAT", "npat", true],
  ];
  for (const [label, key, bold] of plRows) {
    const r = money(
      pl.addRow([label, ...model.monthlyIncomeStatement.map((m) => m[key] as number)]),
      2,
    );
    if (bold) r.font = { bold: true };
  }
  pl.views = [{ state: "frozen", xSplit: 1, ySplit: 3 }];

  const bs = wb.addWorksheet("Monthly Balance Sheet");
  widths(bs, [30, ...months.map(() => 14)]);
  titleRow(bs, "FY26 MONTHLY BALANCE SHEET", months.length + 1);
  bs.addRow([]);
  headerRow(bs, ["", ...months]);
  const bsRows: [string, keyof (typeof model.monthlyBalanceSheet)[number], boolean][] = [
    ["Cash", "cash", false],
    ["Trade receivables", "receivables", false],
    ["Inventory", "inventory", false],
    ["Other current assets", "otherCurrentAssets", false],
    ["Property, plant & equipment", "propertyPlantEquipment", false],
    ["Total assets", "totalAssets", true],
    ["Trade payables", "payables", false],
    ["Other liabilities", "otherLiabilities", false],
    ["Total liabilities", "totalLiabilities", true],
    ["Opening equity", "openingEquity", false],
    ["Retained earnings", "retainedEarnings", false],
    ["Total equity", "totalEquity", true],
  ];
  for (const [label, key, bold] of bsRows) {
    const r = money(
      bs.addRow([label, ...model.monthlyBalanceSheet.map((m) => m[key] as number)]),
      2,
    );
    if (bold) r.font = { bold: true };
  }
  const check = money(
    bs.addRow(["Balance check", ...model.monthlyBalanceSheet.map((m) => m.balanceCheck)]),
    2,
    AUD2,
  );
  check.font = { bold: true, color: { argb: "FF0F7A63" } };
  check.eachCell((c) => {
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD9F5EE" } };
  });
  bs.views = [{ state: "frozen", xSplit: 1, ySplit: 3 }];

  const cf = wb.addWorksheet("Monthly Cash Flow");
  widths(cf, [30, ...months.map(() => 14)]);
  titleRow(cf, "FY26 MONTHLY CASH FLOW", months.length + 1);
  cf.addRow([]);
  headerRow(cf, ["", ...months]);
  const cfRows: [string, keyof (typeof model.monthlyCashFlow)[number], boolean][] = [
    ["NPAT", "npat", false],
    ["Depreciation", "depreciation", false],
    ["Movement in receivables", "movementReceivables", false],
    ["Movement in inventory", "movementInventory", false],
    ["Movement in payables", "movementPayables", false],
    ["Net cash flow", "netCashFlow", true],
    ["Opening cash", "openingCash", false],
    ["Closing cash", "closingCash", true],
  ];
  for (const [label, key, bold] of cfRows) {
    const r = money(
      cf.addRow([label, ...model.monthlyCashFlow.map((m) => m[key] as number)]),
      2,
    );
    if (bold) r.font = { bold: true };
  }
  cf.views = [{ state: "frozen", xSplit: 1, ySplit: 3 }];
}

function debtSheet(wb: ExcelJS.Workbook, model: FinanceModel) {
  const ws = wb.addWorksheet("Debt Schedule");
  widths(ws, [12, 18, 16, 16, 16, 18]);
  titleRow(ws, "SENIOR DEBT AMORTISATION — MID CASE");
  ws.addRow([]);
  headerRow(ws, ["Month", "Opening", "Interest", "Principal", "Payment", "Closing"]);
  for (const row of model.debtSchedule.mid) {
    money(
      ws.addRow([row.month, row.openingDebt, row.interest, row.principal, row.payment, row.closingDebt]),
      2,
      AUD2,
    );
  }
  ws.views = [{ state: "frozen", ySplit: 3 }];
  return ws;
}

function assumptionsSheet(wb: ExcelJS.Workbook, model: FinanceModel) {
  const ws = wb.addWorksheet("Assumptions");
  widths(ws, [34, 34, 62]);
  titleRow(ws, "MODEL ASSUMPTIONS", 3);
  ws.addRow([]);
  headerRow(ws, ["Assumption", "Value", "Source"]);
  for (const a of model.assumptions) {
    const r = ws.addRow([a.label, a.value, a.sourceNote]);
    r.alignment = { wrapText: true, vertical: "top" };
  }
  return ws;
}

// ---------------------------------------------------------------------------
// 3 — The buyer
// ---------------------------------------------------------------------------

function buyerSheet(wb: ExcelJS.Workbook, a: BuyerAssessment) {
  const ws = wb.addWorksheet("Buyer Profile");
  widths(ws, [40, 20, 20, 20, 18, 18]);
  const b = a.buyer;

  titleRow(ws, `BUYER ASSESSMENT — ${b.name.toUpperCase()}`);
  ws.addRow([]);
  ws.addRow(["Name", b.name]);
  ws.addRow(["Role", b.role]);
  ws.addRow(["Location", b.location]);

  sectionRow(ws, "BACKGROUND");
  for (const line of b.background) note(ws, `• ${line}`);

  sectionRow(ws, "WHY THIS BUYER FOR THIS DEAL");
  for (const line of b.matchNotes) note(ws, `• ${line}`);

  sectionRow(ws, "ASSETS");
  headerRow(ws, ["Item", "Value", "Note"]);
  for (const l of b.liquid) money(ws.addRow([l.label, l.value, l.note ?? ""]), 2);
  for (const p of b.properties) {
    money(ws.addRow([p.label, p.marketValue, `${p.kind} — mortgage ${p.mortgageBalance.toLocaleString("en-AU")}`]), 2);
  }
  money(ws.addRow([b.superannuation.label, b.superannuation.balance, "Excluded from cash-to-close — see note"]), 2);
  for (const l of b.otherAssets) money(ws.addRow([l.label, l.value, l.note ?? ""]), 2);
  emphasise(money(ws.addRow(["Total assets", a.totalAssets]), 2));

  sectionRow(ws, "LIABILITIES");
  headerRow(ws, ["Item", "Value"]);
  for (const l of b.liabilities) money(ws.addRow([l.label, l.value]), 2);
  emphasise(money(ws.addRow(["Total liabilities", a.totalLiabilities]), 2));

  sectionRow(ws, "NET WORTH");
  emphasise(money(ws.addRow(["Net worth", a.netWorth]), 2));

  sectionRow(ws, "SUPERANNUATION TREATMENT");
  note(ws, b.superannuation.exclusionNote);
  note(ws, b.superannuation.arrangement);

  sectionRow(ws, "ABILITY TO CLOSE");
  headerRow(ws, ["Source", "Amount", "Working"]);
  money(ws.addRow(["Liquid funds", a.liquidAvailable, "Cash at bank plus realisable securities"]), 2);
  for (const r of a.propertyReleases) {
    money(
      ws.addRow([
        `Equity release — ${r.label}`,
        r.releasable,
        `${r.marketValue.toLocaleString("en-AU")} x ${(r.maxLvr * 100).toFixed(0)}% less ${r.mortgageBalance.toLocaleString("en-AU")} owed`,
      ]),
      2,
    );
  }
  emphasise(money(ws.addRow(["Available to close", a.availableToClose]), 2));
  money(ws.addRow(["Equity required", a.requirement.equityRequired, "Sponsor equity, mid case"]), 2);
  emphasise(money(ws.addRow(["Shortfall", a.shortfall, "Bridged — see term sheet"]), 2));

  sectionRow(ws, "SECURITY POSITION AFTER RELEASE");
  headerRow(ws, ["Property", "Market value", "Debt after release", "LVR", "Headroom"]);
  for (const r of a.propertyReleases) {
    const row = ws.addRow([r.label, r.marketValue, r.postReleaseDebt, r.postReleaseLvr, r.residualHeadroom]);
    row.getCell(2).numFmt = AUD;
    row.getCell(3).numFmt = AUD;
    row.getCell(4).numFmt = PCT;
    row.getCell(5).numFmt = AUD;
  }
  emphasise(money(ws.addRow(["Total unencumbered headroom", "", "", "", a.unencumberedSecurityHeadroom]), 5));
  note(
    ws,
    "Both properties are drawn to the policy ceiling to fund the equity contribution, so no unencumbered real property headroom remains. The same equity cannot be both cash-in and collateral — which is why the guarantee is offered as a covenant rather than a charge.",
  );

  sectionRow(ws, "CREDIT FILE");
  headerRow(ws, ["Measure", "Value"]);
  const c = a.credit;
  ws.addRow(["Bureau", c.bureau]);
  ws.addRow(["Score", c.score]);
  ws.addRow(["Scale", `${c.scoreMin}–${c.scoreMax}`]);
  ws.addRow(["Band", c.band]);
  ws.addRow(["Report date", c.reportDate]);
  ws.addRow(["File age (years)", c.fileAgeYears]);
  ws.addRow(["Enquiries — last 12 months", c.enquiries12m]);
  ws.addRow(["Defaults", c.defaults]);
  ws.addRow(["Judgments", c.judgments]);
  ws.addRow(["Bankruptcies", c.bankruptcies]);
  ws.addRow(["Adverse events", c.adverseEvents.length ? c.adverseEvents.join("; ") : "None recorded"]);
  return ws;
}

// ---------------------------------------------------------------------------
// 4 — The term sheet
// ---------------------------------------------------------------------------

function termSheet(wb: ExcelJS.Workbook, a: BuyerAssessment) {
  const ws = wb.addWorksheet("Term Sheet");
  widths(ws, [40, 20, 62]);
  const b = a.buyer;

  titleRow(ws, "TERM SHEET ADDENDUM — DEAL DYNAMICS FOR THIS BUYER", 3);
  note(ws, "Indicative and non-binding. Prepared to accompany the credit submission.", 3);

  sectionRow(ws, "TRANSACTION", 3);
  headerRow(ws, ["Item", "Amount", "Note"]);
  money(ws.addRow(["Enterprise value", a.requirement.enterpriseValue, "4.5x normalised EBITDA, mid case"]), 2);
  money(ws.addRow(["Total uses", a.requirement.totalUses, "Including fees and working capital injection"]), 2);
  money(ws.addRow(["Senior debt sought", a.requirement.seniorDebt, "2.25x normalised EBITDA, 84-month amortising P&I"]), 2);
  money(ws.addRow(["Buyer equity", a.requirement.equityRequired, "Sponsor equity requirement"]), 2);

  sectionRow(ws, "HOW THE EQUITY IS FUNDED", 3);
  headerRow(ws, ["Source", "Amount", "Note"]);
  money(ws.addRow(["Liquid funds", a.liquidAvailable, "Cash and realisable securities"]), 2);
  money(ws.addRow(["Property equity release", a.propertyReleaseTotal, "Both properties to 80% LVR"]), 2);
  for (const inst of b.bridge) {
    money(ws.addRow([inst.label, inst.amount, `${inst.terms}${inst.note ? ` — ${inst.note}` : ""}`]), 2);
  }
  emphasise(money(ws.addRow(["Total", a.availableToClose + a.bridgeTotal]), 2));
  money(ws.addRow(["Equity required", a.requirement.equityRequired]), 2);
  money(ws.addRow(["Headroom", a.headroom]), 2);

  sectionRow(ws, "SHORTFALL INSTRUMENTS", 3);
  headerRow(ws, ["Instrument", "Amount", "Terms"]);
  for (const inst of b.bridge) {
    money(ws.addRow([inst.label, inst.amount, inst.terms]), 2);
  }
  ws.addRow([]);
  ws.addRow(["Alternatives considered"]).font = { bold: true };
  for (const alt of b.alternativesConsidered) note(ws, `• ${alt}`, 3);

  sectionRow(ws, "SECURITY & GUARANTEE", 3);
  headerRow(ws, ["Item", "Position"]);
  ws.addRow(["Form", b.guarantee.form]);
  ws.addRow(["Limit", b.guarantee.limit]);
  ws.addRow(["Contingent liabilities", b.guarantee.contingentLiabilities]);
  ws.addRow([]);
  ws.addRow(["Supported by"]).font = { bold: true };
  for (const s of b.guarantee.supportedBy) note(ws, `• ${s}`, 3);
  ws.addRow([]);
  note(ws, b.guarantee.basisNote, 3);

  sectionRow(ws, "SEPARATE ARRANGEMENTS", 3);
  note(ws, b.superannuation.arrangement, 3);

  sectionRow(ws, "CONDITIONS PRECEDENT", 3);
  for (const cp of [
    "Satisfactory financial and tax due diligence on FY24–FY26",
    "Formal valuation of the Dandenong South premises for the separate fund contract",
    "Retention of the incumbent General Manager on agreed terms",
    "Vendor finance documented and subordinated to the senior facility",
    "Bank valuations supporting the property equity releases",
    "Executed general security agreement and share charge",
  ]) {
    note(ws, `• ${cp}`, 3);
  }
  return ws;
}

// ---------------------------------------------------------------------------
// 5 — Data room manifest
// ---------------------------------------------------------------------------

function manifestSheet(wb: ExcelJS.Workbook, generatedAt: string) {
  const ws = wb.addWorksheet("Data Room Manifest");
  widths(ws, [42, 14, 26, 28, 14]);
  titleRow(ws, "DATA ROOM MANIFEST", 5);
  ws.addRow([]);
  headerRow(ws, ["File", "Type", "Source", "Shared", "Size (KB)"]);
  for (const f of XERO_FILES) {
    ws.addRow([f.name, f.type.toUpperCase(), f.source, f.uploadedAt, f.sizeKb]);
  }
  ws.addRow([]);
  note(
    ws,
    "Source files are held read-only in the vendor's Xero tenant and are referenced here rather than embedded. The model in this workbook is derived from them.",
    5,
  );
  note(ws, `Manifest generated ${generatedAt}.`, 5);
  return ws;
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

export { SUBMISSION_FILENAME } from "./submission";

export async function buildCreditSubmissionWorkbook(
  model: FinanceModel,
  assessment: BuyerAssessment,
  generatedAt: string,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Acquired — AI Deal Engine";
  wb.company = "Acquired";
  wb.title = "Meridian Door Systems — Credit Submission";

  coverSheet(wb, model, assessment, generatedAt);
  annualSheet(wb, model);
  normalisationSheet(wb, model);
  valuationSheet(wb, model, assessment);
  monthlySheets(wb, model);
  debtSheet(wb, model);
  assumptionsSheet(wb, model);
  buyerSheet(wb, assessment);
  termSheet(wb, assessment);
  manifestSheet(wb, generatedAt);

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
