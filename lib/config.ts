/**
 * Single source of truth for LLM configuration. Change the model here and it
 * changes everywhere — this is the one-file swap point for the Anthropic side.
 */

/** Current Sonnet-class model. */
export const CLAUDE_MODEL = "claude-sonnet-5";

/**
 * Hard wall-clock ceiling for any single LLM call, in milliseconds. The demo
 * must never visibly hang, so this is deliberately tight and paired with
 * maxRetries: 0 in lib/anthropic.ts — the SDK retries timeouts by default,
 * which would silently turn 10s into 30s.
 */
export const LLM_TIMEOUT_MS = 10_000;

export const OPERATOR_EMAIL = "deals@acquired.com.au";
export const OPERATOR_NAME = "Acquired";

/**
 * Demo kill switch. When set, all three AI surfaces route to their seeded
 * fallbacks and no network call is attempted — the scripted demo path.
 *
 * Read at call time (not module load) so the eval harness can toggle it.
 */
export function forceFallbacks(): boolean {
  return process.env.DEMO_FORCE_FALLBACKS === "true";
}
