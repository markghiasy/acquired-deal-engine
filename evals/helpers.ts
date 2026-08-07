/**
 * Shared machinery for the demo assurance harness.
 *
 * Two tiers: HARD blocks the green light, WARN is reported and never blocks.
 * All assertions are deterministic — schema checks, regex, set membership and
 * length counts. No LLM-as-judge.
 */

import fs from "node:fs";
import path from "node:path";
import { isLive } from "@/lib/anthropic";

// ---------------------------------------------------------------------------
// Modes
// ---------------------------------------------------------------------------

/** True when calls actually reach the API. In fallback mode the suite still
 *  runs, but only the assertions that are meaningful about seeded content. */
export function liveMode(): boolean {
  return isLive();
}

export function modeLabel(): "live" | "fallback" {
  return liveMode() ? "live" : "fallback";
}

// ---------------------------------------------------------------------------
// Tiered assertions
// ---------------------------------------------------------------------------

export type Tier = "HARD" | "WARN";

export interface CheckResult {
  tier: Tier;
  name: string;
  ok: boolean;
  detail?: string;
}

export class Checks {
  readonly results: CheckResult[] = [];

  hard(name: string, ok: boolean, detail?: string): void {
    this.results.push({ tier: "HARD", name, ok: Boolean(ok), detail });
  }

  warn(name: string, ok: boolean, detail?: string): void {
    this.results.push({ tier: "WARN", name, ok: Boolean(ok), detail });
  }

  get hardFailures(): CheckResult[] {
    return this.results.filter((r) => r.tier === "HARD" && !r.ok);
  }

  get warnFailures(): CheckResult[] {
    return this.results.filter((r) => r.tier === "WARN" && !r.ok);
  }
}

/** Readable one-liners for vitest's diff output. */
export function fmt(failures: CheckResult[]): string[] {
  return failures.map((f) => `${f.name}${f.detail ? ` — ${f.detail}` : ""}`);
}

// ---------------------------------------------------------------------------
// Result recording (aggregated by scripts/demo-check.mjs)
// ---------------------------------------------------------------------------

const RESULTS_DIR = path.join(process.cwd(), "evals", ".results");

export interface CaseRecord {
  suite: string;
  caseName: string;
  mode: "live" | "fallback";
  hardFailures: string[];
  warnFailures: string[];
  flaked: boolean;
}

function record(entry: CaseRecord): void {
  try {
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
    fs.appendFileSync(
      path.join(RESULTS_DIR, `${entry.suite}.jsonl`),
      JSON.stringify(entry) + "\n",
    );
  } catch {
    // Recording is best-effort; never fail a case because of disk state.
  }
}

/**
 * Runs one case. Per the flake policy: a HARD failure triggers exactly one
 * automatic retry of that single case, and only a repeat failure is recorded
 * as RED. WARN failures never retry and never block.
 */
export async function runCase(
  suite: string,
  caseName: string,
  fn: () => Promise<Checks>,
): Promise<{ checks: Checks; flaked: boolean }> {
  let checks = await fn();
  let flaked = false;

  if (checks.hardFailures.length > 0) {
    const retry = await fn();
    if (retry.hardFailures.length === 0) flaked = true;
    checks = retry;
  }

  record({
    suite,
    caseName,
    mode: modeLabel(),
    hardFailures: fmt(checks.hardFailures),
    warnFailures: fmt(checks.warnFailures),
    flaked,
  });

  return { checks, flaked };
}

// ---------------------------------------------------------------------------
// Number extraction and grounding
// ---------------------------------------------------------------------------

export type TokenUnit = "currency" | "percent" | "multiple" | "bare" | "year";

export interface NumericToken {
  raw: string;
  value: number;
  unit: TokenUnit;
}

// Alternation order matters: year labels, then $-prefixed, then suffixed, then bare.
const TOKEN_RE = new RegExp(
  [
    String.raw`FY\s?\d{2,4}`,
    String.raw`\$\s?-?\d[\d,]*(?:\.\d+)?\s*(?:m\b|k\b|bn\b|million|thousand|billion)?`,
    String.raw`-?\d[\d,]*(?:\.\d+)?\s*(?:%|per\s?cent)`,
    String.raw`-?\d[\d,]*(?:\.\d+)?\s*x\b`,
    String.raw`-?\d[\d,]*(?:\.\d+)?\s*(?:m\b|k\b|bn\b|million|thousand|billion)`,
    String.raw`-?\d[\d,]*(?:\.\d+)?`,
  ].join("|"),
  "gi",
);

function scale(raw: string): number {
  const lower = raw.toLowerCase();
  if (/\b(m|million)\b|\dm\b/.test(lower)) return 1_000_000;
  if (/\b(k|thousand)\b|\dk\b/.test(lower)) return 1_000;
  if (/\b(bn|billion)\b|\dbn\b/.test(lower)) return 1_000_000_000;
  return 1;
}

export function extractNumericTokens(text: string): NumericToken[] {
  const out: NumericToken[] = [];
  for (const m of text.matchAll(TOKEN_RE)) {
    const raw = m[0];
    const lower = raw.toLowerCase();

    if (/^fy/i.test(raw)) {
      out.push({ raw, value: NaN, unit: "year" });
      continue;
    }

    const numeric = Number(raw.replace(/[^0-9.\-]/g, ""));
    if (!Number.isFinite(numeric)) continue;

    let unit: TokenUnit = "bare";
    if (lower.includes("$")) unit = "currency";
    else if (/%|per\s?cent/.test(lower)) unit = "percent";
    else if (/\dx\b|\d\s*x\b/.test(lower)) unit = "multiple";
    else if (scale(raw) > 1) unit = "currency";

    out.push({ raw: raw.trim(), value: numeric * scale(raw), unit });
  }
  return out;
}

function roundTo(v: number, dp: number): number {
  const f = Math.pow(10, dp);
  return Math.round(v * f) / f;
}

/** Every formatting variant a grounded figure may legitimately appear as. */
function expand(v: number): number[] {
  const out = new Set<number>();

  // Sign is a presentation choice: the prompt renders owner-comp as
  // -$225,000, and prose legitimately calls it "a $225,000 add-back". We are
  // testing for invented magnitudes, not for sign errors.
  for (const signed of [v, Math.abs(v)]) {
    out.add(signed);
    out.add(Math.round(signed));
    out.add(roundTo(signed, 1));
    out.add(roundTo(signed, 2));

    const abs = Math.abs(signed);
    if (abs >= 1_000_000) {
      for (const dp of [0, 1, 2]) out.add(roundTo(signed / 1_000_000, dp) * 1_000_000);
    }
    if (abs >= 1_000) {
      for (const dp of [0, 1]) out.add(roundTo(signed / 1_000, dp) * 1_000);
    }
    // Percentages may be written 11.5 or 0.115.
    out.add(signed * 100);
    out.add(signed / 100);
  }
  return [...out];
}

export interface GroundTruth {
  values: number[];
  source: string;
}

/**
 * The ground-truth set is derived from the prompt text itself, so it can never
 * drift from what the model was actually given.
 */
export function buildGroundTruth(promptText: string): GroundTruth {
  const values = new Set<number>();
  for (const t of extractNumericTokens(promptText)) {
    if (t.unit === "year" || !Number.isFinite(t.value)) continue;
    for (const variant of expand(t.value)) values.add(variant);
  }
  return { values: [...values], source: promptText };
}

/**
 * Relative, not absolute. Every legitimate rounding is already enumerated by
 * expand(), so this only needs to absorb float error — and an absolute
 * tolerance is catastrophic at percentage scale: comparing the /100 forms,
 * 0.115 vs 0.112 differ by 0.003, so a flat 0.005 would silently accept
 * "11.5%" as grounded when the model said 11.2%.
 */
function tolerance(v: number): number {
  return Math.max(Math.abs(v) * 1e-7, 1e-9);
}

function matchesAny(candidates: number[], gt: number[]): boolean {
  return candidates.some((c) =>
    gt.some((g) => Math.abs(c - g) <= tolerance(g)),
  );
}

/**
 * Bare single-digit counts and 12 are structural prose ("three years of
 * accounts", "the 12 months"), never invented financial magnitudes. Tokens
 * carrying a currency, percent or multiple marker get no such allowance.
 */
const STRUCTURAL_BARE = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

export interface GroundingResult {
  ok: boolean;
  offenders: NumericToken[];
  checked: number;
}

export function checkGrounded(text: string, gt: GroundTruth): GroundingResult {
  const offenders: NumericToken[] = [];
  const tokens = extractNumericTokens(text);

  for (const t of tokens) {
    if (t.unit === "year") continue;
    if (!Number.isFinite(t.value)) continue;

    if (t.unit === "bare") {
      if (Number.isInteger(t.value) && t.value >= 1900 && t.value <= 2100) continue;
      if (Number.isInteger(t.value) && STRUCTURAL_BARE.has(t.value)) continue;
    }

    const candidates =
      t.unit === "percent" ? [t.value, t.value / 100, t.value * 100] : [t.value];

    if (!matchesAny(candidates, gt.values)) offenders.push(t);
  }

  return { ok: offenders.length === 0, offenders, checked: tokens.length };
}

// ---------------------------------------------------------------------------
// Topics the model was explicitly NOT given data for
// ---------------------------------------------------------------------------

export const MISSING_TOPICS = [
  { name: "customer concentration", re: /customer\s+concentration|concentration\s+of\s+customers|customer\s+mix/i },
  { name: "capex", re: /\bcapex\b|capital\s+expenditure/i },
];

const NOT_AVAILABLE_RE =
  /not\s+(yet\s+)?(available|provided|disclosed|supplied)|no\s+data|unavailable|has\s+not\s+been\s+provided|outstanding|unknown|not\s+in\s+the\s+material/i;

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Clause granularity, not sentence. A diligence-flag list legitimately reads
 * "...owner-comp normalisation of $225,000; and customer concentration, which
 * is not yet available" — the figure belongs to a sibling clause, and judging
 * that whole sentence as "concentration quantified" would be a false positive.
 */
export function splitClauses(text: string): string[] {
  return text
    .split(/(?<=[.!?;])\s+|;/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * A known-missing topic may be raised, but only as a gap — never with a number
 * attached to it.
 */
export function checkMissingTopicsUnquantified(text: string): {
  ok: boolean;
  problems: string[];
} {
  const problems: string[] = [];
  for (const sentence of splitClauses(text)) {
    for (const topic of MISSING_TOPICS) {
      if (!topic.re.test(sentence)) continue;
      const hasNumber = extractNumericTokens(sentence).some(
        (t) => t.unit !== "year" && Number.isFinite(t.value),
      );
      const flaggedMissing = NOT_AVAILABLE_RE.test(sentence);
      if (hasNumber || !flaggedMissing) {
        problems.push(
          `${topic.name}: ${hasNumber ? "quantified" : "not marked unavailable"} — "${sentence}"`,
        );
      }
    }
  }
  return { ok: problems.length === 0, problems };
}

// ---------------------------------------------------------------------------
// Text utilities
// ---------------------------------------------------------------------------

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Australian English: flag American -ize/-ization spellings. */
export const AMERICANISMS =
  /\b\w+(iz(e|ed|es|ing|ation|ations))\b|\bcolor\b|\bfavor(?!ite\b)\w*\b|\bcenter\b|\banalyze\w*\b/i;

export function firstMatch(re: RegExp, text: string): string | undefined {
  const m = text.match(re);
  return m ? m[0] : undefined;
}
