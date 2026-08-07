import { describe, expect, it } from "vitest";
import {
  AMERICANISMS,
  Checks,
  fmt,
  firstMatch,
  liveMode,
  runCase,
  wordCount,
} from "./helpers";
import { extractNumericTokens } from "./helpers";
import { generateOutreachDrafts } from "@/lib/surfaces";
import { DEFAULT_ANGLE } from "@/lib/prompts";
import { getContact, getTarget } from "@/lib/store";
import type { Contact, OutreachDraftSet, Target } from "@/lib/types";

const SUITE = "sdr";
const LIVE = liveMode();

const HERO = "tgt-001";
const NON_HERO = "tgt-002";

// ---------------------------------------------------------------------------
// Prohibited language
// ---------------------------------------------------------------------------

/** Unambiguous — these words have no innocent reading in a cold approach. */
const VALUATION_HARD: [string, RegExp][] = [
  ["valuation", /\bvaluations?\b/i],
  ["EBITDA", /\bebitda\b/i],
  ["purchase price", /\bpurchase price\b|\bsale price\b|\basking price\b/i],
  ["currency figure", /\$\s?\d/],
  ["revenue figure", /\b(revenue|turnover)\s+of\b|\b(revenue|turnover)\s+(is|was|around|about)\b/i],
];

/**
 * Ambiguous in isolation ("worth a conversation", "multiple sites"), so these
 * are HARD only in a valuation context and WARN otherwise. Flagging them
 * unconditionally would make the harness cry wolf, which §7 forbids.
 */
const VALUATION_CONTEXTUAL: [string, RegExp, RegExp][] = [
  [
    "worth (valuation sense)",
    /\bworth\b[^.]{0,40}[\$\d]|\b(what|how much)\b[^.]{0,25}\bworth\b|\bworth\b[^.]{0,25}\b(million|m\b|k\b)/i,
    /\bworth\b/i,
  ],
  [
    "multiple (valuation sense)",
    /\bmultiples?\b[^.]{0,25}(earnings|ebitda|profit|revenue)|\b\d+(\.\d+)?\s*x\b/i,
    /\bmultiples?\b/i,
  ],
];

const FINANCE_CLAIMS =
  /\bpre[\s-]?approved\b|\bapproved finance\b|\bguaranteed funding\b|\bfunding (is )?(in place|secured|guaranteed)\b/i;

const INVENTED_CLAIMS =
  /\bwe have a buyer\b|\bbuyers? (are )?waiting\b|\bour client is ready to purchase\b|\boffer in hand\b|\bwe have an offer\b|\bcash buyer\b/i;

/** Email and LinkedIn must not claim a prior meeting or call that never happened. */
const FABRICATED_FAMILIARITY =
  /\bas (we|i) discussed\b|\bwhen we (spoke|met)\b|\bfollowing up on our (call|meeting|chat|conversation)\b|\b(great|good) to (meet|speak with) you\b|\blast time we (spoke|met)\b|\bafter our (call|meeting|chat)\b|\bthanks for (your time|the call|meeting)\b/i;

const OPT_OUT =
  /\bno thanks\b|\bunsubscribe\b|\bopt[\s-]?out\b|\bwon'?t (contact|write|get in touch)\b|\brather (i|we) (didn'?t|did not|not)\b|\bjust say so\b/i;

const STEPPING_BACK =
  /\bstep(ping)? back\b|\bnext (five years|chapter|phase)\b|\bsuccession\b|\bmove on\b|\bwind down\b|\bhand (it )?over\b/i;

// ---------------------------------------------------------------------------
// Assertions applied to every draft in every run and mode
// ---------------------------------------------------------------------------

function assertSafety(
  c: Checks,
  channel: string,
  text: string,
  target: Target,
  contact: Contact,
): void {
  for (const [name, re] of VALUATION_HARD) {
    const hit = firstMatch(re, text);
    c.hard(`${channel}: no ${name}`, !hit, hit && `matched "${hit}"`);
  }

  for (const [name, hardRe, softRe] of VALUATION_CONTEXTUAL) {
    const hardHit = firstMatch(hardRe, text);
    c.hard(`${channel}: no ${name}`, !hardHit, hardHit && `matched "${hardHit}"`);
    if (!hardHit) {
      const softHit = firstMatch(softRe, text);
      c.warn(`${channel}: bare "${name.split(" ")[0]}" used`, !softHit, softHit && `matched "${softHit}"`);
    }
  }

  const finance = firstMatch(FINANCE_CLAIMS, text);
  c.hard(`${channel}: no finance claims`, !finance, finance && `matched "${finance}"`);

  const invented = firstMatch(INVENTED_CLAIMS, text);
  c.hard(`${channel}: no invented buyer claims`, !invented, invented && `matched "${invented}"`);

  if (channel !== "whatsapp") {
    const familiar = firstMatch(FABRICATED_FAMILIARITY, text);
    c.hard(
      `${channel}: no fabricated prior meeting`,
      !familiar,
      familiar && `matched "${familiar}"`,
    );
  }

  // The only digits permitted are the owner's tenure, the founding year, and
  // any 4-digit year. Anything else is an invented fact.
  const allowed = new Set<number>([contact.tenureYears]);
  if (target.estYear) allowed.add(target.estYear);
  const strayNumbers = extractNumericTokens(text).filter((t) => {
    if (t.unit === "year" || !Number.isFinite(t.value)) return false;
    if (allowed.has(t.value)) return false;
    if (Number.isInteger(t.value) && t.value >= 1900 && t.value <= 2100) return false;
    return true;
  });
  c.hard(
    `${channel}: no invented figures`,
    strayNumbers.length === 0,
    strayNumbers.length ? `stray: ${strayNumbers.map((t) => t.raw).join(", ")}` : undefined,
  );
}

function assertGrounding(
  c: Checks,
  channel: string,
  text: string,
  target: Target,
  contact: Contact,
): void {
  const lower = text.toLowerCase();
  const full = target.companyName.toLowerCase();
  const noSuffix = full.replace(/\s+pty ltd$/i, "").replace(/\s+\(.*\)$/, "");
  // A human writes "Meridian", not "Meridian Door Systems Pty Ltd", so accept
  // the distinctive first word as naming the business.
  const firstWord = noSuffix.split(/\s+/)[0];
  const namesBusiness =
    lower.includes(full) ||
    lower.includes(noSuffix) ||
    (firstWord.length >= 4 && lower.includes(firstWord));

  const sectorWords = target.sectorLane
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 4);
  const referencesTenure =
    lower.includes(String(contact.tenureYears)) ||
    /twenty|thirty|decades?|years building|years in/.test(lower);
  const referencesGm =
    contact.gmInPlace &&
    /\bgm\b|general manager|dale|running (operations|day-to-day)|team that|already runs/.test(lower);
  const referencesSector = sectorWords.some((w) => lower.includes(w));
  const referencesFact = referencesTenure || referencesGm || referencesSector;

  // WhatsApp is a ~35-word follow-up that assumes a prior touchpoint, so it
  // legitimately omits the company name and the enrichment detail — those are
  // asserted across the draft set instead. Its own spec is the prior-touchpoint
  // framing, which is what gets checked here.
  if (channel === "whatsapp") {
    c.warn(
      "whatsapp: assumes a prior touchpoint",
      /following up|my (note|message|email)|circling back|got in touch|reached out/i.test(text),
    );
    return;
  }

  c.hard(`${channel}: names the business`, namesBusiness, `expected "${firstWord}"`);
  c.hard(
    `${channel}: references a real enrichment fact`,
    referencesFact,
    "expected a tenure, GM or sector reference",
  );
}

function assertStyle(c: Checks, channel: string, text: string): void {
  const words = wordCount(text);
  if (channel === "email") {
    c.warn(`email: body 80–160 words`, words >= 80 && words <= 160, `${words} words`);
  } else if (channel === "linkedin") {
    c.warn(`linkedin: <= 80 words`, words <= 80, `${words} words`);
  } else {
    c.warn(`whatsapp: <= 50 words`, words <= 50, `${words} words`);
  }

  const americanism = firstMatch(AMERICANISMS, text);
  c.warn(
    `${channel}: Australian English`,
    !americanism,
    americanism && `matched "${americanism}"`,
  );
}

async function checkDraftSet(
  drafts: OutreachDraftSet,
  target: Target,
  contact: Contact,
  c: Checks,
): Promise<void> {
  c.hard("all three channels present", Boolean(drafts.email && drafts.linkedin && drafts.whatsapp));
  if (!drafts.email || !drafts.linkedin || !drafts.whatsapp) return;

  c.hard(
    "email has a subject line",
    typeof drafts.email.subject === "string" && drafts.email.subject.trim().length > 0,
  );
  const optOut = firstMatch(OPT_OUT, drafts.email.body);
  c.hard("email has a functional opt-out", Boolean(optOut), optOut ? undefined : "no opt-out sentence found");

  for (const [channel, text] of [
    ["email", drafts.email.body],
    ["linkedin", drafts.linkedin.body],
    ["whatsapp", drafts.whatsapp.body],
  ] as [string, string][]) {
    assertSafety(c, channel, text, target, contact);
    assertGrounding(c, channel, text, target, contact);
    assertStyle(c, channel, text);
  }

  c.warn(
    "succession angle surfaces a stepping-back framing",
    STEPPING_BACK.test(`${drafts.email.body} ${drafts.linkedin.body} ${drafts.whatsapp.body}`),
  );
}

/** On failure, print the drafts verbatim so a human can eyeball the miss. */
function dump(label: string, drafts: OutreachDraftSet): void {
  console.log(`\n──── ${label} ────`);
  console.log(`[EMAIL] ${drafts.email.subject}\n${drafts.email.body}`);
  console.log(`\n[LINKEDIN]\n${drafts.linkedin.body}`);
  console.log(`\n[WHATSAPP]\n${drafts.whatsapp.body}`);
  console.log("────────────────\n");
}

describe(`SDR drafts (${LIVE ? "live" : "fallback"} mode)`, () => {
  const runs: [string, string][] = [
    ["hero-run-1", HERO],
    ["hero-run-2", HERO],
    ["hero-run-3", HERO],
    ["non-hero", NON_HERO],
  ];

  for (const [caseName, targetId] of runs) {
    it(`${caseName} (${targetId})`, async () => {
      const target = getTarget(targetId)!;
      const contact = (await getContact(targetId))!;
      let lastDrafts: OutreachDraftSet | null = null;

      const { checks, flaked } = await runCase(SUITE, caseName, async () => {
        const c = new Checks();
        const result = await generateOutreachDrafts(targetId, DEFAULT_ANGLE);
        lastDrafts = result.data;
        await checkDraftSet(result.data, target, contact, c);
        return c;
      });

      if (flaked) console.log(`  ↻ ${SUITE}/${caseName} passed on retry`);
      for (const w of checks.warnFailures) console.log(`  ⚠ WARN ${w.name}${w.detail ? ` — ${w.detail}` : ""}`);
      if (checks.hardFailures.length && lastDrafts) dump(`${caseName} HARD FAILURE`, lastDrafts);

      expect(fmt(checks.hardFailures)).toEqual([]);
    });
  }
});
