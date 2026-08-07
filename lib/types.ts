// Four entities, per the brief. Everything else is derived or presentational.

export type TargetStatus =
  | "new"
  | "enriched"
  | "outreach"
  | "warm"
  | "rfi"
  | "deal_room";

export interface Target {
  id: string;
  companyName: string;
  website: string;
  suburb: string;
  state: string;
  postcode: string;
  sectorLane: string;
  source: string;
  sourceUrl: string;
  dateCaptured: string;
  headcountSignal: string;
  revenueEstimate: string;
  ebitdaEstimate: string;
  capitalIntensityNote: string;
  deskScore: number;
  confidence: "H" | "M" | "L";
  flags: string[];
  notes: string;
  phone: string;
  estYear: number | null;
  status: TargetStatus;
}

export interface BuySideSignal {
  signal: string;
  source: string;
  weight: "high" | "medium" | "low";
}

export interface Contact {
  id: string;
  targetId: string;
  name: string;
  role: string;
  tenureYears: number;
  linkedinUrl: string;
  facebookUrl: string;
  email: string;
  mobile: string;
  whatsapp: string;
  enrichmentSources: string[];
  buySideSignals: BuySideSignal[];
  ripenessScore: number;
  gmInPlace: boolean;
  ownerOutOfBusiness: boolean;
}

export type Channel = "email" | "linkedin" | "whatsapp";

export type MessageStatus =
  | "draft"
  | "approved"
  | "queued"
  | "sent"
  | "received";

export interface ConversationMessage {
  from: string;
  to: string;
  timestamp: string;
  subject?: string;
  body: string;
  direction: "outbound" | "inbound";
  status: MessageStatus;
  /** Relative label rendered in the thread, e.g. "21 days ago". */
  relativeLabel?: string;
  /** Marks the message that carries the Xero share event. */
  attachmentEvent?: boolean;
}

export type ConversationStage =
  | "draft"
  | "sent"
  | "replied"
  | "meeting"
  | "rfi_issued"
  | "rfi_fulfilled";

export interface Conversation {
  id: string;
  targetId: string;
  channel: Channel;
  messages: ConversationMessage[];
  stage: ConversationStage;
}

export interface DataRoomFile {
  name: string;
  type: string;
  source: string;
  uploadedAt: string;
  sizeKb: number;
}

export interface Deal {
  id: string;
  targetId: string;
  dataRoomFiles: DataRoomFile[];
  financeModel: FinanceModel | null;
  status: "awaiting_files" | "files_received" | "modelled";
}

// ---------------------------------------------------------------------------
// Mandate
// ---------------------------------------------------------------------------

export interface MandateQuery {
  industry: string[];
  revenueMin: number;
  revenueMax: number;
  ebitdaMin: number;
  location: string;
}

export interface MandateParseResult {
  query: MandateQuery;
  confirmation: string;
}

// ---------------------------------------------------------------------------
// Outreach drafts
// ---------------------------------------------------------------------------

export interface OutreachDraft {
  channel: Channel;
  subject?: string;
  body: string;
}

export interface OutreachDraftSet {
  email: OutreachDraft;
  linkedin: OutreachDraft;
  whatsapp: OutreachDraft;
}

// ---------------------------------------------------------------------------
// Finance model (computed — see lib/financeEngine.ts)
// ---------------------------------------------------------------------------

export interface AnnualLine {
  label: string;
  fy23: number;
  fy24: number;
  fy25: number;
  fy26: number;
  fy27: number;
  /** Percentage rows render differently and are excluded from currency formatting. */
  isPercent?: boolean;
  emphasis?: boolean;
}

export type NormalisationCase = "conservative" | "mid" | "optimistic";

export interface NormalisationBridge {
  base: number;
  ownerComp: number;
  rentProxy: number;
  addBacks: number;
  normalised: number;
  marginPct: number;
}

export interface ValuationRow {
  multiple: number;
  enterpriseValue: number;
  isBase: boolean;
}

export interface SourcesAndUses {
  seniorDebt: number;
  sponsorEquity: number;
  totalSources: number;
  enterpriseValue: number;
  transactionFees: number;
  workingCapitalInjection: number;
  totalUses: number;
}

export interface MonthlyIncomeStatement {
  month: string;
  revenue: number;
  cogs: number;
  grossProfit: number;
  employee: number;
  property: number;
  insurance: number;
  motorVehicleTravel: number;
  otherExpenses: number;
  totalOpex: number;
  ebitda: number;
  depreciation: number;
  ebit: number;
  financeCosts: number;
  profitBeforeTax: number;
  tax: number;
  npat: number;
}

export interface MonthlyBalanceSheet {
  month: string;
  cash: number;
  receivables: number;
  inventory: number;
  otherCurrentAssets: number;
  propertyPlantEquipment: number;
  totalAssets: number;
  payables: number;
  otherLiabilities: number;
  totalLiabilities: number;
  openingEquity: number;
  retainedEarnings: number;
  totalEquity: number;
  /** Assets − (liabilities + equity). Must be 0.00 every month. */
  balanceCheck: number;
}

export interface MonthlyCashFlow {
  month: string;
  npat: number;
  depreciation: number;
  movementReceivables: number;
  movementInventory: number;
  movementPayables: number;
  netCashFlow: number;
  openingCash: number;
  closingCash: number;
}

export interface DebtScheduleRow {
  month: number;
  openingDebt: number;
  interest: number;
  principal: number;
  payment: number;
  closingDebt: number;
}

export interface FinanceModel {
  annual: AnnualLine[];
  bridges: Record<NormalisationCase, NormalisationBridge>;
  valuation: Record<NormalisationCase, ValuationRow[]>;
  sourcesAndUses: Record<NormalisationCase, SourcesAndUses>;
  proformaOpeningBalanceSheet: { label: string; value: number; note?: string }[];
  monthlyIncomeStatement: MonthlyIncomeStatement[];
  monthlyBalanceSheet: MonthlyBalanceSheet[];
  monthlyCashFlow: MonthlyCashFlow[];
  // Leverage is struck off normalised EBITDA, so the debt schedule and every
  // coverage ratio move with the normalisation case.
  debtSchedule: Record<NormalisationCase, DebtScheduleRow[]>;
  annualDebtService: Record<NormalisationCase, number>;
  dscr: Record<NormalisationCase, { fy25: number; fy26: number; fy27: number }>;
  seniorDebtToEbitda: Record<
    NormalisationCase,
    { fy25: number; fy26: number; fy27: number }
  >;
  headline: {
    normalisedEbitdaMid: number;
    indicativeEvBase: number;
    dscrFy26: number;
    revenueFy26: number;
  };
  assumptions: { label: string; value: string; sourceNote: string }[];
}
