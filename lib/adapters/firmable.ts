import targetsSeed from "@/data/targets.json";
import type { MandateQuery, Target } from "../types";
import type { FirmableAdapter, Stage } from "./types";

/**
 * MOCK. Reads the seeded register instead of calling Firmable.
 *
 * SWAP POINT: replace the body of searchCompanies with a fetch to
 * api.firmable.com and map the response onto Target. Nothing outside this
 * file knows where the rows came from.
 */

export const FIRMABLE_STAGES: Stage[] = [
  { label: "Connecting to Firmable API…", ms: 700 },
  { label: "Querying 2.4m Australian companies…", ms: 850 },
  { label: "Applying mandate filters: industrials · building services · VIC…", ms: 800 },
  { label: "Overlaying ASIC director records…", ms: 750 },
  { label: "Ranking 16 matches by desk score…", ms: 650 },
];

export const TOTAL_FIRMABLE_MS = FIRMABLE_STAGES.reduce((a, s) => a + s.ms, 0);

function matchesLocation(target: Target, location: string): boolean {
  if (!location) return true;
  const loc = location.toLowerCase();
  if (loc.includes("australia")) return true;
  // Melbourne mandates cover the whole of VIC in this prototype.
  if (loc.includes("melbourne") || loc.includes("vic")) {
    return target.state === "VIC";
  }
  return true;
}

export const firmable: FirmableAdapter = {
  async searchCompanies(query: MandateQuery): Promise<Target[]> {
    const rows = (targetsSeed as Target[]).filter((t) =>
      matchesLocation(t, query.location),
    );
    // Hero pinned top, then desk score descending.
    return [...rows].sort((a, b) => {
      if (a.id === "tgt-001") return -1;
      if (b.id === "tgt-001") return 1;
      return b.deskScore - a.deskScore;
    });
  },
};

export function allTargets(): Target[] {
  return targetsSeed as Target[];
}
