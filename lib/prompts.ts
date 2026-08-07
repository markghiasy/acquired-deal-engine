/**
 * All LLM prompts live here. Each has a matching seeded fallback in
 * data/fallbacks.json.
 */

import type { Contact, FinanceModel, Target } from "./types";

// ---------------------------------------------------------------------------
// 1. Mandate extraction (Layer 1)
// ---------------------------------------------------------------------------

export const MANDATE_SCHEMA = {
  type: "object",
  properties: {
    industry: {
      type: "array",
      items: { type: "string" },
      description:
        "Industry sectors, in title case. Use 'Industrials', 'Building services', 'Manufacturing', 'Logistics', 'Healthcare' or 'Professional services' where they fit.",
    },
    revenueMin: { type: "number", description: "Minimum annual revenue in AUD." },
    revenueMax: { type: "number", description: "Maximum annual revenue in AUD." },
    ebitdaMin: { type: "number", description: "Minimum annual EBITDA in AUD." },
    location: {
      type: "string",
      description: "Geography, e.g. 'Melbourne, VIC' or 'Australia-wide'.",
    },
    confirmation: {
      type: "string",
      description:
        "One short sentence in Australian English confirming the mandate back to the user.",
    },
  },
  required: [
    "industry",
    "revenueMin",
    "revenueMax",
    "ebitdaMin",
    "location",
    "confirmation",
  ],
  additionalProperties: false,
} as const;

export const MANDATE_SYSTEM = `You are the mandate parser inside Acquired, an acquisition platform for Australian SME deals.

Your only job is extraction. Read the user's investment thesis and return the structured mandate it describes.

Rules:
- Australian English. Currency is AUD; "$5m" means 5000000.
- If the user gives a revenue range, map it to revenueMin and revenueMax. If they give only a floor, set revenueMax to 50000000. If only a ceiling, set revenueMin to 0.
- If no EBITDA floor is stated, set ebitdaMin to 0.
- If no location is stated, use "Australia-wide".
- The confirmation is one plain sentence restating the mandate. No preamble, no bullet points, no follow-up questions.
- You are an extraction tool, not an adviser. Never comment on the merits of the thesis and never give financial advice.`;

export function mandateUserPrompt(input: string): string {
  return `Extract the investment mandate from this brief:\n\n"""${input}"""`;
}

// ---------------------------------------------------------------------------
// 2. AI SDR drafts (Layer 3 → 4)
// ---------------------------------------------------------------------------

export const OUTREACH_SCHEMA = {
  type: "object",
  properties: {
    email: {
      type: "object",
      properties: {
        subject: { type: "string" },
        body: { type: "string" },
      },
      required: ["subject", "body"],
      additionalProperties: false,
    },
    linkedin: {
      type: "object",
      properties: { body: { type: "string" } },
      required: ["body"],
      additionalProperties: false,
    },
    whatsapp: {
      type: "object",
      properties: { body: { type: "string" } },
      required: ["body"],
      additionalProperties: false,
    },
  },
  required: ["email", "linkedin", "whatsapp"],
  additionalProperties: false,
} as const;

export const OUTREACH_SYSTEM = `You write first-contact outreach for Acquired, a firm that buys and holds Australian SMEs. You are writing to a founder-owner who has not asked to be contacted.

Produce three channel-native drafts of the same approach.

email — a subject line plus roughly 120 words. Professional and specific. Reference the business respectfully and by name. Earn the reply; do not ask for a meeting in the first line. End with a one-sentence opt-out immediately before the sign-off: tell them that if they would rather you did not get in touch again, they can reply "no thanks" and you won't.
linkedin — roughly 60 words. Softer, peer to peer, no subject line. Close by making clear they can simply say so if they are not interested.
whatsapp — roughly 35 words. Casual-professional, assumes a prior touchpoint (a note or message you already sent — never a call or meeting).

Absolute rules:
- Australian English throughout.
- Never mention valuation, multiples, price, EBITDA, revenue or an offer, and never write a currency figure of any kind. This is a first conversation, not a proposal.
- Never claim to have a buyer, funding, pre-approval or an offer in hand.
- Never claim a prior call, meeting or conversation that did not happen.
- Never imply the owner is struggling, tired, or that the business has a problem.
- Use only the facts you are given below. No invented headcounts, dates, customers or figures. The only numbers you may write are the owner's years in the business and the year the business was founded.
- Do not use em dashes as a stylistic tic, and do not open with "I hope this finds you well".
- Sign the email as "Acquired". Do not invent a personal name for the sender.`;

export function outreachUserPrompt(
  target: Target,
  contact: Contact,
  angle: string,
): string {
  const signals = contact.buySideSignals
    .map((s) => `- ${s.signal} (${s.weight} weight, via ${s.source})`)
    .join("\n");

  return `Write the three drafts.

Recipient: ${contact.name}, ${contact.role}, ${contact.tenureYears} years in the business.
Business: ${target.companyName}, ${target.suburb} ${target.state}${target.estYear ? `, founded ${target.estYear}` : ""}.
Sector: ${target.sectorLane}.
What the business does: ${target.notes}

Enrichment signals:
${signals}

Angle to lead with: ${angle}`;
}

export const DEFAULT_ANGLE =
  "Succession — do you have a plan if you wanted to step back?";

// ---------------------------------------------------------------------------
// 3. Finance commentary (Layer 5)
// ---------------------------------------------------------------------------

export const CREDIT_NOTES_SCHEMA = {
  type: "object",
  properties: {
    notes: {
      type: "array",
      items: { type: "string" },
      minItems: 5,
      maxItems: 7,
      description: "Five to seven observations, each one to three sentences.",
    },
  },
  required: ["notes"],
  additionalProperties: false,
} as const;

export const CREDIT_NOTES_SYSTEM = `You are a credit analyst writing the observations section of an investment committee pack for an Australian SME acquisition.

Write 5 to 7 observations. Each is one to three sentences of plain prose — no headers, no bullet characters, no markdown.

Cover, in roughly this order: the FY24 to FY25 turnaround; the margin trajectory; DSCR headroom at the modelled leverage; the working capital profile; seasonality exposure; and the key diligence flags.

Absolute rules:
- Cite only the figures provided to you below. Do not compute new ratios beyond simple differences between figures you were given, and do not estimate.
- If something a credit reader would want is not in the figures provided, say "not yet available" rather than inferring it. Customer concentration is one such item.
- Australian English. Currency is AUD, written as $1,234,567.
- Be direct and specific. State what the number implies for the deal, not what the number is.
- Do not recommend, approve or decline the transaction.`;

export function creditNotesUserPrompt(model: FinanceModel): string {
  const line = (label: string) =>
    model.annual.find((l) => l.label === label)!;
  const rev = line("Revenue");
  const ebitda = line("EBITDA");
  const gm = line("Gross margin %");
  const em = line("EBITDA margin %");
  const opex = line("Operating expenses");
  const su = model.sourcesAndUses.mid;
  const b = model.bridges.mid;
  const wc = model.monthlyCashFlow;
  const lowCash = wc.reduce((min, m) => (m.closingCash < min.closingCash ? m : min));
  const peakCash = wc.reduce((max, m) => (m.closingCash > max.closingCash ? m : max));

  return `Computed model figures for Meridian Door Systems Pty Ltd. These are the only figures you may cite.

REVENUE
FY23A $${rev.fy23.toLocaleString("en-AU")} | FY24A $${rev.fy24.toLocaleString("en-AU")} | FY25A $${rev.fy25.toLocaleString("en-AU")} | FY26F $${rev.fy26.toLocaleString("en-AU")} | FY27F $${rev.fy27.toLocaleString("en-AU")}

EBITDA
FY23A $${ebitda.fy23.toLocaleString("en-AU")} | FY24A $${ebitda.fy24.toLocaleString("en-AU")} | FY25A $${ebitda.fy25.toLocaleString("en-AU")} | FY26F $${ebitda.fy26.toLocaleString("en-AU")} | FY27F $${ebitda.fy27.toLocaleString("en-AU")}

OPERATING EXPENSES
FY23A $${Math.abs(opex.fy23).toLocaleString("en-AU")} | FY24A $${Math.abs(opex.fy24).toLocaleString("en-AU")} | FY25A $${Math.abs(opex.fy25).toLocaleString("en-AU")} | FY26F $${Math.abs(opex.fy26).toLocaleString("en-AU")} | FY27F $${Math.abs(opex.fy27).toLocaleString("en-AU")}

MARGINS
Gross margin: FY23 ${gm.fy23}% | FY24 ${gm.fy24}% | FY25 ${gm.fy25}% | FY26F ${gm.fy26}% | FY27F ${gm.fy27}%
EBITDA margin: FY23 ${em.fy23}% | FY24 ${em.fy24}% | FY25 ${em.fy25}% | FY26F ${em.fy26}% | FY27F ${em.fy27}%

NORMALISATION (mid case)
FY26 annualised EBITDA $${b.base.toLocaleString("en-AU")}; owner-comp normalisation $${b.ownerComp.toLocaleString("en-AU")}; rent/property proxy $${b.rentProxy.toLocaleString("en-AU")}; discretionary add-backs +$${b.addBacks.toLocaleString("en-AU")}; normalised EBITDA $${b.normalised.toLocaleString("en-AU")} (${b.marginPct}% margin).

STRUCTURE (base case)
Enterprise value $${su.enterpriseValue.toLocaleString("en-AU")} at 4.5x. Senior debt $${su.seniorDebt.toLocaleString("en-AU")} at 2.25x normalised EBITDA, 7.5% p.a., 84-month amortising P&I. Sponsor equity $${su.sponsorEquity.toLocaleString("en-AU")}. Annual debt service $${model.annualDebtService.mid.toLocaleString("en-AU", { maximumFractionDigits: 0 })}.

COVERAGE
DSCR: FY25A ${model.dscr.mid.fy25.toFixed(2)}x | FY26F ${model.dscr.mid.fy26.toFixed(2)}x | FY27F ${model.dscr.mid.fy27.toFixed(2)}x
Senior debt / EBITDA: FY25A ${model.seniorDebtToEbitda.mid.fy25.toFixed(2)}x | FY26F ${model.seniorDebtToEbitda.mid.fy26.toFixed(2)}x | FY27F ${model.seniorDebtToEbitda.mid.fy27.toFixed(2)}x

WORKING CAPITAL
Modelled at DSO 60 / DIO 85 / DPO 110. FY25 actuals were DSO 69 / DIO ~90 / DPO ~119.

SEASONALITY (FY26 monthly model)
Trough month ${lowCash.month} with closing cash $${Math.round(lowCash.closingCash).toLocaleString("en-AU")}; peak month ${peakCash.month} with closing cash $${Math.round(peakCash.closingCash).toLocaleString("en-AU")}. December and January reflect a Christmas shutdown across logistics customers.

CONTEXT
The vendor is a founder-owner of 28 years. A general manager was appointed in FY23. Customer concentration data has not been provided.`;
}
