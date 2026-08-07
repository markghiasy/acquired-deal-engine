# Acquired — AI Deal Engine

A clickable prototype of an AI-led acquisition pipeline for Australian SME deals. Five layers — Mandate, Targets, Enrichment, Outreach, Deal Room — carry a single hero deal from a natural-language investment thesis through to a bank-grade three-way financial model, with humans gating every outbound action. Firmable, ASIC, LinkedIn, Gmail and Xero are mock adapters; Anthropic is the only real external call, and every AI feature has a seeded fallback so the demo runs with no API key at all.

## Quickstart

```bash
npm install
npm run dev          # http://localhost:3000
```

Optionally, for live AI features:

```bash
cp .env.local.example .env.local   # then add your ANTHROPIC_API_KEY
```

```bash
npm run build        # production build
npm test             # unit tests — finance engine + eval-harness self-tests
npm run eval         # eval suite over the three live AI surfaces
npm run demo:check   # the pre-demo gate — prints GREEN or RED
```

Run `npm run demo:check` before any live demo. It builds, runs the unit tests,
greps for banned strings, verifies the seeded fallbacks, runs the evals, and
prints a single verdict. With no API key it reports `GREEN (FALLBACK-ONLY MODE)`
— the walkthrough always works on seeded content.

See `BUILD_NOTES.md` for the demo script, architecture, integration swap points,
the assurance harness (§9) and the demo morning runbook (§10).
