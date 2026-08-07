import type {
  Contact,
  Conversation,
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

/** A single labelled step in a "thinking" sequence. */
export interface Stage {
  label: string;
  ms: number;
}
