import type {
  Buyer,
  Contact,
  Conversation,
  CreditFile,
  DataRoomFile,
  MandateQuery,
  Target,
} from "../types";

/**
 * Every external system sits behind one of these interfaces. Swapping a mock
 * for a real integration means rewriting one file — see BUILD_NOTES.md.
 */

export interface FirmableAdapter {
  searchCompanies(query: MandateQuery): Promise<Target[]>;
}

export interface EnrichmentAdapter {
  enrichTarget(targetId: string): Promise<Contact | null>;
}

export interface GmailAdapter {
  getThread(targetId: string): Promise<Conversation | null>;
}

export interface XeroAdapter {
  getSharedFiles(targetId: string): Promise<DataRoomFile[]>;
}

/** Many buyers may be assessed against one target — hence an array. */
export interface BuyerAdapter {
  getBuyers(targetId: string): Promise<Buyer[]>;
}

export interface CreditBureauAdapter {
  getCreditFile(buyerId: string): Promise<CreditFile | null>;
}

/** A single labelled step in a "thinking" sequence. */
export interface Stage {
  label: string;
  ms: number;
}
