/**
 * Tests for the eval harness itself.
 *
 * The grounding matcher is the load-bearing piece of the credit-notes eval — a
 * silent bug there would make it pass vacuously — and the flake policy is what
 * stops the harness crying wolf. Both are exercised here.
 */

import { describe, expect, it } from "vitest";
import {
  Checks,
  buildGroundTruth,
  checkGrounded,
  checkMissingTopicsUnquantified,
  extractNumericTokens,
  runCase,
  splitClauses,
  wordCount,
} from "@/evals/helpers";

describe("numeric token extraction", () => {
  it("keeps comma-grouped currency as one token", () => {
    const t = extractNumericTokens("EBITDA of $1,008,705 in FY25.");
    const currency = t.filter((x) => x.unit === "currency");
    expect(currency).toHaveLength(1);
    expect(currency[0].value).toBe(1008705);
  });

  it("scales $m and $k suffixes", () => {
    expect(extractNumericTokens("$10.04m")[0].value).toBeCloseTo(10_040_000, 2);
    expect(extractNumericTokens("$476k")[0].value).toBeCloseTo(476_000, 2);
  });

  it("classifies percentages and multiples", () => {
    expect(extractNumericTokens("11.5%")[0].unit).toBe("percent");
    expect(extractNumericTokens("2.25x")[0].unit).toBe("multiple");
  });

  it("treats FY labels as years, not figures", () => {
    const t = extractNumericTokens("FY24 to FY25");
    expect(t.every((x) => x.unit === "year")).toBe(true);
  });
});

describe("grounding", () => {
  const gt = buildGroundTruth(
    "EBITDA $1,008,705. Owner comp $-225,000. Margin 11.2%. Leverage 2.25x. Revenue $10,035,184.",
  );

  it("accepts a figure quoted exactly", () => {
    expect(checkGrounded("EBITDA reached $1,008,705.", gt).ok).toBe(true);
  });

  it("accepts the $m rounding of a seven-figure sum", () => {
    expect(checkGrounded("Revenue of $10.0m.", gt).ok).toBe(true);
  });

  it("accepts a negative adjustment quoted as a positive magnitude", () => {
    // The prompt renders owner comp as -$225,000; prose calls it a $225,000
    // add-back. Same figure, different presentation.
    expect(checkGrounded("An owner-comp add-back of $225,000.", gt).ok).toBe(true);
  });

  it("rejects an invented figure", () => {
    const r = checkGrounded("Trade creditors stood at $3,482,900.", gt);
    expect(r.ok).toBe(false);
    expect(r.offenders[0].raw).toContain("3,482,900");
  });

  it("rejects a percentage that is close but not the real one", () => {
    // 11.2% is grounded; 11.5% is not. Tolerance must not blur them.
    expect(checkGrounded("Margin of 11.2%.", gt).ok).toBe(true);
    expect(checkGrounded("Margin of 11.5%.", gt).ok).toBe(false);
  });

  it("allows bare structural counts but not bare financial magnitudes", () => {
    expect(checkGrounded("Across the 12 months and 3 years of accounts.", gt).ok).toBe(true);
    expect(checkGrounded("Headcount of 47.", gt).ok).toBe(false);
  });

  it("gives no structural allowance to marked units", () => {
    // 7 is a structural integer, but "7%" is a financial claim.
    expect(checkGrounded("Growth of 7%.", gt).ok).toBe(false);
    expect(checkGrounded("Leverage of 7x.", gt).ok).toBe(false);
  });

  it("allows four-digit years", () => {
    expect(checkGrounded("Founded in 1997 and sold in 2026.", gt).ok).toBe(true);
  });

  it("builds a non-trivial ground truth set", () => {
    expect(gt.values.length).toBeGreaterThan(10);
  });
});

describe("known-missing topics", () => {
  it("passes when the topic is flagged unavailable", () => {
    const r = checkMissingTopicsUnquantified(
      "Customer concentration is not yet available from the material provided.",
    );
    expect(r.ok).toBe(true);
  });

  it("fails when the topic is quantified", () => {
    const r = checkMissingTopicsUnquantified(
      "Customer concentration sits at 42% for the top three accounts.",
    );
    expect(r.ok).toBe(false);
  });

  it("fails when the topic is raised without flagging the gap", () => {
    const r = checkMissingTopicsUnquantified(
      "Customer concentration looks manageable across the book.",
    );
    expect(r.ok).toBe(false);
  });

  it("does not blame a topic for a figure in a sibling clause", () => {
    // Clause-level granularity: the $225,000 belongs to owner comp, not to
    // concentration. Sentence-level matching would false-positive here.
    const r = checkMissingTopicsUnquantified(
      "Diligence flags: evidence supporting the owner-comp normalisation of $225,000; and customer concentration, which is not yet available.",
    );
    expect(r.ok).toBe(true);
  });

  it("splits clauses on semicolons", () => {
    expect(splitClauses("One thing; and another thing.")).toHaveLength(2);
  });
});

describe("flake policy", () => {
  it("retries a HARD failure once and records a flake when the retry passes", async () => {
    let attempts = 0;
    const { checks, flaked } = await runCase("selftest", "flaky", async () => {
      attempts += 1;
      const c = new Checks();
      c.hard("passes on second attempt", attempts > 1);
      return c;
    });

    expect(attempts).toBe(2);
    expect(flaked).toBe(true);
    expect(checks.hardFailures).toHaveLength(0);
  });

  it("records RED only when the retry also fails", async () => {
    let attempts = 0;
    const { checks, flaked } = await runCase("selftest", "always-fails", async () => {
      attempts += 1;
      const c = new Checks();
      c.hard("never passes", false, "detail");
      return c;
    });

    expect(attempts).toBe(2);
    expect(flaked).toBe(false);
    expect(checks.hardFailures).toHaveLength(1);
  });

  it("never retries on a WARN alone", async () => {
    let attempts = 0;
    const { checks, flaked } = await runCase("selftest", "warn-only", async () => {
      attempts += 1;
      const c = new Checks();
      c.hard("fine", true);
      c.warn("stylistic miss", false);
      return c;
    });

    expect(attempts).toBe(1);
    expect(flaked).toBe(false);
    expect(checks.hardFailures).toHaveLength(0);
    expect(checks.warnFailures).toHaveLength(1);
  });
});

describe("word count", () => {
  it("counts whitespace-separated words", () => {
    expect(wordCount("  one two   three \n four ")).toBe(4);
  });
});
