"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { HERO_ID, useDeal } from "@/components/DealProvider";
import { Chip, Panel, RadialScore, SourceChip, ThinkingSequence, flagTone } from "@/components/ui";
import { FIRMABLE_STAGES, firmable } from "@/lib/adapters/firmable";
import type { Target } from "@/lib/types";

export default function TargetsPage() {
  const router = useRouter();
  const d = useDeal();
  const [searching, setSearching] = useState(!d.searchRun);

  const finish = useCallback(async () => {
    const rows = await firmable.searchCompanies(
      d.mandate ?? {
        industry: [],
        revenueMin: 0,
        revenueMax: 0,
        ebitdaMin: 0,
        location: "Melbourne, VIC",
      },
    );
    d.setTargets(rows);
    setSearching(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.mandate]);

  useEffect(() => {
    if (!d.mandate && !d.searchRun) router.replace("/mandate");
  }, [d.mandate, d.searchRun, router]);

  if (searching) {
    return (
      <div className="p-6">
        <Panel title="Firmable" subtitle="Company intelligence — live pull">
          <ThinkingSequence stages={FIRMABLE_STAGES} onComplete={finish} />
        </Panel>
      </div>
    );
  }

  const selected = d.targets.find((t) => t.id === d.selectedTargetId) ?? null;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Target list</h1>
          <p className="text-2xs text-muted mt-0.5">
            {d.targets.length} matches ranked by desk score
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SourceChip label="FIRMABLE" />
          <SourceChip label="ASIC" />
          <SourceChip label="AMCA REGISTER" live={false} />
        </div>
      </div>

      <Panel bodyClassName="p-0" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ink-600">
                <th className="label-xs text-left px-4 py-3 w-12">#</th>
                <th className="label-xs text-left px-4 py-3">Company</th>
                <th className="label-xs text-left px-4 py-3">Suburb</th>
                <th className="label-xs text-left px-4 py-3">Sector</th>
                <th className="label-xs text-center px-4 py-3 w-24">Desk</th>
                <th className="label-xs text-center px-4 py-3 w-16">Conf.</th>
                <th className="label-xs text-left px-4 py-3">Flags</th>
                <th className="label-xs text-left px-4 py-3 w-28">Status</th>
              </tr>
            </thead>
            <tbody>
              {d.targets.map((t, i) => {
                const hero = t.id === HERO_ID;
                return (
                  <tr
                    key={t.id}
                    onClick={() => d.selectTarget(t.id)}
                    className={`cursor-pointer border-b border-ink-700/60 transition-colors ${
                      hero
                        ? "bg-mint-faint hover:bg-mint/15"
                        : "hover:bg-ink-700/60"
                    } ${d.selectedTargetId === t.id ? "bg-ink-700" : ""}`}
                  >
                    <td className="px-4 py-3 tnum text-muted">{i + 1}</td>
                    <td className="px-4 py-3">
                      <div
                        className={`font-medium ${hero ? "text-mint" : "text-bright"}`}
                      >
                        {t.companyName}
                      </div>
                      <div className="text-2xs text-muted mt-0.5">{t.website}</div>
                    </td>
                    <td className="px-4 py-3 text-muted whitespace-nowrap">
                      {t.suburb} {t.postcode}
                    </td>
                    <td className="px-4 py-3 text-muted max-w-[220px] truncate">
                      {t.sectorLane}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-center">
                        <RadialScore value={t.deskScore} size={40} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Chip tone={t.confidence === "H" ? "mint" : "neutral"}>
                        {t.confidence}
                      </Chip>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1 max-w-[280px]">
                        {t.flags.map((f) => (
                          <Chip key={f} tone={flagTone(f)}>
                            {f}
                          </Chip>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Chip
                        tone={
                          d.contacts[t.id]
                            ? "mint"
                            : hero && d.dealRoomUnlocked
                              ? "amber"
                              : "neutral"
                        }
                      >
                        {d.contacts[t.id] ? "ENRICHED" : "NEW"}
                      </Chip>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      {selected && (
        <TargetDrawer
          target={selected}
          onClose={() => d.selectTarget(null)}
          onEnrich={() => router.push(`/enrichment?target=${selected.id}`)}
        />
      )}
    </div>
  );
}

function TargetDrawer({
  target,
  onClose,
  onEnrich,
}: {
  target: Target;
  onClose: () => void;
  onEnrich: () => void;
}) {
  const rows: [string, string][] = [
    ["Registered address", `${target.suburb} ${target.state} ${target.postcode}`],
    ["Sector lane", target.sectorLane],
    ["Phone", target.phone],
    ["Website", target.website],
    ["Established", target.estYear ? String(target.estYear) : "not shown in register"],
    ["Headcount signal", target.headcountSignal],
    ["Revenue estimate", target.revenueEstimate],
    ["EBITDA estimate", target.ebitdaEstimate],
    ["Capital intensity", target.capitalIntensityNote],
    ["Date captured", target.dateCaptured],
  ];

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-ink-900/70" onClick={onClose} />
      <aside className="relative w-full max-w-lg bg-ink-850 border-l border-ink-600 overflow-y-auto animate-rise">
        <header className="sticky top-0 bg-ink-850 border-b border-ink-600 px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-bright">
              {target.companyName}
            </h2>
            <div className="flex flex-wrap gap-1 mt-2">
              {target.flags.map((f) => (
                <Chip key={f} tone={flagTone(f)}>
                  {f}
                </Chip>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <RadialScore value={target.deskScore} size={52} label="Desk" />
            <button
              className="text-muted hover:text-bright text-lg leading-none"
              onClick={onClose}
              aria-label="Close"
            >
              ×
            </button>
          </div>
        </header>

        <div className="p-6 space-y-6">
          <div>
            <div className="label-xs mb-2">Sources</div>
            <div className="flex flex-wrap gap-2">
              <SourceChip label={target.source.toUpperCase()} />
              <span className="chip border-ink-500 bg-ink-700 text-muted">
                {target.sourceUrl}
              </span>
            </div>
          </div>

          <div>
            <div className="label-xs mb-3">Register data</div>
            <dl className="space-y-2">
              {rows.map(([k, v]) => (
                <div
                  key={k}
                  className="flex justify-between gap-4 text-sm border-b border-ink-700/60 pb-2"
                >
                  <dt className="text-muted shrink-0">{k}</dt>
                  <dd className="text-bright text-right">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <div className="label-xs mb-2">Notes</div>
            <p className="text-sm text-bright/85 leading-relaxed">{target.notes}</p>
          </div>

          <button className="btn-primary w-full !py-3" onClick={onEnrich}>
            Enrich owner
          </button>
        </div>
      </aside>
    </div>
  );
}
