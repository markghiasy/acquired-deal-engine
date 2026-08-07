/**
 * The three live AI surfaces, as plain functions.
 *
 * Both the API routes and the eval harness call these — so the evals exercise
 * the same prompts, model config, parsing and fallback substitution the demo
 * does. Nothing here knows about HTTP.
 */

import fallbacks from "@/data/fallbacks.json";
import { callClaude, extractJson } from "./anthropic";
import {
  CREDIT_NOTES_SCHEMA,
  CREDIT_NOTES_SYSTEM,
  DEFAULT_ANGLE,
  MANDATE_SCHEMA,
  MANDATE_SYSTEM,
  OUTREACH_SCHEMA,
  OUTREACH_SYSTEM,
  creditNotesUserPrompt,
  mandateUserPrompt,
  outreachUserPrompt,
} from "./prompts";
import { buildFinanceModel } from "./financeEngine";
import { getContact, getTarget } from "./store";
import type {
  Contact,
  MandateParseResult,
  MandateQuery,
  OutreachDraftSet,
  Target,
} from "./types";

export interface SurfaceResult<T> {
  data: T;
  source: "live" | "fallback";
  reason?: string;
}

// ---------------------------------------------------------------------------
// 1. Mandate
// ---------------------------------------------------------------------------

interface RawMandate extends MandateQuery {
  confirmation: string;
}

/**
 * Rejects anything that isn't a complete, well-typed mandate. A partial or
 * mistyped parse falls back rather than half-populating the filter panel.
 */
export function coerceMandate(
  raw: Partial<RawMandate> | null,
): MandateParseResult | null {
  if (!raw) return null;
  const industry = Array.isArray(raw.industry) ? raw.industry.filter(Boolean) : [];
  const nums = [raw.revenueMin, raw.revenueMax, raw.ebitdaMin];
  if (nums.some((n) => typeof n !== "number" || !Number.isFinite(n))) return null;
  if (!industry.length || typeof raw.location !== "string") return null;

  return {
    query: {
      industry,
      revenueMin: raw.revenueMin as number,
      revenueMax: raw.revenueMax as number,
      ebitdaMin: raw.ebitdaMin as number,
      location: raw.location,
    },
    confirmation:
      typeof raw.confirmation === "string" && raw.confirmation.trim()
        ? raw.confirmation.trim()
        : "Mandate captured — filters updated.",
  };
}

export async function parseMandate(
  message: string,
): Promise<SurfaceResult<MandateParseResult>> {
  const seeded = fallbacks.mandate as MandateParseResult;
  const input = (message ?? "").trim();

  if (!input) {
    return { data: seeded, source: "fallback", reason: "empty_input" };
  }

  const result = await callClaude({
    system: MANDATE_SYSTEM,
    user: mandateUserPrompt(input),
    schema: MANDATE_SCHEMA as unknown as Record<string, unknown>,
    maxTokens: 800,
    effort: "low",
  });

  const parsed = result.data
    ? coerceMandate(extractJson<RawMandate>(result.data))
    : null;

  return parsed
    ? { data: parsed, source: "live" }
    : { data: seeded, source: "fallback", reason: result.reason };
}

// ---------------------------------------------------------------------------
// 2. SDR drafts
// ---------------------------------------------------------------------------

interface RawDrafts {
  email?: { subject?: string; body?: string };
  linkedin?: { body?: string };
  whatsapp?: { body?: string };
}

export function coerceDrafts(raw: RawDrafts | null): OutreachDraftSet | null {
  if (!raw?.email?.body || !raw.linkedin?.body || !raw.whatsapp?.body) {
    return null;
  }
  return {
    email: {
      channel: "email",
      subject: raw.email.subject?.trim() || "A quiet conversation",
      body: raw.email.body.trim(),
    },
    linkedin: { channel: "linkedin", body: raw.linkedin.body.trim() },
    whatsapp: { channel: "whatsapp", body: raw.whatsapp.body.trim() },
  };
}

/**
 * The seeded drafts are written for the hero. For anyone else a failed call
 * must not put Graham Mercer's copy on someone else's card.
 */
export function draftsFallbackFor(
  target: Target,
  contact: Contact,
): OutreachDraftSet {
  if (target.id === "tgt-001") {
    return fallbacks.outreach as unknown as OutreachDraftSet;
  }
  const first = contact.name.split(" ")[0];
  return {
    email: {
      channel: "email",
      subject: `${target.companyName} — a quiet conversation`,
      body: `${first},\n\nI've been looking at the ${target.sectorLane.toLowerCase()} market across ${target.suburb} and the south-east, and ${target.companyName} keeps coming up as one of the businesses that has built something durable over ${contact.tenureYears} years.\n\nI'm not writing with a proposal. Owners of businesses like yours usually reach a point where the next five years deserves thinking about deliberately, and the options are better when they're considered early.\n\nIf a confidential conversation would be useful at some point, I'd value it. No obligation.\n\nIf you'd rather I didn't get in touch again, just reply "no thanks" and I won't.\n\nKind regards,\n\nAcquired`,
    },
    linkedin: {
      channel: "linkedin",
      body: `${first} — ${contact.tenureYears} years building ${target.companyName} is not a common outcome in this trade. I work with owners of building-services businesses across Melbourne who are thinking about the next five years and what stepping back might look like. No pitch. If a quiet conversation would be useful at some point, I'd welcome it, and if not just say so.`,
    },
    whatsapp: {
      channel: "whatsapp",
      body: `Hi ${first} — following up on my note. If you ever wanted to talk through what stepping back could look like, happy to make time. No pressure either way, and tell me if you'd rather I didn't.`,
    },
  };
}

export async function generateOutreachDrafts(
  targetId: string,
  angle: string = DEFAULT_ANGLE,
): Promise<SurfaceResult<OutreachDraftSet>> {
  const target = getTarget(targetId);
  const contact = await getContact(targetId);

  if (!target || !contact) {
    return {
      data: fallbacks.outreach as unknown as OutreachDraftSet,
      source: "fallback",
      reason: "unknown_target",
    };
  }

  const result = await callClaude({
    system: OUTREACH_SYSTEM,
    user: outreachUserPrompt(target, contact, angle),
    schema: OUTREACH_SCHEMA as unknown as Record<string, unknown>,
    maxTokens: 1600,
    effort: "low",
  });

  const parsed = result.data ? coerceDrafts(extractJson<RawDrafts>(result.data)) : null;

  return parsed
    ? { data: parsed, source: "live" }
    : {
        data: draftsFallbackFor(target, contact),
        source: "fallback",
        reason: result.reason,
      };
}

// ---------------------------------------------------------------------------
// 3. Credit notes
// ---------------------------------------------------------------------------

export async function generateCreditNotes(): Promise<SurfaceResult<string[]>> {
  const seeded = fallbacks.financeNotes as string[];

  // Commentary is grounded only in the computed model, never in the seed file.
  const model = buildFinanceModel();

  const result = await callClaude({
    system: CREDIT_NOTES_SYSTEM,
    user: creditNotesUserPrompt(model),
    schema: CREDIT_NOTES_SCHEMA as unknown as Record<string, unknown>,
    maxTokens: 1600,
    effort: "medium",
  });

  const parsed = result.data
    ? extractJson<{ notes?: unknown }>(result.data)
    : null;

  const notes =
    Array.isArray(parsed?.notes) &&
    parsed.notes.length >= 3 &&
    parsed.notes.every((n) => typeof n === "string" && n.trim())
      ? (parsed.notes as string[])
      : null;

  return notes
    ? { data: notes, source: "live" }
    : { data: seeded, source: "fallback", reason: result.reason };
}
