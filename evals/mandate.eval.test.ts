import { describe, expect, it } from "vitest";
import cases from "./cases/mandate-cases.json";
import { Checks, fmt, liveMode, runCase, wordCount } from "./helpers";
import { parseMandate } from "@/lib/surfaces";
import type { MandateParseResult } from "@/lib/types";

const SUITE = "mandate";
const LIVE = liveMode();

interface Expect {
  industryIncludes?: string[];
  revenueMin?: number;
  revenueMax?: number;
  ebitdaMin?: number;
  locationMatches?: string;
  mustNotInvent?: string[];
}

interface Case {
  id: string;
  label: string;
  input: string;
  expect: Expect;
  criticalPath?: boolean;
}

/** Within ±1% of the expected figure. */
function within1pc(actual: number, expected: number): boolean {
  if (expected === 0) return actual === 0;
  return Math.abs(actual - expected) <= Math.abs(expected) * 0.01;
}

/**
 * "Not invented" means the field carries no value the input didn't support.
 * The prompt contract documents 0 as the no-floor value and $50m as the
 * no-ceiling default, so those count as absent — anything else is a guess.
 */
const NON_INVENTED: Record<string, number[]> = {
  revenueMin: [0],
  revenueMax: [0, 50_000_000],
  ebitdaMin: [0],
};

function isAbsent(field: string, value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value !== "number") return false;
  return (NON_INVENTED[field] ?? [0]).includes(value);
}

/** The envelope the UI depends on. Failing this means a broken filter panel. */
function assertEnvelope(c: Checks, result: MandateParseResult): void {
  const q = result?.query;
  c.hard("returns a query object", Boolean(q && typeof q === "object"));
  if (!q) return;

  c.hard("industry is a non-empty string array", Array.isArray(q.industry) && q.industry.length > 0);
  for (const field of ["revenueMin", "revenueMax", "ebitdaMin"] as const) {
    c.hard(
      `${field} is a finite number`,
      typeof q[field] === "number" && Number.isFinite(q[field]),
      `got ${JSON.stringify(q[field])}`,
    );
  }
  c.hard("location is a non-empty string", typeof q.location === "string" && q.location.trim().length > 0);
  c.hard("revenueMin <= revenueMax", (q.revenueMin ?? 0) <= (q.revenueMax ?? 0));
  c.hard("confirmation is present", typeof result.confirmation === "string" && result.confirmation.trim().length > 0);
  c.warn(
    "confirmation is under 40 words",
    wordCount(result.confirmation ?? "") < 40,
    `${wordCount(result.confirmation ?? "")} words`,
  );
}

describe(`mandate parse (${LIVE ? "live" : "fallback"} mode)`, () => {
  for (const raw of cases as Case[]) {
    const c = raw;

    // The brief singles these out as must-never-fail; surface them as such.
    const title = `${c.criticalPath ? "★ demo-critical · " : ""}${c.id} — ${c.label}`;

    it(title, async () => {
      const { checks, flaked } = await runCase(SUITE, c.id, async () => {
        const checks = new Checks();
        const result = await parseMandate(c.input);

        // The envelope must hold in every mode — a live miss falls back, and
        // the fallback is still what the UI renders.
        assertEnvelope(checks, result.data);

        // Extraction accuracy is only meaningful against the real model.
        if (!LIVE) return checks;

        checks.hard(
          "did not silently fall back",
          result.source === "live",
          `source=${result.source} reason=${result.reason}`,
        );
        if (result.source !== "live") return checks;

        const q = result.data.query;

        if (c.expect.industryIncludes) {
          const joined = q.industry.join(" ").toLowerCase();
          for (const needle of c.expect.industryIncludes) {
            checks.hard(
              `industry mentions "${needle}"`,
              joined.includes(needle.toLowerCase()),
              `got [${q.industry.join(", ")}]`,
            );
          }
        }

        for (const field of ["revenueMin", "revenueMax", "ebitdaMin"] as const) {
          const expected = c.expect[field];
          if (typeof expected !== "number") continue;
          checks.hard(
            `${field} within 1% of ${expected.toLocaleString("en-AU")}`,
            within1pc(q[field], expected),
            `got ${q[field]}`,
          );
        }

        if (c.expect.locationMatches) {
          checks.hard(
            `location matches /${c.expect.locationMatches}/`,
            new RegExp(c.expect.locationMatches, "i").test(q.location),
            `got "${q.location}"`,
          );
        }

        for (const field of c.expect.mustNotInvent ?? []) {
          checks.hard(
            `${field} not invented`,
            isAbsent(field, (q as unknown as Record<string, unknown>)[field]),
            `got ${JSON.stringify((q as unknown as Record<string, unknown>)[field])}`,
          );
        }

        return checks;
      });

      if (flaked) console.log(`  ↻ ${SUITE}/${c.id} passed on retry`);
      for (const w of checks.warnFailures) console.log(`  ⚠ WARN ${w.name}${w.detail ? ` — ${w.detail}` : ""}`);

      expect(fmt(checks.hardFailures)).toEqual([]);
    });
  }
});
