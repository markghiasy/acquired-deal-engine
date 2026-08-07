import type { DataRoomFile } from "../types";
import type { Stage, XeroAdapter } from "./types";

/**
 * MOCK. Returns the three files Graham's bookkeeper "shared" read-only.
 *
 * SWAP POINT: replace getSharedFiles with a Xero Accounting API call
 * (Reports/ProfitAndLoss + Reports/TrialBalance) against the connected tenant.
 */

export const XERO_FILES: DataRoomFile[] = [
  {
    name: "Meridian_FY23_P&L.xlsx",
    type: "xlsx",
    source: "Xero — read-only",
    uploadedAt: "2026-08-08T09:14:00+10:00",
    sizeKb: 148,
  },
  {
    name: "Meridian_FY24_P&L.xlsx",
    type: "xlsx",
    source: "Xero — read-only",
    uploadedAt: "2026-08-08T09:14:00+10:00",
    sizeKb: 151,
  },
  {
    name: "Meridian_FY25_GL_Export.xlsx",
    type: "xlsx",
    source: "Xero — read-only",
    uploadedAt: "2026-08-08T09:15:00+10:00",
    sizeKb: 2340,
  },
];

/** Files land one at a time so the data room visibly fills. */
export const XERO_FILE_ARRIVAL_MS = 900;

export const FINANCE_AGENT_STAGES: Stage[] = [
  { label: "Parsing 3 years of general ledger…", ms: 900 },
  { label: "Normalising owner-related add-backs…", ms: 850 },
  { label: "Building 3-way monthly model…", ms: 900 },
  { label: "Stress-testing debt serviceability…", ms: 800 },
  { label: "Model balanced ✓", ms: 600 },
];

export const xero: XeroAdapter = {
  async getSharedFiles(targetId: string): Promise<DataRoomFile[]> {
    return targetId === "tgt-001" ? XERO_FILES : [];
  },
};
