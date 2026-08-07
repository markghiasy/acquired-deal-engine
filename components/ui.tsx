"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Stage } from "@/lib/adapters/types";

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
  bodyClassName = "p-5",
}: {
  title?: string;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && (
        <header className="panel-header">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-bright tracking-tight">
              {title}
            </h2>
            {subtitle && (
              <div className="text-2xs text-muted mt-0.5">{subtitle}</div>
            )}
          </div>
          {action}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

const CHIP_TONES: Record<string, string> = {
  mint: "border-mint/35 bg-mint-faint text-mint",
  amber: "border-amber/35 bg-amber-faint text-amber",
  risk: "border-risk/35 bg-risk-faint text-risk",
  neutral: "border-ink-500 bg-ink-700 text-muted",
};

export function Chip({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: keyof typeof CHIP_TONES | string;
  className?: string;
}) {
  return (
    <span className={`chip ${CHIP_TONES[tone] ?? CHIP_TONES.neutral} ${className}`}>
      {children}
    </span>
  );
}

/** Flags get consistent colouring wherever they appear. */
export function flagTone(flag: string): string {
  if (flag === "PRIORITY") return "mint";
  if (
    flag === "SUCCESSION-SIGNAL" ||
    flag === "GM-IN-PLACE" ||
    flag === "FINANCIALS-AVAILABLE"
  ) {
    return "amber";
  }
  return "neutral";
}

export function LiveDot({ tone = "mint" }: { tone?: "mint" | "amber" }) {
  const colour = tone === "mint" ? "bg-mint" : "bg-amber";
  return (
    <span className="relative inline-flex h-1.5 w-1.5 shrink-0">
      <span
        className={`absolute inline-flex h-full w-full rounded-full ${colour} animate-live-dot`}
      />
    </span>
  );
}

export function SourceChip({
  label,
  live = true,
}: {
  label: string;
  live?: boolean;
}) {
  return (
    <span className="chip border-ink-500 bg-ink-700 text-bright/80">
      {live && <LiveDot />}
      {label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Radial score — amber by default, used for desk score and ripeness
// ---------------------------------------------------------------------------

export function RadialScore({
  value,
  size = 56,
  tone = "amber",
  label,
}: {
  value: number;
  size?: number;
  tone?: "amber" | "mint";
  label?: string;
}) {
  const stroke = size >= 80 ? 6 : 4;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const dash = (Math.min(100, Math.max(0, value)) / 100) * circumference;
  const colour = tone === "amber" ? "#E8B04B" : "#2DE0BE";

  return (
    <div className="inline-flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#1E2F47"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={colour}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference}`}
            style={{ transition: "stroke-dasharray 700ms ease-out" }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="tnum font-semibold"
            style={{ color: colour, fontSize: size >= 80 ? 22 : 15 }}
          >
            {Math.round(value)}
          </span>
        </div>
      </div>
      {label && <span className="label-xs">{label}</span>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Weight bar for buy-side signals
// ---------------------------------------------------------------------------

export function WeightBar({ weight }: { weight: "high" | "medium" | "low" }) {
  const filled = weight === "high" ? 3 : weight === "medium" ? 2 : 1;
  return (
    <span className="inline-flex items-center gap-1" title={`${weight} weight`}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={`h-1.5 w-5 rounded-sm ${
            i < filled ? "bg-amber" : "bg-ink-600"
          }`}
        />
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Staged "thinking" sequence — the thing that makes the mocks feel live
// ---------------------------------------------------------------------------

export function ThinkingSequence({
  stages,
  onComplete,
  title,
}: {
  stages: Stage[];
  onComplete?: () => void;
  title?: string;
}) {
  const [step, setStep] = useState(0);
  const done = useRef(false);

  useEffect(() => {
    if (step >= stages.length) {
      if (!done.current) {
        done.current = true;
        onComplete?.();
      }
      return;
    }
    const t = setTimeout(() => setStep((s) => s + 1), stages[step].ms);
    return () => clearTimeout(t);
  }, [step, stages, onComplete]);

  return (
    <div className="space-y-2.5">
      {title && <div className="label-xs mb-3">{title}</div>}
      {stages.map((s, i) => {
        const state = i < step ? "done" : i === step ? "active" : "pending";
        return (
          <div
            key={s.label}
            className={`flex items-center gap-3 text-sm transition-opacity duration-300 ${
              state === "pending" ? "opacity-25" : "opacity-100"
            }`}
          >
            <span className="w-4 shrink-0 flex justify-center">
              {state === "done" ? (
                <span className="text-mint text-xs">✓</span>
              ) : state === "active" ? (
                <LiveDot />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-ink-600" />
              )}
            </span>
            <span
              className={
                state === "done"
                  ? "text-muted"
                  : state === "active"
                    ? "text-bright"
                    : "text-muted"
              }
            >
              {s.label}
            </span>
            {state === "active" && (
              <span className="flex-1 h-px bg-ink-600 relative overflow-hidden ml-2">
                <span className="absolute inset-y-0 w-1/3 bg-mint/60 animate-sweep" />
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Headline stat card
// ---------------------------------------------------------------------------

export function StatCard({
  label,
  value,
  sub,
  tone = "mint",
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "mint" | "amber" | "neutral";
}) {
  const colour =
    tone === "mint" ? "text-mint" : tone === "amber" ? "text-amber" : "text-bright";
  return (
    <div className="panel p-4">
      <div className="label-xs">{label}</div>
      <div className={`mt-2 text-2xl font-semibold tnum ${colour}`}>{value}</div>
      {sub && <div className="mt-1 text-2xs text-muted">{sub}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="panel p-10 text-center">
      <h3 className="text-sm font-semibold text-bright">{title}</h3>
      <p className="mt-2 text-sm text-muted max-w-md mx-auto leading-relaxed">
        {body}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
