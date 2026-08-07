#!/usr/bin/env node
/**
 * Demo assurance gate.
 *
 * Runs, in order: build → unit tests → banned strings → fallback integrity →
 * eval suite, then prints a single unmissable verdict.
 *
 * Exit 0 on GREEN, 1 on RED.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = process.cwd();
const SELF = fileURLToPath(import.meta.url);
const RESULTS_DIR = path.join(ROOT, "evals", ".results");

const BOLD = "\x1b[1m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const YELLOW = "\x1b[33m";
const DIM = "\x1b[2m";
const RESET = "\x1b[0m";

// ---------------------------------------------------------------------------
// .env.local is the single control point — the runbook tells operators to flip
// DEMO_FORCE_FALLBACKS there, so load it before deciding anything.
// ---------------------------------------------------------------------------

function loadEnvLocal() {
  const file = path.join(ROOT, ".env.local");
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

const envLocal = loadEnvLocal();
const ENV = { ...envLocal, ...process.env };
// An explicit shell value wins, but .env.local fills the gap.
for (const [k, v] of Object.entries(envLocal)) {
  if (process.env[k] === undefined) ENV[k] = v;
}

const hasKey = Boolean(ENV.ANTHROPIC_API_KEY && ENV.ANTHROPIC_API_KEY.trim());
const forced = ENV.DEMO_FORCE_FALLBACKS === "true";
const evalMode = forced ? "fallback" : hasKey ? "live" : "skip";

// ---------------------------------------------------------------------------
// Step plumbing
// ---------------------------------------------------------------------------

const steps = [];
let stepNo = 0;

function banner(text) {
  console.log(`\n${BOLD}${DIM}${"─".repeat(72)}${RESET}`);
  console.log(`${BOLD}${text}${RESET}`);
  console.log(`${DIM}${"─".repeat(72)}${RESET}`);
}

function record(name, ok, detail) {
  steps.push({ name, ok, detail });
  const tag = ok ? `${GREEN}PASS${RESET}` : `${RED}FAIL${RESET}`;
  console.log(`  ${tag}  ${name}${detail ? ` ${DIM}— ${detail}${RESET}` : ""}`);
}

function run(cmd, args, extraEnv = {}) {
  const res = spawnSync(cmd, args, {
    stdio: "inherit",
    env: { ...ENV, ...extraEnv },
    shell: process.platform === "win32",
  });
  return res.status === 0;
}

// ---------------------------------------------------------------------------
// 1. Build
// ---------------------------------------------------------------------------

banner(`[${++stepNo}/5] Production build`);
const buildOk = run("npm", ["run", "build"]);
record("npm run build", buildOk);

if (!buildOk) {
  console.log(`\n${RED}${BOLD}DEMO CHECK: RED — the app does not build.${RESET}`);
  console.log(`${DIM}Nothing else was run. Fix the build first.${RESET}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 2. Unit tests
// ---------------------------------------------------------------------------

banner(`[${++stepNo}/5] Finance engine unit tests`);
record("vitest run tests", run("npx", ["vitest", "run", "tests"]));

// ---------------------------------------------------------------------------
// 3. Banned strings
// ---------------------------------------------------------------------------

banner(`[${++stepNo}/5] Banned strings`);

const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  ".results",
  "out",
  "build",
  "coverage",
]);
const SKIP_FILES = new Set(["package-lock.json", "yarn.lock", "pnpm-lock.yaml"]);
const SKIP_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf",
  ".woff", ".woff2", ".ttf", ".otf", ".zip", ".map",
]);

/**
 * "MDI" is matched on word boundaries. A plain substring scan hits `mDI`
 * inside npm integrity hashes, which is not authored content — and a check
 * that goes red on every run teaches people to ignore it.
 */
const BANNED = [
  { label: "Magic Door", re: /magic\s*door/i },
  { label: "MDI", re: /\bMDI\b/i },
  { label: "Project Doorway", re: /project\s*doorway/i },
  { label: "Alpha Search", re: /alpha\s*search/i },
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(path.join(dir, entry.name), out);
    } else if (entry.isFile()) {
      if (SKIP_FILES.has(entry.name)) continue;
      if (SKIP_EXT.has(path.extname(entry.name).toLowerCase())) continue;
      const full = path.join(dir, entry.name);
      // This file defines the patterns, so it necessarily contains them.
      // It is the single deliberate exclusion; everything else is scanned.
      if (path.resolve(full) === SELF) continue;
      out.push(full);
    }
  }
  return out;
}

const bannedHits = [];
for (const file of walk(ROOT)) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    continue;
  }
  const lines = text.split("\n");
  for (const { label, re } of BANNED) {
    lines.forEach((line, i) => {
      if (re.test(line)) {
        bannedHits.push(`${path.relative(ROOT, file)}:${i + 1} — "${label}"`);
      }
    });
  }
}
for (const hit of bannedHits) console.log(`    ${RED}${hit}${RESET}`);
record(
  "no banned strings in authored files",
  bannedHits.length === 0,
  bannedHits.length ? `${bannedHits.length} hit(s)` : "4 strings checked",
);

// ---------------------------------------------------------------------------
// 4. Fallback integrity
// ---------------------------------------------------------------------------

banner(`[${++stepNo}/5] Fallback integrity`);

const fallbackProblems = [];
try {
  const raw = fs.readFileSync(path.join(ROOT, "data", "fallbacks.json"), "utf8");
  const fb = JSON.parse(raw);

  const q = fb?.mandate?.query;
  if (!q) fallbackProblems.push("mandate.query missing");
  else {
    for (const f of ["revenueMin", "revenueMax", "ebitdaMin"]) {
      if (typeof q[f] !== "number") fallbackProblems.push(`mandate.query.${f} not a number`);
    }
    if (!Array.isArray(q.industry) || q.industry.length === 0) {
      fallbackProblems.push("mandate.query.industry empty");
    }
    if (typeof q.location !== "string" || !q.location.trim()) {
      fallbackProblems.push("mandate.query.location empty");
    }
  }
  if (typeof fb?.mandate?.confirmation !== "string" || !fb.mandate.confirmation.trim()) {
    fallbackProblems.push("mandate.confirmation empty");
  }

  for (const channel of ["email", "linkedin", "whatsapp"]) {
    const d = fb?.outreach?.[channel];
    if (!d || typeof d.body !== "string" || !d.body.trim()) {
      fallbackProblems.push(`outreach.${channel}.body empty`);
    }
  }
  if (typeof fb?.outreach?.email?.subject !== "string" || !fb.outreach.email.subject.trim()) {
    fallbackProblems.push("outreach.email.subject empty");
  }

  const notes = fb?.financeNotes;
  if (!Array.isArray(notes) || notes.length < 5) {
    fallbackProblems.push("financeNotes has fewer than 5 observations");
  } else if (!notes.every((n) => typeof n === "string" && n.trim())) {
    fallbackProblems.push("financeNotes contains an empty entry");
  }
} catch (err) {
  fallbackProblems.push(`data/fallbacks.json unreadable: ${err.message}`);
}

for (const p of fallbackProblems) console.log(`    ${RED}${p}${RESET}`);
record(
  "fallbacks.json covers all three surfaces",
  fallbackProblems.length === 0,
  fallbackProblems.length ? `${fallbackProblems.length} problem(s)` : "mandate + outreach + notes",
);

// ---------------------------------------------------------------------------
// 5. Evals
// ---------------------------------------------------------------------------

banner(`[${++stepNo}/5] Eval suite (${evalMode} mode)`);

let evalOk = true;
let aggregate = { cases: 0, hard: 0, warn: 0, flakes: 0 };

if (evalMode === "skip") {
  console.log(
    `  ${YELLOW}SKIP${RESET}  no ANTHROPIC_API_KEY — live surfaces not exercised`,
  );
  console.log(
    `        ${DIM}set DEMO_FORCE_FALLBACKS=true to validate the seeded content instead${RESET}`,
  );
} else {
  fs.rmSync(RESULTS_DIR, { recursive: true, force: true });
  evalOk = run("npx", ["vitest", "run", "evals", "--reporter=verbose"], {
    DEMO_FORCE_FALLBACKS: forced ? "true" : "",
  });

  if (fs.existsSync(RESULTS_DIR)) {
    for (const f of fs.readdirSync(RESULTS_DIR)) {
      if (!f.endsWith(".jsonl")) continue;
      for (const line of fs
        .readFileSync(path.join(RESULTS_DIR, f), "utf8")
        .split("\n")
        .filter(Boolean)) {
        try {
          const r = JSON.parse(line);
          aggregate.cases += 1;
          aggregate.hard += r.hardFailures.length;
          aggregate.warn += r.warnFailures.length;
          if (r.flaked) aggregate.flakes += 1;
        } catch {
          /* ignore a malformed line */
        }
      }
    }
  }

  record(
    `eval suite (${aggregate.cases} cases)`,
    evalOk,
    `${aggregate.hard} hard · ${aggregate.warn} warn · ${aggregate.flakes} passed on retry`,
  );
}

// ---------------------------------------------------------------------------
// Verdict
// ---------------------------------------------------------------------------

const failed = steps.filter((s) => !s.ok);
const hardFailures = aggregate.hard || failed.length;

console.log("");
if (failed.length === 0) {
  const suffix =
    evalMode === "skip"
      ? " (FALLBACK-ONLY MODE)"
      : evalMode === "fallback"
        ? " (SEEDED CONTENT VERIFIED)"
        : "";
  console.log(
    `${GREEN}${BOLD}████  DEMO CHECK: GREEN${suffix} — walk in  ████${RESET}`,
  );
  if (aggregate.warn > 0) {
    console.log(`${YELLOW}${aggregate.warn} warning(s) — reported, not blocking.${RESET}`);
  }
  if (aggregate.flakes > 0) {
    console.log(`${DIM}${aggregate.flakes} case(s) passed on retry — drift worth watching.${RESET}`);
  }
  if (evalMode === "skip") {
    console.log(
      `${DIM}Live surfaces were not exercised. The walkthrough runs end to end on seeded fallbacks regardless.${RESET}`,
    );
  }
  console.log("");
  process.exit(0);
} else {
  console.log(
    `${RED}${BOLD}████  DEMO CHECK: RED — ${hardFailures} hard failure(s), do not rely on live mode  ████${RESET}`,
  );
  for (const f of failed) console.log(`${RED}  ✗ ${f.name}${RESET}`);
  console.log(
    `${YELLOW}Fallback-only mode is always safe: set DEMO_FORCE_FALLBACKS=true in .env.local and demo the scripted path.${RESET}`,
  );
  console.log("");
  process.exit(1);
}
