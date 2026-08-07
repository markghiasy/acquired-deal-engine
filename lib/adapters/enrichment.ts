import heroContact from "@/data/hero-contact.json";
import { allTargets } from "./firmable";
import type { Contact } from "../types";
import type { EnrichmentAdapter, Stage } from "./types";

/**
 * MOCK. Returns the seeded owner record for the hero, and a plausible
 * generated record for any other target so the layer works generically.
 *
 * SWAP POINT: replace enrichTarget with calls to your ASIC / LinkedIn /
 * contact-resolution providers and compute ripenessScore from the real signals.
 */

export const ENRICHMENT_STAGES: Stage[] = [
  { label: "Resolving director identity (ASIC)…", ms: 750 },
  { label: "Scanning LinkedIn…", ms: 800 },
  { label: "Matching socials + contact channels…", ms: 700 },
  { label: "Computing ripeness score…", ms: 650 },
];

const GENERIC_FIRST = ["Andrew", "Peter", "Susan", "David", "Robert", "Julie"];
const GENERIC_LAST = ["Callaghan", "Vasilis", "Trent", "Boyd", "Nastri", "Ferris"];

/** Deterministic pseudo-record so a re-run of the demo shows the same person. */
function syntheticContact(targetId: string): Contact | null {
  const target = allTargets().find((t) => t.id === targetId);
  if (!target) return null;

  const seed = Number(targetId.replace(/\D/g, "")) || 1;
  const first = GENERIC_FIRST[seed % GENERIC_FIRST.length];
  const last = GENERIC_LAST[(seed * 3) % GENERIC_LAST.length];
  const tenureYears = 11 + (seed % 14);
  const gmInPlace = seed % 3 === 0;

  const signals: Contact["buySideSignals"] = [
    {
      signal: `Owner tenure ${tenureYears} years`,
      source: "ASIC + LinkedIn",
      weight: tenureYears > 18 ? "high" : "medium",
    },
    {
      signal: gmInPlace ? "Second-tier manager identified" : "Owner still operational",
      source: "LinkedIn + website",
      weight: gmInPlace ? "high" : "low",
    },
    {
      signal: "Single-state footprint",
      source: "AMCA members register",
      weight: "medium",
    },
    {
      signal: "No filed financials — private company",
      source: "ASIC company extract",
      weight: "low",
    },
  ];

  const score = Math.min(
    82,
    38 +
      (tenureYears > 18 ? 14 : 7) +
      (gmInPlace ? 12 : 0) +
      (seed % 9),
  );

  const domain = target.website;
  return {
    id: `ct-${targetId.slice(-3)}`,
    targetId,
    name: `${first} ${last}`,
    role: "Director",
    tenureYears,
    linkedinUrl: `linkedin.com/in/${first.toLowerCase()}-${last.toLowerCase()}`,
    facebookUrl: `facebook.com/${domain.split(".")[0]}`,
    email: `${first.toLowerCase()}@${domain}`,
    mobile: `+61 4${String(10 + (seed % 80))} ${String(100 + (seed * 7) % 900)} ${String(100 + (seed * 13) % 900)}`,
    whatsapp: `+61 4${String(10 + (seed % 80))} ${String(100 + (seed * 7) % 900)} ${String(100 + (seed * 13) % 900)}`,
    enrichmentSources: [
      "Firmable director record",
      "ASIC company extract",
      "LinkedIn scan",
    ],
    buySideSignals: signals,
    ripenessScore: score,
    gmInPlace,
    ownerOutOfBusiness: false,
  };
}

export const enrichment: EnrichmentAdapter = {
  async enrichTarget(targetId: string): Promise<Contact | null> {
    if (targetId === "tgt-001") return heroContact as Contact;
    return syntheticContact(targetId);
  },
};
