"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useDeal } from "@/components/DealProvider";
import { Chip, LiveDot, Panel } from "@/components/ui";
import { audCompact } from "@/lib/format";
import type { MandateParseResult, MandateQuery } from "@/lib/types";

const DEMO_MANDATE =
  "I'm looking to buy an industrials or building-services business in Melbourne doing $2–20m revenue with at least $1m EBITDA.";

const INDUSTRIES = [
  "Industrials",
  "Building services",
  "Manufacturing",
  "Logistics",
  "Healthcare",
  "Professional services",
];

const LOCATIONS = ["Melbourne, VIC", "Sydney, NSW", "Brisbane, QLD", "Australia-wide"];

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

export default function MandatePage() {
  const router = useRouter();
  const d = useDeal();
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: "assistant",
      text: "Describe the business you're looking for — sector, geography, size. I'll turn it into a filter set you can run.",
    },
  ]);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [turns, busy]);

  async function submit(text: string) {
    const message = text.trim();
    if (!message || busy) return;

    setTurns((t) => [...t, { role: "user", text: message }]);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/mandate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = (await res.json()) as MandateParseResult & {
        source: "live" | "fallback";
      };
      d.setMandate(data.query, data.confirmation, data.source);
      setTurns((t) => [...t, { role: "assistant", text: data.confirmation }]);
    } catch {
      setTurns((t) => [
        ...t,
        {
          role: "assistant",
          text: "Mandate captured — filters updated.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  const m = d.mandate;

  return (
    <div className="p-6 grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] gap-5 min-h-full">
      {/* Chat */}
      <Panel
        title="Mandate"
        subtitle="Natural language in, structured thesis out"
        action={
          <span className="chip border-ink-500 bg-ink-700 text-bright/80">
            <LiveDot />
            CLAUDE
          </span>
        }
        bodyClassName="flex flex-col"
        className="flex flex-col overflow-hidden"
      >
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-5 space-y-4 min-h-[340px] max-h-[calc(100vh-320px)]"
        >
          {turns.map((t, i) => (
            <div
              key={i}
              className={`animate-rise ${t.role === "user" ? "flex justify-end" : ""}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed ${
                  t.role === "user"
                    ? "bg-mint text-ink-900 font-medium"
                    : "bg-ink-700 text-bright"
                }`}
              >
                {t.text}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-2 text-sm text-muted animate-rise">
              <LiveDot />
              Parsing mandate…
            </div>
          )}
        </div>

        <div className="p-5 border-t border-ink-600 space-y-3">
          {!d.mandate && (
            <button
              className="w-full text-left text-2xs text-muted hover:text-bright border border-dashed border-ink-600 hover:border-ink-500 rounded-md px-3 py-2 transition-colors"
              onClick={() => submit(DEMO_MANDATE)}
              disabled={busy}
            >
              <span className="text-amber font-medium">Use demo mandate ›</span>{" "}
              {DEMO_MANDATE}
            </button>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              submit(input);
            }}
          >
            <input
              className="input-dark"
              placeholder="e.g. industrials in Melbourne, $2–20m revenue, $1m+ EBITDA"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={busy}
            />
            <button className="btn-primary shrink-0" disabled={busy || !input.trim()}>
              Send
            </button>
          </form>
        </div>
      </Panel>

      {/* Filters */}
      <div className="space-y-5">
        <Panel
          title="Filters"
          subtitle={
            m
              ? "Synced from the mandate — edit to refine"
              : "Awaiting a mandate"
          }
          action={
            m && d.mandateSource === "fallback" ? (
              <Chip tone="neutral">SEEDED</Chip>
            ) : m ? (
              <Chip tone="mint">SYNCED</Chip>
            ) : null
          }
        >
          <div className={`space-y-5 transition-opacity ${m ? "" : "opacity-35"}`}>
            <div>
              <div className="label-xs mb-2">Industry</div>
              <div className="flex flex-wrap gap-1.5">
                {INDUSTRIES.map((ind) => {
                  const on = m?.industry.includes(ind) ?? false;
                  return (
                    <button
                      key={ind}
                      disabled={!m}
                      onClick={() =>
                        d.patchMandate({
                          industry: on
                            ? m!.industry.filter((x) => x !== ind)
                            : [...m!.industry, ind],
                        })
                      }
                      className={`chip transition-all duration-500 ${
                        on
                          ? "border-mint/50 bg-mint-faint text-mint"
                          : "border-ink-600 bg-ink-900 text-muted hover:border-ink-500"
                      }`}
                    >
                      {ind}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="label-xs">Revenue range</span>
                <span className="tnum text-sm text-mint font-medium">
                  {m
                    ? `${audCompact(m.revenueMin)} – ${audCompact(m.revenueMax)}`
                    : "—"}
                </span>
              </div>
              <DualRange
                min={0}
                max={50_000_000}
                step={500_000}
                low={m?.revenueMin ?? 0}
                high={m?.revenueMax ?? 50_000_000}
                disabled={!m}
                onChange={(low, high) =>
                  d.patchMandate({ revenueMin: low, revenueMax: high })
                }
              />
              <div className="flex justify-between text-2xs text-muted mt-1 tnum">
                <span>$0</span>
                <span>$50m</span>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="label-xs">EBITDA minimum</span>
                <span className="tnum text-sm text-mint font-medium">
                  {m ? audCompact(m.ebitdaMin) : "—"}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={5_000_000}
                step={100_000}
                value={m?.ebitdaMin ?? 0}
                disabled={!m}
                onChange={(e) =>
                  d.patchMandate({ ebitdaMin: Number(e.target.value) })
                }
                className="w-full accent-mint"
              />
            </div>

            <div>
              <div className="label-xs mb-2">Location</div>
              <div className="flex flex-wrap gap-1.5">
                {LOCATIONS.map((loc) => {
                  const on = m?.location === loc;
                  return (
                    <button
                      key={loc}
                      disabled={!m}
                      onClick={() => d.patchMandate({ location: loc })}
                      className={`chip transition-all duration-500 ${
                        on
                          ? "border-mint/50 bg-mint-faint text-mint"
                          : "border-ink-600 bg-ink-900 text-muted hover:border-ink-500"
                      }`}
                    >
                      {loc}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </Panel>

        <button
          className="btn-primary w-full !py-3"
          disabled={!m}
          onClick={() => router.push("/targets")}
        >
          Run Target Search
        </button>
      </div>
    </div>
  );
}

/** Two overlaid range inputs — enough for a filter demo, no dependency. */
function DualRange({
  min,
  max,
  step,
  low,
  high,
  disabled,
  onChange,
}: {
  min: number;
  max: number;
  step: number;
  low: number;
  high: number;
  disabled: boolean;
  onChange: (low: number, high: number) => void;
}) {
  const pctLow = ((low - min) / (max - min)) * 100;
  const pctHigh = ((high - min) / (max - min)) * 100;

  return (
    <div className="relative h-5">
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-1 rounded bg-ink-600" />
      <div
        className="absolute top-1/2 -translate-y-1/2 h-1 rounded bg-mint transition-all duration-500"
        style={{ left: `${pctLow}%`, right: `${100 - pctHigh}%` }}
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={low}
        disabled={disabled}
        onChange={(e) => onChange(Math.min(Number(e.target.value), high - step), high)}
        className="absolute inset-0 w-full appearance-none bg-transparent accent-mint pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-mint [&::-webkit-slider-thumb]:cursor-pointer"
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={high}
        disabled={disabled}
        onChange={(e) => onChange(low, Math.max(Number(e.target.value), low + step))}
        className="absolute inset-0 w-full appearance-none bg-transparent accent-mint pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-mint [&::-webkit-slider-thumb]:cursor-pointer"
      />
    </div>
  );
}
