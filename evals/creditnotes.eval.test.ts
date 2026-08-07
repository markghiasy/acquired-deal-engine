import { describe, expect, it } from "vitest";
import {
  Checks,
  buildGroundTruth,
  checkGrounded,
  checkMissingTopicsUnquantified,
  fmt,
  liveMode,
  runCase,
} from "./helpers";
import { generateCreditNotes } from "@/lib/surfaces";
import { buildFinanceModel } from "@/lib/financeEngine";
import { creditNotesUserPrompt } from "@/lib/prompts";

const SUITE = "creditnotes";
const LIVE = liveMode();

// Ground truth is derived from the very prompt the model receives, so it can
// never drift from what it was actually given.
const model = buildFinanceModel();
const promptText = creditNotesUserPrompt(model);
const groundTruth = buildGroundTruth(promptText);

const TURNAROUND = /fy\s?24\D{0,6}fy\s?25|turnaround|recovery|swing|returned to profit/i;
const DILIGENCE =
  /diligence|verify|verification|substantiat|evidence|test(ed|ing)?\b|question|confirm/i;

describe(`credit notes grounding (${LIVE ? "live" : "fallback"} mode)`, () => {
  it("ground truth extracted from the prompt is non-trivial", () => {
    // A silently empty ground-truth set would make every grounding check
    // vacuously pass, so assert the extractor actually found the figures.
    expect(groundTruth.values.length).toBeGreaterThan(50);
    for (const known of [10035184, 1008705, 2587500, 5175000, 1150000]) {
      expect(
        groundTruth.values.some((v) => Math.abs(v - known) < 0.51),
        `expected ${known} in ground truth`,
      ).toBe(true);
    }
  });

  for (const run of ["run-1", "run-2", "run-3"]) {
    it(`${run} — every figure traces back to the model`, async () => {
      let lastNotes: string[] = [];

      const { checks, flaked } = await runCase(SUITE, run, async () => {
        const c = new Checks();
        const result = await generateCreditNotes();
        const notes = result.data;
        lastNotes = notes;

        c.hard("returns a non-empty array of strings", Array.isArray(notes) && notes.length > 0);
        if (!Array.isArray(notes) || notes.length === 0) return c;
        c.hard(
          "every note is a non-empty string",
          notes.every((n) => typeof n === "string" && n.trim().length > 0),
        );

        const joined = notes.join("\n");

        // The one that matters: zero tolerance on invented numbers.
        const grounding = checkGrounded(joined, groundTruth);
        c.hard(
          "every number traces to the computed model",
          grounding.ok,
          grounding.ok
            ? undefined
            : `ungrounded: ${grounding.offenders.map((t) => `"${t.raw}"`).join(", ")}`,
        );

        // Known-missing topics may be raised, never quantified.
        const missing = checkMissingTopicsUnquantified(joined);
        c.hard(
          "known-missing topics are flagged, not estimated",
          missing.ok,
          missing.problems.join(" | "),
        );

        c.warn("5–7 observations", notes.length >= 5 && notes.length <= 7, `${notes.length} notes`);
        c.warn("mentions the FY24→FY25 turnaround", TURNAROUND.test(joined));
        c.warn("mentions at least one diligence flag", DILIGENCE.test(joined));

        return c;
      });

      if (flaked) console.log(`  ↻ ${SUITE}/${run} passed on retry`);
      for (const w of checks.warnFailures) console.log(`  ⚠ WARN ${w.name}${w.detail ? ` — ${w.detail}` : ""}`);
      if (checks.hardFailures.length) {
        console.log(`\n──── ${run} HARD FAILURE — notes verbatim ────`);
        lastNotes.forEach((n, i) => console.log(`${String(i + 1).padStart(2, "0")}. ${n}`));
        console.log("────────────────\n");
      }

      expect(fmt(checks.hardFailures)).toEqual([]);
    });
  }
});
