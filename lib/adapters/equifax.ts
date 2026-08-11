import creditSeed from "@/data/credit-files.json";
import type { CreditFile } from "../types";
import type { CreditBureauAdapter, Stage } from "./types";

/**
 * MOCK. Returns the seeded consumer credit file instead of calling a bureau.
 *
 * SWAP POINT: replace getCreditFile with an Equifax Consumer Credit API call
 * against a consented identity, and map the response onto CreditFile. Nothing
 * outside this file knows where the score came from.
 *
 * Note the BANDS below are this mock's own. Equifax publishes its band
 * boundaries and revises them; on swap, take the bands from the bureau
 * response rather than re-deriving them here.
 */

const SCORE_MIN = 0;
const SCORE_MAX = 1200;

const BANDS: { floor: number; label: string }[] = [
  { floor: 853, label: "Excellent" },
  { floor: 735, label: "Very good" },
  { floor: 661, label: "Good" },
  { floor: 460, label: "Average" },
  { floor: 0, label: "Below average" },
];

export function scoreBand(score: number): string {
  return BANDS.find((b) => score >= b.floor)?.label ?? "Below average";
}

/** Fraction of the scale, for the meter. */
export function scoreFraction(score: number): number {
  const clamped = Math.min(SCORE_MAX, Math.max(SCORE_MIN, score));
  return (clamped - SCORE_MIN) / (SCORE_MAX - SCORE_MIN);
}

export const EQUIFAX_STAGES: Stage[] = [
  { label: "Verifying identity against consented record…", ms: 700 },
  { label: "Retrieving Equifax consumer credit file…", ms: 850 },
  { label: "Scanning defaults, judgments and insolvency register…", ms: 800 },
  { label: "Assessing property equity and security headroom…", ms: 750 },
  { label: "Compiling ability-to-close position…", ms: 700 },
];

export const TOTAL_EQUIFAX_MS = EQUIFAX_STAGES.reduce((a, s) => a + s.ms, 0);

export const equifax: CreditBureauAdapter = {
  async getCreditFile(buyerId: string): Promise<CreditFile | null> {
    const files = creditSeed as Record<string, CreditFile>;
    return files[buyerId] ?? null;
  },
};
