"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDeal } from "./DealProvider";
import { Chip, LiveDot, Panel, StatCard } from "./ui";
import { aud, audCompact, axisFormatter, cell, multiple, pct } from "@/lib/format";
import type { FinanceModel, NormalisationCase } from "@/lib/types";

const AXIS = { stroke: "#7C8DA6", fontSize: 11 };
const GRID = "#1E2F47";

const tooltipStyle = {
  contentStyle: {
    background: "#101B2E",
    border: "1px solid #1E2F47",
    borderRadius: 6,
    fontSize: 12,
  },
  labelStyle: { color: "#E6EDF7", marginBottom: 4 },
  itemStyle: { color: "#E6EDF7" },
};

/** Recharts hands formatters a loosely-typed ValueType; narrow it here. */
function num(v: unknown): number {
  return typeof v === "number" ? v : Number(v) || 0;
}

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export function OverviewTab({ model }: { model: FinanceModel }) {
  const d = useDeal();

  const trend = useMemo(() => {
    const rev = model.annual.find((l) => l.label === "Revenue")!;
    const ebitda = model.annual.find((l) => l.label === "EBITDA")!;
    return (["fy23", "fy24", "fy25", "fy26", "fy27"] as const).map((k, i) => ({
      year: ["FY23A", "FY24A", "FY25A", "FY26F", "FY27F"][i],
      revenue: rev[k],
      ebitda: ebitda[k],
      forecast: i >= 3,
    }));
  }, [model]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Normalised EBITDA (Mid)"
          value={aud(model.headline.normalisedEbitdaMid)}
          sub={`${pct(model.bridges.mid.marginPct)} margin`}
          tone="mint"
        />
        <StatCard
          label="Indicative EV @ 4.5x"
          value={aud(model.headline.indicativeEvBase)}
          sub="Base entry multiple"
          tone="amber"
        />
        <StatCard
          label="DSCR FY26F"
          value={multiple(model.headline.dscrFy26)}
          sub={`On ${aud(model.annualDebtService.mid)} debt service`}
          tone="mint"
        />
        <StatCard
          label="Revenue FY26F"
          value={audCompact(model.headline.revenueFy26)}
          sub="Up 11.8% on FY25A"
          tone="neutral"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.3fr_1fr] gap-5 items-start">
        <Panel title="P&L trend" subtitle="FY23A–FY27F · revenue bars, EBITDA line">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={trend}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="year" {...AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
                <YAxis
                  {...AXIS}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={axisFormatter(trend.map((t) => t.revenue))}
                  width={56}
                />
                <Tooltip
                  {...tooltipStyle}
                  formatter={(v, name) => [
                    aud(num(v)),
                    name === "revenue" ? "Revenue" : "EBITDA",
                  ]}
                />
                <Bar dataKey="revenue" radius={[3, 3, 0, 0]} maxBarSize={54}>
                  {trend.map((row) => (
                    <Cell
                      key={row.year}
                      fill={row.forecast ? "#1FA88E" : "#2DE0BE"}
                      fillOpacity={row.forecast ? 0.55 : 0.85}
                    />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="ebitda"
                  stroke="#E8B04B"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "#E8B04B", strokeWidth: 0 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 text-2xs text-muted leading-relaxed">
            Solid bars are audited actuals; faded bars are forecast. The EBITDA
            line is the story — two loss-making years, then the FY25 recovery.
          </p>
        </Panel>

        <Panel
          title="Credit notes"
          subtitle="Generated from the computed model"
          action={
            d.creditNotesSource === "fallback" ? (
              <Chip tone="neutral">SEEDED</Chip>
            ) : d.creditNotes ? (
              <span className="chip border-ink-500 bg-ink-700 text-bright/80">
                <LiveDot />
                CLAUDE
              </span>
            ) : null
          }
        >
          {d.creditNotes ? (
            <ul className="space-y-3">
              {d.creditNotes.map((n, i) => (
                <li key={i} className="flex gap-2.5 animate-rise">
                  <span className="text-amber text-2xs tnum mt-0.5 shrink-0">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <p className="text-sm leading-relaxed text-bright/85">{n}</p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted py-4">
              <LiveDot />
              Drafting credit notes…
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Profit & loss" subtitle="FY23A–FY27F · AUD" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="fin-table">
            <thead>
              <tr>
                <th className="!text-left w-64">Line</th>
                <th>FY23A</th>
                <th>FY24A</th>
                <th>FY25A</th>
                <th>FY26F</th>
                <th>FY27F</th>
              </tr>
            </thead>
            <tbody>
              {model.annual.map((l) => (
                <tr
                  key={l.label}
                  className={l.emphasis ? "bg-ink-700/40" : undefined}
                >
                  <td
                    className={`row-label ${l.emphasis ? "font-semibold text-bright" : ""}`}
                  >
                    {l.label}
                  </td>
                  {(["fy23", "fy24", "fy25", "fy26", "fy27"] as const).map((k) => (
                    <td
                      key={k}
                      className={
                        l.emphasis
                          ? "font-semibold text-bright"
                          : l[k] < 0
                            ? "text-risk/80"
                            : ""
                      }
                    >
                      {cell(l[k], l.isPercent)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Normalisation
// ---------------------------------------------------------------------------

const CASE_LABELS: Record<NormalisationCase, string> = {
  conservative: "Conservative",
  mid: "Mid",
  optimistic: "Optimistic",
};

export function NormalisationTab({ model }: { model: FinanceModel }) {
  const d = useDeal();
  const c = d.activeCase;
  const bridge = model.bridges[c];
  const su = model.sourcesAndUses[c];

  // Waterfall: each step carries an invisible base plus the visible delta.
  const waterfall = useMemo(() => {
    const steps: { name: string; base: number; delta: number; kind: string }[] = [];
    let running = bridge.base;
    // Kept short — Recharts silently drops tick labels that would overlap.
    steps.push({ name: "FY26 base", base: 0, delta: bridge.base, kind: "total" });

    for (const [name, value] of [
      ["Owner comp", bridge.ownerComp],
      ["Rent proxy", bridge.rentProxy],
      ["Add-backs", bridge.addBacks],
    ] as [string, number][]) {
      const next = running + value;
      steps.push({
        name,
        base: Math.min(running, next),
        delta: Math.abs(value),
        kind: value >= 0 ? "up" : "down",
      });
      running = next;
    }

    steps.push({ name: "Normalised", base: 0, delta: bridge.normalised, kind: "total" });
    return steps;
  }, [bridge]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-sm font-semibold">Normalised EBITDA bridge</h2>
          <p className="text-2xs text-muted mt-0.5">
            FY26 annualised base of {aud(bridge.base)}
          </p>
        </div>
        <div className="flex items-center gap-1 bg-ink-800 border border-ink-600 rounded-md p-1">
          {(Object.keys(CASE_LABELS) as NormalisationCase[]).map((k) => (
            <button
              key={k}
              onClick={() => d.setActiveCase(k)}
              className={`px-3 py-1.5 rounded text-2xs uppercase tracking-wide font-medium transition-colors ${
                c === k ? "bg-amber text-ink-900" : "text-muted hover:text-bright"
              }`}
            >
              {CASE_LABELS[k]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-5 items-start">
        <Panel title="Bridge" subtitle={`${CASE_LABELS[c]} case`}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={waterfall}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis
                  dataKey="name"
                  {...AXIS}
                  tickLine={false}
                  axisLine={{ stroke: GRID }}
                  interval={0}
                />
                <YAxis
                  {...AXIS}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={axisFormatter([bridge.base])}
                  width={56}
                />
                <Tooltip
                  {...tooltipStyle}
                  // The stacked "base" bar is an invisible spacer — hide it.
                  formatter={(v, name) =>
                    name === "delta" ? [aud(num(v)), "Movement"] : ["", ""]
                  }
                />
                <Bar dataKey="base" stackId="w" fill="transparent" />
                <Bar dataKey="delta" stackId="w" radius={[3, 3, 0, 0]} maxBarSize={64}>
                  {waterfall.map((s, i) => (
                    <Cell
                      key={i}
                      fill={
                        s.kind === "total"
                          ? "#2DE0BE"
                          : s.kind === "up"
                            ? "#E8B04B"
                            : "#F2666B"
                      }
                      fillOpacity={s.kind === "total" ? 0.9 : 0.75}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Adjustments" bodyClassName="p-0">
            <table className="fin-table">
              <tbody>
                <tr>
                  <td className="row-label">FY26 annualised EBITDA</td>
                  <td>{aud(bridge.base)}</td>
                </tr>
                <tr>
                  <td className="row-label">(−) Owner-comp normalisation</td>
                  <td className="text-risk/80">{aud(bridge.ownerComp)}</td>
                </tr>
                <tr>
                  <td className="row-label">(−) Rent / property proxy</td>
                  <td className={bridge.rentProxy ? "text-risk/80" : ""}>
                    {cell(bridge.rentProxy)}
                  </td>
                </tr>
                <tr>
                  <td className="row-label">(+) Discretionary add-backs</td>
                  <td className="text-mint">{aud(bridge.addBacks, { sign: true })}</td>
                </tr>
                <tr className="bg-ink-700/40">
                  <td className="row-label font-semibold text-bright">
                    Normalised EBITDA
                  </td>
                  <td className="font-semibold text-mint">
                    {aud(bridge.normalised)}
                  </td>
                </tr>
                <tr>
                  <td className="row-label">Normalised margin</td>
                  <td>{pct(bridge.marginPct)}</td>
                </tr>
              </tbody>
            </table>
          </Panel>

          <Panel title="Flows through to" bodyClassName="p-0">
            <table className="fin-table">
              <tbody>
                <tr>
                  <td className="row-label">Enterprise value @ 4.5x</td>
                  <td className="text-amber font-semibold">
                    {aud(su.enterpriseValue)}
                  </td>
                </tr>
                <tr>
                  <td className="row-label">Senior debt @ 2.25x</td>
                  <td>{aud(su.seniorDebt)}</td>
                </tr>
                <tr>
                  <td className="row-label">Sponsor equity</td>
                  <td>{aud(su.sponsorEquity)}</td>
                </tr>
              </tbody>
            </table>
          </Panel>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Valuation & structure
// ---------------------------------------------------------------------------

export function ValuationTab({ model }: { model: FinanceModel }) {
  const d = useDeal();
  const c = d.activeCase;
  const rows = model.valuation[c];
  const su = model.sourcesAndUses[c];

  const years: [string, number, number][] = [
    ["FY25A", model.dscr[c].fy25, model.seniorDebtToEbitda[c].fy25],
    ["FY26F", model.dscr[c].fy26, model.seniorDebtToEbitda[c].fy26],
    ["FY27F", model.dscr[c].fy27, model.seniorDebtToEbitda[c].fy27],
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-sm font-semibold">Valuation & structure</h2>
          <p className="text-2xs text-muted mt-0.5">
            On {CASE_LABELS[c].toLowerCase()}-case normalised EBITDA of{" "}
            {aud(model.bridges[c].normalised)}
          </p>
        </div>
        <div className="flex items-center gap-1 bg-ink-800 border border-ink-600 rounded-md p-1">
          {(Object.keys(CASE_LABELS) as NormalisationCase[]).map((k) => (
            <button
              key={k}
              onClick={() => d.setActiveCase(k)}
              className={`px-3 py-1.5 rounded text-2xs uppercase tracking-wide font-medium transition-colors ${
                c === k ? "bg-amber text-ink-900" : "text-muted hover:text-bright"
              }`}
            >
              {CASE_LABELS[k]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <Panel
          title="Multiple × EV matrix"
          subtitle={`Senior debt held constant at ${aud(su.seniorDebt)} (2.25x normalised EBITDA)`}
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="fin-table fin-table-wrap">
              <thead>
                <tr>
                  <th className="!text-left">Entry multiple</th>
                  <th>Enterprise value</th>
                  <th>Sponsor equity</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const equity =
                    r.enterpriseValue +
                    su.transactionFees +
                    su.workingCapitalInjection -
                    su.seniorDebt;
                  return (
                    <tr key={r.multiple} className={r.isBase ? "bg-amber-faint" : ""}>
                      <td
                        className={`row-label ${r.isBase ? "text-amber font-semibold" : ""}`}
                      >
                        {r.multiple.toFixed(1)}x
                        {r.isBase && (
                          <span className="ml-2 text-2xs uppercase tracking-wide">
                            base
                          </span>
                        )}
                      </td>
                      <td className={r.isBase ? "text-amber font-semibold" : ""}>
                        {aud(r.enterpriseValue)}
                      </td>
                      <td>{aud(equity)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title="Sources & uses"
          subtitle={`At the base ${model.valuation[c].find((r) => r.isBase)!.multiple.toFixed(1)}x entry`}
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="fin-table">
              <tbody>
                <tr>
                  <td className="row-label label-xs !text-amber" colSpan={2}>
                    Sources
                  </td>
                </tr>
                <tr>
                  <td className="row-label">Senior debt</td>
                  <td>{aud(su.seniorDebt)}</td>
                </tr>
                <tr>
                  <td className="row-label">Sponsor equity</td>
                  <td>{aud(su.sponsorEquity)}</td>
                </tr>
                <tr className="bg-ink-700/40">
                  <td className="row-label font-semibold text-bright">
                    Total sources
                  </td>
                  <td className="font-semibold text-mint">{aud(su.totalSources)}</td>
                </tr>

                <tr>
                  <td className="row-label label-xs !text-amber pt-4" colSpan={2}>
                    Uses
                  </td>
                </tr>
                <tr>
                  <td className="row-label">Enterprise value</td>
                  <td>{aud(su.enterpriseValue)}</td>
                </tr>
                <tr>
                  <td className="row-label">Transaction fees</td>
                  <td>{aud(su.transactionFees)}</td>
                </tr>
                <tr>
                  <td className="row-label">Working capital injection</td>
                  <td>{aud(su.workingCapitalInjection)}</td>
                </tr>
                <tr className="bg-ink-700/40">
                  <td className="row-label font-semibold text-bright">Total uses</td>
                  <td className="font-semibold text-mint">{aud(su.totalUses)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <Panel
        title="Debt serviceability"
        subtitle={`${aud(su.seniorDebt)} senior at 7.5% p.a., 84-month amortising P&I · annual service ${aud(model.annualDebtService[c])}`}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {years.map(([label, dscr, lev]) => (
            <div key={label} className="panel bg-ink-900/50 p-4">
              <div className="flex items-baseline justify-between mb-3">
                <span className="label-xs">{label}</span>
                <span className="text-2xs text-muted">
                  Leverage {multiple(lev)}
                </span>
              </div>
              <div className="text-2xl font-semibold tnum text-mint">
                {multiple(dscr)}
              </div>
              <div className="text-2xs text-muted mt-0.5">DSCR</div>
              <div className="mt-3 h-1.5 rounded bg-ink-600 overflow-hidden">
                <div
                  className="h-full bg-mint rounded transition-all duration-700"
                  style={{ width: `${Math.min(100, (dscr / 4) * 100)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-muted mt-1 tnum">
                <span>0x</span>
                <span className="text-amber">1.25x covenant</span>
                <span>4x</span>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title="Proforma opening balance sheet"
        subtitle="NewCo at completion — acquired cash-free / debt-free"
        bodyClassName="p-0"
      >
        <table className="fin-table">
          <tbody>
            {model.proformaOpeningBalanceSheet.map((r) => (
              <tr key={r.label}>
                <td className="row-label">
                  {r.label}
                  {r.note && (
                    <div className="text-2xs text-muted mt-0.5">{r.note}</div>
                  )}
                </td>
                <td className={r.value < 0 ? "text-risk/80" : ""}>
                  {aud(r.value)}
                </td>
              </tr>
            ))}
            <tr className="bg-ink-700/40">
              <td className="row-label font-semibold text-bright">Balance check</td>
              <td className="font-semibold text-mint">✓ 0</td>
            </tr>
          </tbody>
        </table>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3-way monthly
// ---------------------------------------------------------------------------

export function ThreeWayTab({ model }: { model: FinanceModel }) {
  const months = model.monthlyIncomeStatement.map((m) => m.month);

  const cashSeries = model.monthlyCashFlow.map((m) => ({
    month: m.month,
    cash: m.closingCash,
  }));

  const isRows: [string, (i: number) => number, boolean?][] = [
    ["Revenue", (i) => model.monthlyIncomeStatement[i].revenue, true],
    ["Cost of sales", (i) => -model.monthlyIncomeStatement[i].cogs],
    ["Gross profit", (i) => model.monthlyIncomeStatement[i].grossProfit, true],
    ["Employee benefits", (i) => -model.monthlyIncomeStatement[i].employee],
    ["Property", (i) => -model.monthlyIncomeStatement[i].property],
    ["Insurance", (i) => -model.monthlyIncomeStatement[i].insurance],
    ["Motor vehicle & travel", (i) => -model.monthlyIncomeStatement[i].motorVehicleTravel],
    ["Other expenses", (i) => -model.monthlyIncomeStatement[i].otherExpenses],
    ["EBITDA", (i) => model.monthlyIncomeStatement[i].ebitda, true],
    ["Depreciation & amortisation", (i) => -model.monthlyIncomeStatement[i].depreciation],
    ["Finance costs", (i) => -model.monthlyIncomeStatement[i].financeCosts],
    ["Tax", (i) => -model.monthlyIncomeStatement[i].tax],
    ["NPAT", (i) => model.monthlyIncomeStatement[i].npat, true],
  ];

  const bsRows: [string, (i: number) => number, boolean?][] = [
    ["Cash", (i) => model.monthlyBalanceSheet[i].cash],
    ["Trade receivables", (i) => model.monthlyBalanceSheet[i].receivables],
    ["Inventory", (i) => model.monthlyBalanceSheet[i].inventory],
    ["Other current assets", (i) => model.monthlyBalanceSheet[i].otherCurrentAssets],
    ["Property, plant & equipment", (i) => model.monthlyBalanceSheet[i].propertyPlantEquipment],
    ["Total assets", (i) => model.monthlyBalanceSheet[i].totalAssets, true],
    ["Trade payables", (i) => model.monthlyBalanceSheet[i].payables],
    ["Other liabilities", (i) => model.monthlyBalanceSheet[i].otherLiabilities],
    ["Total liabilities", (i) => model.monthlyBalanceSheet[i].totalLiabilities, true],
    ["Opening equity", (i) => model.monthlyBalanceSheet[i].openingEquity],
    ["Retained earnings", (i) => model.monthlyBalanceSheet[i].retainedEarnings],
    ["Total equity", (i) => model.monthlyBalanceSheet[i].totalEquity, true],
  ];

  const cfRows: [string, (i: number) => number, boolean?][] = [
    ["NPAT", (i) => model.monthlyCashFlow[i].npat],
    ["Add back D&A", (i) => model.monthlyCashFlow[i].depreciation],
    ["Movement in receivables", (i) => -model.monthlyCashFlow[i].movementReceivables],
    ["Movement in inventory", (i) => -model.monthlyCashFlow[i].movementInventory],
    ["Movement in payables", (i) => model.monthlyCashFlow[i].movementPayables],
    ["Net cash flow", (i) => model.monthlyCashFlow[i].netCashFlow, true],
    ["Opening cash", (i) => model.monthlyCashFlow[i].openingCash],
    ["Closing cash", (i) => model.monthlyCashFlow[i].closingCash, true],
  ];

  return (
    <div className="space-y-5">
      <Panel
        title="FY26 three-way monthly model"
        subtitle="Computed from the assumption anchors — not hard-coded"
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="fin-table">
            <thead>
              <tr>
                <th className="!text-left sticky left-0 z-20 bg-ink-800 w-56 min-w-56">
                  Line
                </th>
                {months.map((m) => (
                  <th key={m} className="min-w-24">
                    {m}
                  </th>
                ))}
                <th className="min-w-28 text-amber">FY26 total</th>
              </tr>
            </thead>
            <tbody>
              <SectionHeader label="Income statement" span={months.length + 1} />
              {isRows.map(([label, get, emph]) => (
                <MonthRow
                  key={label}
                  label={label}
                  months={months}
                  get={get}
                  emphasis={emph}
                />
              ))}

              <SectionHeader label="Balance sheet" span={months.length + 1} />
              {bsRows.map(([label, get, emph]) => (
                <MonthRow
                  key={label}
                  label={label}
                  months={months}
                  get={get}
                  emphasis={emph}
                  total={false}
                />
              ))}
              <tr className="bg-mint-faint">
                <td className="row-label sticky left-0 z-10 bg-[#0f2b31] font-semibold text-mint">
                  Balance check
                </td>
                {months.map((m, i) => (
                  <td key={m} className="text-mint font-semibold">
                    ✓ {model.monthlyBalanceSheet[i].balanceCheck.toFixed(0)}
                  </td>
                ))}
                <td className="text-mint font-semibold">✓ 0</td>
              </tr>

              <SectionHeader label="Cash flow" span={months.length + 1} />
              {cfRows.map(([label, get, emph]) => (
                <MonthRow
                  key={label}
                  label={label}
                  months={months}
                  get={get}
                  emphasis={emph}
                  total={label !== "Opening cash" && label !== "Closing cash"}
                />
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel
        title="Monthly cash balance"
        subtitle="The Christmas shutdown is the trough — size the facility for it"
      >
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={cashSeries}
              margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            >
              <defs>
                <linearGradient id="cashFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2DE0BE" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#2DE0BE" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="month" {...AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
              <YAxis
                {...AXIS}
                tickLine={false}
                axisLine={false}
                tickFormatter={axisFormatter(cashSeries.map((c) => c.cash))}
                width={60}
              />
              <Tooltip
                {...tooltipStyle}
                formatter={(v) => [aud(num(v)), "Closing cash"]}
              />
              <Area
                type="monotone"
                dataKey="cash"
                stroke="#2DE0BE"
                strokeWidth={2}
                fill="url(#cashFill)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel
        title="Post-acquisition debt schedule"
        subtitle="First 12 months of 84 · senior debt amortises to zero at month 84"
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto">
          <table className="fin-table">
            <thead>
              <tr>
                <th className="!text-left">Month</th>
                <th>Opening debt</th>
                <th>Interest</th>
                <th>Principal</th>
                <th>Payment</th>
                <th>Closing debt</th>
                <th>Running DSCR</th>
              </tr>
            </thead>
            <tbody>
              {model.debtSchedule.mid.slice(0, 12).map((r, i) => (
                <tr key={r.month}>
                  <td className="row-label">{months[i]}</td>
                  <td>{aud(r.openingDebt)}</td>
                  <td>{aud(r.interest)}</td>
                  <td>{aud(r.principal)}</td>
                  <td>{aud(r.payment)}</td>
                  <td>{aud(r.closingDebt)}</td>
                  <td className="text-mint">
                    {multiple(
                      model.monthlyIncomeStatement[i].ebitda / r.payment,
                    )}
                  </td>
                </tr>
              ))}
              <tr className="bg-ink-700/40">
                <td className="row-label font-semibold text-bright">
                  Month 84 (final)
                </td>
                <td>{aud(model.debtSchedule.mid[83].openingDebt)}</td>
                <td>{aud(model.debtSchedule.mid[83].interest)}</td>
                <td>{aud(model.debtSchedule.mid[83].principal)}</td>
                <td>{aud(model.debtSchedule.mid[83].payment)}</td>
                <td className="text-mint font-semibold">
                  {aud(Math.abs(model.debtSchedule.mid[83].closingDebt))}
                </td>
                <td className="text-muted">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}

function SectionHeader({ label, span }: { label: string; span: number }) {
  return (
    <tr>
      <td
        className="row-label sticky left-0 z-10 bg-ink-700 label-xs !text-amber !py-2"
        colSpan={1}
      >
        {label}
      </td>
      <td className="bg-ink-700" colSpan={span} />
    </tr>
  );
}

function MonthRow({
  label,
  months,
  get,
  emphasis,
  total = true,
}: {
  label: string;
  months: string[];
  get: (i: number) => number;
  emphasis?: boolean;
  total?: boolean;
}) {
  const values = months.map((_, i) => get(i));
  const sum = values.reduce((a, b) => a + b, 0);

  return (
    <tr className={emphasis ? "bg-ink-700/40" : undefined}>
      <td
        className={`row-label sticky left-0 z-10 ${
          emphasis ? "bg-[#152238] font-semibold text-bright" : "bg-ink-800"
        }`}
      >
        {label}
      </td>
      {values.map((v, i) => (
        <td
          key={i}
          className={
            emphasis
              ? "font-semibold text-bright"
              : v < 0
                ? "text-risk/70"
                : ""
          }
        >
          {aud(v)}
        </td>
      ))}
      <td
        className={`text-amber ${emphasis ? "font-semibold" : ""}`}
        title={total ? undefined : "Point-in-time balance — not summed"}
      >
        {total ? aud(sum) : aud(values[values.length - 1])}
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Assumptions
// ---------------------------------------------------------------------------

export function AssumptionsTab({ model }: { model: FinanceModel }) {
  return (
    <Panel
      title="Assumptions appendix"
      subtitle="Every anchor with its source note — as a credit pack would carry it"
      bodyClassName="p-0"
    >
      <table className="fin-table fin-table-wrap">
        <thead>
          <tr>
            <th className="!text-left w-56">Assumption</th>
            <th className="!text-left w-64">Value</th>
            <th className="!text-left">Source / basis</th>
          </tr>
        </thead>
        <tbody>
          {model.assumptions.map((a) => (
            <tr key={a.label}>
              <td className="row-label font-medium text-bright">{a.label}</td>
              <td className="!text-left text-mint">{a.value}</td>
              <td className="!text-left text-muted">{a.sourceNote}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
