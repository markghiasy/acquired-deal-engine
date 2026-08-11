"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useDeal } from "@/components/DealProvider";
import {
  AssumptionsTab,
  NormalisationTab,
  OverviewTab,
  ThreeWayTab,
  ValuationTab,
} from "@/components/dashboard";
import { Chip, EmptyState, LiveDot, Panel, ThinkingSequence } from "@/components/ui";
import {
  FINANCE_AGENT_STAGES,
  XERO_FILES,
  XERO_FILE_ARRIVAL_MS,
} from "@/lib/adapters/xero";
import { buildFinanceModel } from "@/lib/financeEngine";
import type { DataRoomFile } from "@/lib/types";

type Tab = "overview" | "normalisation" | "valuation" | "threeway" | "assumptions";

const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "normalisation", label: "Normalisation" },
  { id: "valuation", label: "Valuation & structure" },
  { id: "threeway", label: "3-Way Monthly" },
  { id: "assumptions", label: "Assumptions" },
];

export default function DealRoomPage() {
  const router = useRouter();
  const d = useDeal();
  const [tab, setTab] = useState<Tab>("overview");
  const [running, setRunning] = useState(false);

  // Files land one at a time so the data room visibly fills.
  useEffect(() => {
    if (!d.dealRoomUnlocked) return;
    if (d.landedFiles.length >= XERO_FILES.length) return;
    const next = XERO_FILES[d.landedFiles.length];
    const t = setTimeout(() => d.landFile(next), XERO_FILE_ARRIVAL_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.dealRoomUnlocked, d.landedFiles.length]);

  const finishAgent = useCallback(() => {
    const model = buildFinanceModel();
    d.setFinanceModel(model);
    setRunning(false);

    // Credit notes are generated from the computed model, after it exists.
    fetch("/api/credit-notes", { method: "POST" })
      .then((r) => r.json())
      .then((data: { notes: string[]; source: "live" | "fallback" }) =>
        d.setCreditNotes(data.notes, data.source),
      )
      .catch(() => d.setCreditNotes([], "fallback"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!d.dealRoomUnlocked) {
    return (
      <div className="p-6">
        <EmptyState
          title="Deal Room locked"
          body="The data room opens when the target fulfils the RFI. Work the outreach thread through to the Xero share event."
          action={
            <button className="btn-primary" onClick={() => router.push("/outreach")}>
              Go to Outreach
            </button>
          }
        />
      </div>
    );
  }

  const allLanded = d.landedFiles.length >= XERO_FILES.length;

  return (
    <div className="p-6 space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-[340px_1fr] gap-5 items-start">
        <DataRoom
          files={d.landedFiles}
          allLanded={allLanded}
          modelled={Boolean(d.financeModel)}
          running={running}
          onRun={() => setRunning(true)}
          onAssessBuyer={() => router.push("/buyer-assessment")}
        />

        <div className="min-w-0">
          {running ? (
            <Panel title="Finance agent" subtitle="Building the model">
              <ThinkingSequence
                stages={FINANCE_AGENT_STAGES}
                onComplete={finishAgent}
              />
            </Panel>
          ) : d.financeModel ? (
            <div className="space-y-4">
              <div className="flex items-center gap-1 bg-ink-800 border border-ink-600 rounded-md p-1 overflow-x-auto">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`px-3 py-1.5 rounded text-2xs uppercase tracking-wide font-medium whitespace-nowrap transition-colors ${
                      tab === t.id
                        ? "bg-ink-600 text-bright"
                        : "text-muted hover:text-bright"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {tab === "overview" && <OverviewTab model={d.financeModel} />}
              {tab === "normalisation" && <NormalisationTab model={d.financeModel} />}
              {tab === "valuation" && <ValuationTab model={d.financeModel} />}
              {tab === "threeway" && <ThreeWayTab model={d.financeModel} />}
              {tab === "assumptions" && <AssumptionsTab model={d.financeModel} />}
            </div>
          ) : (
            <EmptyState
              title="Files received"
              body="Three years of financials are in the data room. Run the finance agent to build the model."
              action={
                <button
                  className="btn-primary"
                  disabled={!allLanded}
                  onClick={() => setRunning(true)}
                >
                  Run Finance Agent
                </button>
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}

function DataRoom({
  files,
  allLanded,
  modelled,
  running,
  onRun,
  onAssessBuyer,
}: {
  files: DataRoomFile[];
  allLanded: boolean;
  modelled: boolean;
  running: boolean;
  onRun: () => void;
  onAssessBuyer: () => void;
}) {
  return (
    <Panel
      title="Data room"
      subtitle="Meridian Door Systems Pty Ltd"
      action={<Chip tone="mint">READ-ONLY</Chip>}
    >
      <div className="rounded-md border border-ink-600 bg-ink-900/50 p-3 mb-4">
        <div className="flex items-center gap-2 mb-1.5">
          <span className="h-5 w-5 rounded bg-[#13B5EA] text-white text-[10px] font-bold flex items-center justify-center">
            X
          </span>
          <span className="text-2xs uppercase tracking-wide text-muted font-medium">
            Xero — inbound share
          </span>
          <LiveDot />
        </div>
        <p className="text-2xs text-bright/80 leading-relaxed">
          Graham Mercer shared 3 files via Xero (read-only).
        </p>
      </div>

      <div className="space-y-2">
        {XERO_FILES.map((f) => {
          const landed = files.some((x) => x.name === f.name);
          return (
            <div
              key={f.name}
              className={`flex items-center gap-3 rounded-md border px-3 py-2.5 transition-all duration-500 ${
                landed
                  ? "border-ink-600 bg-ink-900/40 opacity-100"
                  : "border-dashed border-ink-700 opacity-30"
              }`}
            >
              <span className="h-7 w-7 shrink-0 rounded bg-[#1D6F42]/20 border border-[#1D6F42]/50 text-[#4CAF7D] text-[10px] font-bold flex items-center justify-center">
                XLS
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-2xs text-bright truncate font-medium">
                  {f.name}
                </div>
                <div className="text-[10px] text-muted mt-0.5">
                  {landed
                    ? `${f.source} · ${f.sizeKb.toLocaleString("en-AU")} KB`
                    : "Transferring…"}
                </div>
              </div>
              {landed && <span className="text-mint text-xs shrink-0">✓</span>}
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-4 border-t border-ink-600">
        {modelled ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-2xs text-mint">
              <span>✓</span>
              Model built and balanced
            </div>
            <button className="btn-primary w-full" onClick={onAssessBuyer}>
              Assess buyer
            </button>
            <p className="text-2xs text-muted leading-relaxed">
              The deal is bankable on its own merits. The buyer assessment is a
              separate question — can this buyer close it.
            </p>
          </div>
        ) : (
          <button
            className="btn-primary w-full"
            disabled={!allLanded || running}
            onClick={onRun}
          >
            {running ? "Running…" : "Run Finance Agent"}
          </button>
        )}
      </div>
    </Panel>
  );
}
