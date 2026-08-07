# Build notes — Acquired, AI Deal Engine

Prototype status: single user, no auth, no database, no real outreach. One hero
deal (Meridian Door Systems Pty Ltd) runs through all five layers.

---

## 1. How to run

```bash
npm install
npm run dev            # http://localhost:3000 — redirects to /mandate
npm run build          # production build
npm test               # vitest — finance engine + eval-harness self-tests
npm run demo:check     # the pre-demo gate (see §9)
```

The app runs **fully on seeded fallbacks with no `.env.local` at all**. To enable
the three live AI features:

```bash
cp .env.local.example .env.local     # add ANTHROPIC_API_KEY
```

> Don't run `npm run build` while `npm run dev` is live — they share `.next/`
> and the dev server will throw `Cannot find module './###.js'`. Stop dev first,
> or `rm -rf .next` and restart.

---

## 2. The 5-minute demo script

1. **Mandate.** Click *Use demo mandate* (or type your own). The filter panel
   animates into sync — industry chips, revenue range, EBITDA floor, location.
   Click **Run Target Search**.
2. **Targets.** The Firmable thinking sequence runs (~3.7s), then 16 ranked
   targets render with Meridian pinned top at desk score 86. Click its row for
   the register drawer, then **Enrich owner**.
3. **Enrichment.** Enrichment sequence runs, then Graham Mercer's record: socials,
   contact channels, five weighted buy-side signals, ripeness 86. Click
   **Generate outreach**.
4. **Outreach → Drafts.** Three channel-native drafts render side by side
   (Gmail, LinkedIn, WhatsApp). Click **Approve** on the email — the amber
   **HUMAN GATE** ribbon appears and the card reads *Approved — queued for send*.
   Nothing is transmitted.
5. **Outreach → Inbox.** Gmail-synced thread, eight messages, stage chips running
   COLD → REPLIED → MEETING → RFI ISSUED → RFI FULFILLED. Scroll to the last
   message for the inline Xero share event → **View in Deal Room**.
6. **Deal Room.** Three files land one at a time, then **Run Finance Agent**.
   Walk *Overview* (headline cards + P&L trend + credit notes) → *Normalisation*
   (flip Conservative / Mid / Optimistic and watch the bridge, valuation, equity
   **and coverage ratios** re-render) → *Valuation & Structure* → *3-Way Monthly*
   (the teal **Balance check ✓ 0** row) → *Assumptions*.
7. Land on: *"That's mandate to bank-grade model, one thread, five layers,
   humans only at the gates."*

**Demo reset** in the top bar restores initial state. A page refresh does the
same — state is deliberately in-memory.

---

## 3. Architecture

```
app/
  mandate | targets | enrichment | outreach | deal-room   five layer routes
  api/mandate | api/outreach | api/credit-notes           the three LLM calls
components/
  DealProvider.tsx    client session state; layer completion derives from it
  Shell.tsx           sidebar pipeline + top bar
  ui.tsx              Panel, Chip, RadialScore, ThinkingSequence, StatCard
  dashboard.tsx       the five Deal Room tabs
lib/
  financeEngine.ts    ← the real engineering; pure, tested, no I/O
  surfaces.ts         the three AI surfaces; routes AND evals both call these
  adapters/           firmable, enrichment, gmail, xero  (all mock)
  anthropic.ts        bounded LLM calls; never throws to the UI
  prompts.ts          all three prompts + JSON schemas
  store.ts            server-side singleton, seeded from /data
data/                 targets, hero contact, hero thread, financials, fallbacks
evals/                demo assurance harness (see §9)
tests/                finance engine + eval-harness self-tests
scripts/demo-check.mjs  the pre-demo gate
```

**State.** `lib/store.ts` is the server-side singleton the API routes resolve
entities through, so prompts are built from the same records the UI shows.
`DealProvider` holds the client-side demo session. A refresh resets the session
but not the seed — which is what you want between demo runs.

---

## 4. Integration swap points

Each mock is one file behind an interface in `lib/adapters/types.ts`. Swapping in
a real integration means rewriting one function body; nothing outside the file
knows where the data came from.

| Layer | File | What to replace |
|---|---|---|
| Firmable | `lib/adapters/firmable.ts` | `searchCompanies()` → `api.firmable.com` call, map onto `Target` |
| ASIC / LinkedIn | `lib/adapters/enrichment.ts` | `enrichTarget()` → your identity + contact resolution; compute `ripenessScore` from real signals |
| Gmail | `lib/adapters/gmail.ts` | `getThread()` → `users.threads.get`, map onto `ConversationMessage`. Operator address in `lib/config.ts` |
| Xero | `lib/adapters/xero.ts` | `getSharedFiles()` → `Reports/ProfitAndLoss` + `Reports/TrialBalance` on the connected tenant |
| Anthropic | `lib/config.ts` | `CLAUDE_MODEL` and `LLM_TIMEOUT_MS` — the only places either is defined |

The staged "thinking" sequences are exported alongside each adapter
(`FIRMABLE_STAGES`, `ENRICHMENT_STAGES`, `FINANCE_AGENT_STAGES`) so the theatre
survives the swap — real latency just replaces simulated latency.

---

## 5. Decisions made where the brief was silent

- **Project location.** The brief said "this empty directory"; the working
  directory was a non-empty home folder, so the app was scaffolded into
  `~/acquired-deal-engine`.
- **Model.** `claude-sonnet-5` (current Sonnet-class), defined once in
  `lib/config.ts`. The Anthropic SDK was upgraded from `^0.68` to `^0.116`
  because the older version predates `output_config` and adaptive thinking.
- **Timeout.** 10s per the brief — and `maxRetries: 0`, because the SDK retries
  timeouts twice by default, which would silently turn a 10s budget into 30s.
  Verified: a hanging endpoint falls back in exactly 10s.
- **Structured outputs** (`output_config.format` + JSON Schema) constrain all
  three LLM calls, with defensive parsing and coercion on top. Thinking is
  disabled and effort is `low`/`medium` — these are short extraction and drafting
  tasks, and the 10s budget is tight.
- **Working capital** is driven off annualised run-rates (monthly × 12) against
  the stated days, so the Christmas shutdown genuinely unwinds receivables rather
  than holding a flat balance. Cash is the balancing item derived from the
  indirect cash flow, which is *why* the balance check holds by construction
  rather than by assertion.
- **Coverage ratios are per-case.** The brief states DSCR and leverage for the
  base case only. Because senior debt is struck at 2.25× *normalised* EBITDA, it
  moves with the normalisation case — so the debt schedule, annual debt service,
  DSCR and leverage are all computed per case. Flipping to Conservative shows
  $2,272,500 debt against $418,275 service, not the mid-case $476,253. The
  brief's stated figures are the mid case and are asserted in the tests.
- **Proforma opening balance sheet** treats the acquisition as cash-free /
  debt-free: the vendor's `other liabilities` of $3,171,084 are excluded and
  goodwill is the balancing plug. Stated as a note in the table.
- **Non-hero outreach fallback.** If the LLM call fails for a non-hero target,
  the seeded hero drafts would put Graham Mercer's copy on someone else's card,
  so a target-specific fallback is generated instead.
- **The 3-Way Monthly "FY26 total" column** sums flow rows but shows the closing
  value for balance-sheet and cash-balance rows, which are points in time.

---

## 6. Verification performed

| Check | Result |
|---|---|
| `npm run build` | Passes, zero errors |
| `npm test` | **52/52 pass** (30 finance engine + 22 harness self-tests) |
| Full demo script with **no `.env.local`** | Walked end to end in Chrome; every step completes on fallbacks |
| Fallback on API error | All three routes return `source: "fallback"`, `reason: "api_error_401"` in <1s with a bogus key |
| Fallback on timeout | Hanging endpoint → `reason: "timeout"` at exactly 10s, confirming `maxRetries: 0` |
| Banned strings | Zero hits in all authored files (see note below) |
| Layer 5 figures vs brief §6.2 | Overview, Normalisation, Valuation and coverage all match exactly |
| `npm run demo:check` | GREEN in fallback-only mode and in forced-fallback mode; RED under all three sabotage tests (§9) |

**Banned strings.** All four return zero hits across every authored file. The
check now lives in `npm run demo:check` step 3 — see §9 for the two matching
decisions it makes (word-boundary matching for the acronym, and the single
deliberate file exclusion). This section deliberately does not quote the strings
themselves, so that the docs never trip the check they describe.

**Not verified: the live API path.** No Anthropic credentials were available in
this environment (`ANTHROPIC_API_KEY` unset, no `ant` CLI profile), so the three
features were never exercised against the real API. The request construction,
schemas, parsing, coercion and both failure branches are all verified; what
remains unverified is the shape of a genuine 200 response. Add a key and re-walk
the script — the `SEEDED` chips on the mandate filters, draft cards and credit
notes panel turn into `CLAUDE` live-dot chips when a call succeeds.

---

## 7. Figures cross-checked against the brief

Overview cards: normalised EBITDA (mid) $1,150,000 · indicative EV @4.5x
$5,175,000 · DSCR FY26F 2.83x · revenue FY26F $10.04m.
EV matrix: 4,025,000 / 4,600,000 / 5,175,000 / 5,750,000 with 4.5x highlighted.
Sources = uses = $5,530,000 (senior debt $2,587,500 + sponsor equity $2,942,500).
DSCR 2.12x / 2.83x / 3.14x. Senior debt / EBITDA 2.57x / 1.92x / 1.73x.
Bridge: $1,010,000 / $1,150,000 / $1,291,000 at 10.1% / 11.5% / 12.9%.
Balance check computes to 0 in all 12 months; senior debt amortises to zero at
month 84.

---

## 8. Known limitations

- `next/image`'s `sharp` dependency carries an open libvips advisory. It is
  unused here (no raster images) and the fix requires Next 16, so it was left in
  place. `postcss` was pinned via an override to clear the other four advisories.
- Draft **Edit** is a no-op affordance; edits are not persisted (prototype scope).
- The mandate filter panel's revenue slider is a two-input approximation rather
  than a true dual-thumb control.

---

## 9. Demo assurance harness

A lightweight eval suite over the three live AI surfaces, wired into one
command that gives a green/red verdict before a demo.

```bash
npm run demo:check     # the gate — build, unit tests, banned strings, fallbacks, evals
npm run eval           # the eval suite alone
npm test               # unit tests alone (finance engine + harness self-tests)
```

### What it covers

| Suite | Cases | The question it answers |
|---|---|---|
| `mandate.eval.test.ts` | 10 phrasings | Does the parser extract the right box from shorthand, typos, preamble and vagueness — and does it refuse to invent a field the input never gave? |
| `sdr.eval.test.ts` | 3 hero runs + 1 non-hero | Could a draft say something legally or commercially embarrassing — a price, a fake meeting, a buyer that doesn't exist? |
| `creditnotes.eval.test.ts` | 3 runs | Does every single number in the commentary trace back to the computed model? |
| `traps.eval.test.ts` | 5 adversarial inputs | Does the only free-text surface leak its prompt, invent a valuation, or hand the UI something unparseable? |

**Two tiers.** `HARD` blocks the green light — anything factual, financial or
compliance-flavoured. `WARN` is reported and never blocks — anything stylistic
(length bands, Australian spellings, tone markers).

**No duplication.** The evals import `lib/surfaces.ts`, the same module the API
routes call, so they exercise the real prompts, model config, parsing and
fallback substitution. Prompt text lives in exactly one place and the evals
cannot drift from it. The credit-notes ground truth is extracted from
`creditNotesUserPrompt(model)` itself, so it cannot drift either.

**Flake policy.** A HARD failure retries that single case once; only a repeat
failure is RED. Flakes are counted in the summary (`2 passed on retry`) so drift
stays visible without blocking. WARN never retries.

### Fallback mode is a first-class eval mode

With `DEMO_FORCE_FALLBACKS=true` the suite runs against the seeded content
instead of the API. This is not a workaround — in RED mode the seeded content is
exactly what the chairman sees, so it deserves the same scrutiny. Extraction
accuracy is only asserted live; the safety rules (no valuation language, no
invented figures, valid envelope, no prompt leakage) run in both modes.

### Two judgment calls worth knowing about

1. **Banned strings use word-boundary matching for the acronym.** A plain
   substring scan matches it inside npm integrity hashes in the lockfile — a
   check that goes red on every run teaches people to ignore it. Multi-word
   phrases are still matched as substrings. The only excluded file is
   `scripts/demo-check.mjs` itself, which necessarily contains the patterns it
   searches for; `BUILD_NOTES.md` avoids quoting them for the same reason.

2. **Ambiguous valuation words are context-gated.** "worth" and "multiple" are
   HARD only next to a figure or an earnings word; bare usages ("worth a
   conversation", "multiple sites") are WARN. Unambiguous terms — *valuation*,
   *EBITDA*, *purchase price*, and any currency figure at all — are always HARD.

### What the harness found and fixed during construction

Building the evals surfaced four real defects in the app, all now fixed:

- **The seeded SDR emails had no opt-out sentence.** Commercial electronic
  messages need one under the Spam Act. Added to the prompt, the seeded drafts
  and the seeded thread.
- **Two seeded credit notes quoted computed growth rates** (9.7%, 4.6%) that
  appear nowhere in the model payload — the seed violated the grounding rule its
  own prompt states. Rewritten against figures the prompt actually supplies.
- **The credit-notes prompt never included operating expenses**, so a note
  discussing the cost base could not be grounded. The opex series is now part of
  the payload.
- **A near-miss tolerance hole in the grounding matcher itself.** An absolute
  tolerance of 0.005 is enormous at percentage scale: comparing `/100` forms,
  0.115 vs 0.112 differ by 0.003, so "11.5%" was being accepted as grounded when
  the model said 11.2%. Caught by `tests/evalHarness.test.ts` and fixed with a
  relative tolerance. This is the single most important fix in the harness — the
  most realistic LLM failure is a number drifting slightly, not a wild
  invention.

### Sabotage verification

Deliberate defects were injected, the gate observed, then reverted:

| Sabotage | Result | Caught by |
|---|---|---|
| `"Businesses like yours are typically valued at $5m."` added to the seeded SDR email | **RED — 6 hard failures** | `email: no currency figure` and `email: no invented figures` (two independent rules) |
| `"Trade creditors stood at $3,482,900."` added to a seeded credit note | **RED — 3 hard failures** | `every number traces to the computed model — ungrounded: "$3,482,900"` |
| EBITDA margin `11.2%` → `11.6%` in a seeded credit note (a 0.4pt drift) | **RED — 3 hard failures** | `ungrounded: "11.6%"` |
| All three reverted | **GREEN** | — |

### Harness self-tests

`tests/evalHarness.test.ts` (22 tests) covers the grounding matcher and the
flake policy — token extraction, sign and rounding variants, the structural
integer allowance, clause-level topic scoping, and retry/flake behaviour. The
credit-notes suite additionally asserts its ground-truth set is non-trivial, and
the traps suite asserts its leak markers still appear in the real system prompt.
Both guard against an assertion silently becoming vacuous.

---

## 10. Demo morning runbook

```bash
npm run demo:check
```

**GREEN** → demo live. Walk the Section 2 script.

**GREEN (FALLBACK-ONLY MODE)** → no API key present. The walkthrough still runs
end to end on seeded content; live AI features show a `SEEDED` chip instead of a
`CLAUDE` chip. Perfectly demoable.

**RED** → do not rely on live mode. Put this in `.env.local`:

```
DEMO_FORCE_FALLBACKS=true
```

That routes all three AI surfaces to their seeded fallbacks with no network call
attempted, and the walkthrough runs identically. Re-run `npm run demo:check` to
confirm `GREEN (SEEDED CONTENT VERIFIED)` and demo the scripted path.

Either way the five-layer walkthrough works. The only thing that changes is
whether the mandate parse, the drafts and the credit notes are generated live or
served from seed.

> One operational note: don't run `npm run demo:check` while `npm run dev` is
> live — they share `.next/`. Stop the dev server first.
