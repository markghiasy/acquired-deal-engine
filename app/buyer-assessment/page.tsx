"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useDeal } from "@/components/DealProvider";
import {
  Chip,
  EmptyState,
  LiveDot,
  Panel,
  StatCard,
  ThinkingSequence,
} from "@/components/ui";
import { buyersForTarget } from "@/lib/adapters/buyers";
import { EQUIFAX_STAGES, scoreFraction } from "@/lib/adapters/equifax";
import { buildBuyerAssessment, buildFundingStack } from "@/lib/buyerEngine";
import { dealRequirement } from "@/lib/dealRequirement";
import { aud, audCompact, pct } from "@/lib/format";
import { SUBMISSION_FILENAME } from "@/lib/submission";
import type { Buyer, BuyerAssessment, CreditFile } from "@/lib/types";
import creditSeed from "@/data/credit-files.json";

const HERO_TARGET = "tgt-001";

export default function BuyerAssessmentPage() {
  const router = useRouter();
  const d = useDeal();
  const [running, setRunning] = useState(false);

  const roster = buyersForTarget(HERO_TARGET);

  const runAssessment = useCallback(
    (buyer: Buyer) => {
      if (!d.financeModel) return;
      const credit = (creditSeed as Record<string, CreditFile>)[buyer.id];
      d.setBuyerAssessment(
        buildBuyerAssessment(buyer, credit, dealRequirement(d.financeModel)),
      );
      setRunning(false);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [d.financeModel],
  );

  if (!d.financeModel) {
    return (
      <div className="p-6">
        <EmptyState
          title="Buyer Assessment locked"
          body="A buyer is assessed against a modelled deal. The equity requirement doesn't exist until the finance agent has run, so work the Deal Room through first."
          action={
            <button className="btn-primary" onClick={() => router.push("/deal-room")}>
              Go to Deal Room
            </button>
          }
        />
      </div>
    );
  }

  if (running) {
    return (
      <div className="p-6">
        <Panel
          title="Buyer assessment"
          subtitle="Resolving identity, credit standing and security position"
        >
          <ThinkingSequence
            stages={EQUIFAX_STAGES}
            onComplete={() => runAssessment(roster[0])}
          />
        </Panel>
      </div>
    );
  }

  if (!d.buyerAssessment) {
    return (
      <div className="p-6">
        <Roster roster={roster} onRun={() => setRunning(true)} />
      </div>
    );
  }

  return <AssessmentView a={d.buyerAssessment} />;
}

// ---------------------------------------------------------------------------
// Roster — one-to-many by design, seeded with one
// ---------------------------------------------------------------------------

function Roster({ roster, onRun }: { roster: Buyer[]; onRun: () => void }) {
  return (
    <Panel
      title="Buyers matched to this deal"
      subtitle="Meridian Door Systems Pty Ltd — sponsor equity of $2,942,500 required"
      action={<Chip tone="neutral">{roster.length} MATCHED</Chip>}
    >
      <div className="space-y-2">
        {roster.map((b) => (
          <button
            key={b.id}
            onClick={onRun}
            className="w-full text-left flex items-center gap-4 rounded-md border border-ink-600 bg-ink-900/40 px-4 py-3.5 hover:border-ink-500 hover:bg-ink-700/40 transition-colors"
          >
            <div className="h-10 w-10 rounded-full bg-ink-700 border border-ink-500 flex items-center justify-center text-sm font-semibold text-amber shrink-0">
              {b.name
                .split(" ")
                .map((n) => n[0])
                .join("")}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-medium text-bright">{b.name}</div>
              <div className="text-2xs text-muted mt-0.5 truncate">
                {b.role} · {b.location}
              </div>
            </div>
            <span className="btn-primary !py-1.5 !px-3 !text-2xs shrink-0">
              Run assessment
            </span>
          </button>
        ))}
      </div>
      <p className="mt-4 pt-4 border-t border-ink-600 text-2xs text-muted leading-relaxed">
        A deal may be presented to several buyers, each assessed independently
        against the same equity requirement. The prototype seeds one.
      </p>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// The report
// ---------------------------------------------------------------------------

function AssessmentView({ a }: { a: BuyerAssessment }) {
  const b = a.buyer;
  const stack = buildFundingStack(a);

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-4">
          <div className="h-14 w-14 rounded-full bg-ink-700 border border-ink-500 flex items-center justify-center text-lg font-semibold text-amber shrink-0">
            {b.name
              .split(" ")
              .map((n) => n[0])
              .join("")}
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">{b.name}</h1>
            <p className="text-2xs text-muted mt-0.5">
              {b.role} · {b.location}
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              <Chip tone={a.fundedPosition === "shortfall_open" ? "risk" : "mint"}>
                {a.fundedPosition === "funded"
                  ? "FULLY FUNDED"
                  : a.fundedPosition === "shortfall_bridged"
                    ? "SHORTFALL BRIDGED"
                    : "SHORTFALL OPEN"}
              </Chip>
              <Chip tone="amber">{pct(a.equityContributionPct)} EQUITY CONTRIBUTION</Chip>
              <Chip tone="neutral">PG OFFERED</Chip>
            </div>
          </div>
        </div>
        <span className="chip border-ink-500 bg-ink-700 text-bright/80">
          <LiveDot />
          EQUIFAX · ASIC · TITLES
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Net worth" value={audCompact(a.netWorth)} sub="Assets less liabilities" />
        <StatCard
          label="Available to close"
          value={audCompact(a.availableToClose)}
          sub={`Against ${audCompact(a.requirement.equityRequired)} required`}
          tone="amber"
        />
        <StatCard
          label="Shortfall"
          value={audCompact(a.shortfall)}
          sub={`Bridged, ${aud(a.headroom)} headroom`}
          tone={a.fundedPosition === "shortfall_open" ? "neutral" : "mint"}
        />
        <StatCard
          label="Equifax score"
          value={String(a.credit.score)}
          sub={`${a.credit.band} · scale ${a.credit.scoreMin}–${a.credit.scoreMax}`}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <EconomicEquation a={a} />
        <div className="space-y-5">
          <AbilityToClose a={a} />
          <CreditStanding a={a} />
        </div>
      </div>

      <SecurityAndGuarantee a={a} />
      <TermSheet a={a} stack={stack} />
      <PackagePanel a={a} />
    </div>
  );
}

function Row({
  label,
  value,
  note,
  bold = false,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  bold?: boolean;
  tone?: "mint" | "amber" | "muted";
}) {
  const colour =
    tone === "mint"
      ? "text-mint"
      : tone === "amber"
        ? "text-amber"
        : tone === "muted"
          ? "text-muted"
          : "text-bright";
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <div className="min-w-0">
        <div className={`text-sm ${bold ? "font-semibold text-bright" : "text-bright/85"}`}>
          {label}
        </div>
        {note && <div className="text-2xs text-muted mt-0.5 leading-relaxed">{note}</div>}
      </div>
      <div className={`text-sm tnum shrink-0 ${colour} ${bold ? "font-semibold" : ""}`}>
        {value}
      </div>
    </div>
  );
}

function EconomicEquation({ a }: { a: BuyerAssessment }) {
  const b = a.buyer;
  return (
    <Panel title="Total economic equation" subtitle="Assets, liabilities and net position">
      <div className="label-xs mb-1">Assets</div>
      <div className="divide-y divide-ink-700/60">
        {b.liquid.map((l) => (
          <Row key={l.label} label={l.label} value={aud(l.value)} note={l.note} />
        ))}
        {b.properties.map((p) => (
          <Row
            key={p.label}
            label={p.label}
            value={aud(p.marketValue)}
            note={`${p.kind} · mortgage ${aud(p.mortgageBalance)}`}
          />
        ))}
        <Row
          label={b.superannuation.label}
          value={aud(b.superannuation.balance)}
          note="Counts towards net worth · excluded from cash-to-close"
          tone="muted"
        />
        {b.otherAssets.map((o) => (
          <Row key={o.label} label={o.label} value={aud(o.value)} note={o.note} />
        ))}
      </div>
      <div className="border-t border-ink-600 mt-2 pt-2">
        <Row label="Total assets" value={aud(a.totalAssets)} bold />
      </div>

      <div className="label-xs mb-1 mt-5">Liabilities</div>
      <div className="divide-y divide-ink-700/60">
        {b.liabilities.map((l) => (
          <Row key={l.label} label={l.label} value={aud(l.value)} />
        ))}
      </div>
      <div className="border-t border-ink-600 mt-2 pt-2">
        <Row label="Total liabilities" value={aud(a.totalLiabilities)} bold />
      </div>

      <div className="mt-5 rounded-md border border-mint/30 bg-mint-faint px-4 py-3">
        <Row label="Net worth" value={aud(a.netWorth)} bold tone="mint" />
      </div>

      <div className="mt-5 pt-4 border-t border-ink-600">
        <div className="label-xs mb-2">Superannuation treatment</div>
        <p className="text-2xs text-muted leading-relaxed">
          {b.superannuation.exclusionNote}
        </p>
        <p className="text-2xs text-bright/80 leading-relaxed mt-2">
          {b.superannuation.arrangement}
        </p>
      </div>
    </Panel>
  );
}

function AbilityToClose({ a }: { a: BuyerAssessment }) {
  return (
    <Panel title="Ability to close" subtitle="What the buyer can actually bring to completion">
      <div className="divide-y divide-ink-700/60">
        <Row
          label="Liquid funds"
          value={aud(a.liquidAvailable)}
          note="Cash at bank plus realisable securities"
        />
        {a.propertyReleases.map((r) => (
          <Row
            key={r.label}
            label={`Equity release — ${r.label.replace(/^.*— /, "")}`}
            value={aud(r.releasable)}
            note={`${aud(r.marketValue)} × ${(r.maxLvr * 100).toFixed(0)}% less ${aud(r.mortgageBalance)} owed`}
          />
        ))}
      </div>
      <div className="border-t border-ink-600 mt-2 pt-2">
        <Row label="Available to close" value={aud(a.availableToClose)} bold />
        <Row
          label="Equity required"
          value={aud(a.requirement.equityRequired)}
          note="Sponsor equity, mid case — read from the model"
          tone="muted"
        />
      </div>
      <div
        className={`mt-3 rounded-md border px-4 py-3 ${
          a.fundedPosition === "shortfall_open"
            ? "border-risk/30 bg-risk-faint"
            : "border-amber/30 bg-amber-faint"
        }`}
      >
        <Row
          label="Shortfall"
          value={aud(a.shortfall)}
          bold
          tone="amber"
          note={
            a.fundedPosition === "shortfall_bridged"
              ? `Bridged by ${aud(a.bridgeTotal)} of vendor finance — ${aud(a.headroom)} headroom`
              : undefined
          }
        />
      </div>
    </Panel>
  );
}

function CreditStanding({ a }: { a: BuyerAssessment }) {
  const c = a.credit;
  const frac = scoreFraction(c.score);
  const clean = c.defaults === 0 && c.judgments === 0 && c.bankruptcies === 0;

  return (
    <Panel
      title="Credit standing"
      subtitle={`${c.bureau} consumer file · retrieved ${c.reportDate}`}
      action={<Chip tone={clean ? "mint" : "risk"}>{clean ? "CLEAN FILE" : "ADVERSE"}</Chip>}
    >
      <div className="flex items-baseline gap-3">
        <span className="text-3xl font-semibold tnum text-mint">{c.score}</span>
        <span className="text-sm text-bright">{c.band}</span>
        <span className="text-2xs text-muted ml-auto tnum">
          {c.scoreMin}–{c.scoreMax}
        </span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-ink-700 overflow-hidden">
        <div
          className="h-full rounded-full bg-mint transition-[width] duration-700 ease-out"
          style={{ width: `${frac * 100}%` }}
        />
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2.5">
        {(
          [
            ["File age", `${c.fileAgeYears} years`],
            ["Enquiries (12m)", String(c.enquiries12m)],
            ["Defaults", String(c.defaults)],
            ["Judgments", String(c.judgments)],
            ["Bankruptcies", String(c.bankruptcies)],
            ["Adverse events", c.adverseEvents.length ? String(c.adverseEvents.length) : "None"],
          ] as [string, string][]
        ).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 text-sm">
            <dt className="text-muted">{k}</dt>
            <dd className="text-bright tnum">{v}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function SecurityAndGuarantee({ a }: { a: BuyerAssessment }) {
  const g = a.buyer.guarantee;
  return (
    <Panel
      title="Security position & personal guarantee"
      subtitle="What is left to secure once the equity release is drawn"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-6">
        <div className="min-w-0">
          <div className="overflow-x-auto">
            <table className="fin-table">
              <thead>
                <tr>
                  <th className="text-left">Property</th>
                  <th>Value</th>
                  <th>Debt after release</th>
                  <th>LVR</th>
                  <th>Headroom</th>
                </tr>
              </thead>
              <tbody>
                {a.propertyReleases.map((r) => (
                  <tr key={r.label}>
                    <td className="row-label">{r.label.replace(/^.*— /, "")}</td>
                    <td>{aud(r.marketValue)}</td>
                    <td>{aud(r.postReleaseDebt)}</td>
                    <td>{pct(r.postReleaseLvr)}</td>
                    <td className={r.residualHeadroom === 0 ? "text-amber" : ""}>
                      {aud(r.residualHeadroom)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 rounded-md border border-amber/30 bg-amber-faint px-4 py-3 flex items-baseline justify-between gap-4">
            <span className="text-sm font-semibold text-bright">
              Unencumbered security headroom
            </span>
            <span className="text-sm font-semibold tnum text-amber">
              {aud(a.unencumberedSecurityHeadroom)}
            </span>
          </div>

          <p className="text-2xs text-muted leading-relaxed mt-4">{g.basisNote}</p>
        </div>

        <div className="rounded-md border border-ink-600 bg-ink-900/40 p-4">
          <div className="label-xs mb-2.5">Guarantee offered</div>
          <div className="text-sm text-bright font-medium">{g.form}</div>
          <div className="text-2xs text-muted mt-1">{g.limit}</div>

          <div className="label-xs mt-4 mb-2">Supported by</div>
          <ul className="space-y-1.5">
            {g.supportedBy.map((s) => (
              <li key={s} className="flex gap-2 text-2xs text-bright/85 leading-relaxed">
                <span className="text-mint shrink-0">✓</span>
                {s}
              </li>
            ))}
          </ul>

          <div className="label-xs mt-4 mb-1.5">Contingent liabilities</div>
          <p className="text-2xs text-muted leading-relaxed">
            {g.contingentLiabilities}
          </p>
        </div>
      </div>
    </Panel>
  );
}

function TermSheet({
  a,
  stack,
}: {
  a: BuyerAssessment;
  stack: ReturnType<typeof buildFundingStack>;
}) {
  const b = a.buyer;
  return (
    <Panel
      title="Term sheet addendum"
      subtitle="Deal dynamics unique to this buyer"
      action={<Chip tone="neutral">INDICATIVE · NON-BINDING</Chip>}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-6">
        <div>
          <div className="label-xs mb-2">Funding stack</div>
          <div className="divide-y divide-ink-700/60">
            {stack.rows.map((r) => (
              <Row
                key={r.label}
                label={r.label}
                value={aud(r.value)}
                note={r.party}
                tone={r.party === "Bridge" ? "amber" : undefined}
              />
            ))}
          </div>
          <div className="border-t border-ink-600 mt-2 pt-2">
            <Row label="Total funding" value={aud(stack.totalFunding)} bold />
            <Row label="Total uses" value={aud(stack.totalUses)} tone="muted" />
            <Row label="Surplus" value={aud(stack.surplus)} tone="mint" />
          </div>
        </div>

        <div>
          <div className="label-xs mb-2">Shortfall instruments</div>
          {b.bridge.map((inst) => (
            <div
              key={inst.label}
              className="rounded-md border border-amber/30 bg-amber-faint px-4 py-3 mb-3"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-bright font-medium">{inst.label}</span>
                <span className="text-sm tnum text-amber font-semibold">
                  {aud(inst.amount)}
                </span>
              </div>
              <div className="text-2xs text-muted mt-1.5 leading-relaxed">
                {inst.terms}
              </div>
              {inst.note && (
                <div className="text-2xs text-bright/70 mt-1.5 leading-relaxed">
                  {inst.note}
                </div>
              )}
            </div>
          ))}

          <div className="label-xs mb-2 mt-4">Alternatives considered</div>
          <ul className="space-y-1.5">
            {b.alternativesConsidered.map((alt) => (
              <li key={alt} className="flex gap-2 text-2xs text-muted leading-relaxed">
                <span className="shrink-0">—</span>
                {alt}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-ink-600">
        <div className="label-xs mb-2">Separate arrangements</div>
        <p className="text-2xs text-bright/80 leading-relaxed">
          {b.superannuation.arrangement}
        </p>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------------------
// The last mile
// ---------------------------------------------------------------------------

const PACKAGE_STAGES = [
  { label: "Assembling credit submission…", ms: 700 },
  { label: "Appending buyer assessment profile…", ms: 750 },
  { label: "Appending term sheet addendum…", ms: 700 },
  { label: "Writing data room manifest…", ms: 650 },
  { label: "Workbook ready", ms: 500 },
];

function PackagePanel({ a }: { a: BuyerAssessment }) {
  const d = useDeal();
  const [packing, setPacking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const download = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/credit-submission?target=${a.buyer.targetId}`);
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = SUBMISSION_FILENAME;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      d.markPackaged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Download failed");
    } finally {
      setPacking(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.buyer.targetId]);

  return (
    <Panel
      title="Package credit submission"
      subtitle="Deal, buyer and term sheet in one workbook"
      action={
        d.submissionPackaged ? (
          <Chip tone="mint">PACKAGED</Chip>
        ) : (
          <Chip tone="amber">HUMAN GATE</Chip>
        )
      }
    >
      {packing ? (
        <ThinkingSequence stages={PACKAGE_STAGES} onComplete={download} />
      ) : (
        <div className="flex items-center justify-between gap-6 flex-wrap">
          <div className="min-w-0 max-w-xl">
            <p className="text-sm text-bright/85 leading-relaxed">
              Downloads a single workbook containing the credit submission and
              financial model, the buyer assessment profile, the term sheet
              addendum and the data room manifest.
            </p>
            <p className="text-2xs text-muted leading-relaxed mt-2">
              The file is generated to your machine. Nothing is transmitted to a
              bank or any third party — sending remains a human action.
            </p>
            {d.submissionPackaged && (
              <p className="text-2xs text-mint leading-relaxed mt-2">
                ✓ Downloaded as {SUBMISSION_FILENAME}
              </p>
            )}
            {error && (
              <p className="text-2xs text-risk leading-relaxed mt-2">
                Package failed: {error}
              </p>
            )}
          </div>
          <button
            className="btn-primary shrink-0"
            onClick={() => setPacking(true)}
          >
            {d.submissionPackaged ? "Download again" : "Package & download"}
          </button>
        </div>
      )}
    </Panel>
  );
}
