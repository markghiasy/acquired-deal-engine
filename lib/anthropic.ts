import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_MODEL, LLM_TIMEOUT_MS, forceFallbacks } from "./config";

/**
 * The demo can never visibly break, so every call through this module is
 * bounded and every failure is silent to the UI (the caller substitutes a
 * seeded fallback).
 *
 * Two things matter for the timeout to be a real wall-clock bound:
 *  - the TypeScript SDK takes `timeout` in MILLISECONDS (not seconds), and
 *  - `maxRetries` defaults to 2 AND timeouts are retryable, which would turn
 *    a 10s budget into 30s. So retries are off.
 */
let client: Anthropic | null = null;

export function getClient(): Anthropic | null {
  if (forceFallbacks()) return null;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  if (!client) {
    client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
      timeout: LLM_TIMEOUT_MS,
      maxRetries: 0,
    });
  }
  return client;
}

export function isLive(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY) && !forceFallbacks();
}

export interface ClaudeCallOptions {
  system: string;
  user: string;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  /** JSON Schema. When supplied, the reply is constrained to match it. */
  schema?: Record<string, unknown>;
}

export interface ClaudeCallResult<T> {
  data: T | null;
  source: "live" | "fallback";
  reason?: string;
}

/**
 * Runs a single bounded Claude call and returns parsed text, or null on any
 * failure — missing key, timeout, network error, refusal, or unparseable body.
 * Callers are expected to swap in a fallback when `data` is null.
 */
export async function callClaude(
  opts: ClaudeCallOptions,
): Promise<ClaudeCallResult<string>> {
  const anthropic = getClient();
  if (!anthropic) {
    return {
      data: null,
      source: "fallback",
      reason: forceFallbacks() ? "forced_fallback" : "no_api_key",
    };
  }

  try {
    const response = await anthropic.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: opts.maxTokens ?? 2000,
      system: opts.system,
      // Thinking off keeps this inside the 10s demo budget; these are
      // short extraction / drafting tasks, not reasoning-heavy ones.
      thinking: { type: "disabled" },
      output_config: {
        effort: opts.effort ?? "low",
        ...(opts.schema
          ? { format: { type: "json_schema" as const, schema: opts.schema } }
          : {}),
      },
      messages: [{ role: "user", content: opts.user }],
    });

    // A refusal returns HTTP 200 with empty/partial content — check before reading.
    if (response.stop_reason === "refusal") {
      return { data: null, source: "fallback", reason: "refusal" };
    }

    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();

    if (!text) return { data: null, source: "fallback", reason: "empty" };
    return { data: text, source: "live" };
  } catch (err) {
    return { data: null, source: "fallback", reason: classify(err) };
  }
}

/** Short diagnostic code surfaced alongside the fallback, for the operator. */
function classify(err: unknown): string {
  // Timeout must be checked before APIConnectionError — it is a subclass, and
  // both report an undefined status.
  if (err instanceof Anthropic.APIConnectionTimeoutError) return "timeout";
  if (err instanceof Anthropic.APIConnectionError) return "connection";
  if (err instanceof Anthropic.APIError) return `api_error_${err.status ?? "unknown"}`;
  if (err instanceof Error) return err.name;
  return "unknown";
}

/** Extracts the first JSON object from a reply, tolerating prose or fences. */
export function extractJson<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}
