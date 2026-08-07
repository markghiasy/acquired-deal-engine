import "server-only";

import { enrichment } from "./adapters/enrichment";
import { gmail } from "./adapters/gmail";
import { allTargets } from "./adapters/firmable";
import { XERO_FILES } from "./adapters/xero";
import type { Contact, Conversation, Deal, MandateQuery, Target } from "./types";

/**
 * Server-side singleton, seeded once from /data. No database — a process
 * restart re-seeds, which is exactly what you want between demo runs.
 *
 * API routes resolve entities through here so prompts are built from the same
 * canonical records the UI is showing.
 */

interface StoreShape {
  targets: Map<string, Target>;
  contacts: Map<string, Contact>;
  conversations: Map<string, Conversation>;
  deals: Map<string, Deal>;
  mandate: MandateQuery | null;
}

declare global {
  // eslint-disable-next-line no-var
  var __acquiredStore: StoreShape | undefined;
}

function seed(): StoreShape {
  const targets = new Map<string, Target>();
  for (const t of allTargets()) targets.set(t.id, t);

  const deals = new Map<string, Deal>();
  deals.set("tgt-001", {
    id: "deal-001",
    targetId: "tgt-001",
    dataRoomFiles: XERO_FILES,
    financeModel: null,
    status: "files_received",
  });

  return {
    targets,
    contacts: new Map(),
    conversations: new Map(),
    deals,
    mandate: null,
  };
}

// Survives Next.js dev-server hot reloads.
const store: StoreShape = globalThis.__acquiredStore ?? seed();
if (process.env.NODE_ENV !== "production") globalThis.__acquiredStore = store;

export function getTarget(id: string): Target | undefined {
  return store.targets.get(id);
}

export async function getContact(targetId: string): Promise<Contact | null> {
  const cached = store.contacts.get(targetId);
  if (cached) return cached;
  const fresh = await enrichment.enrichTarget(targetId);
  if (fresh) store.contacts.set(targetId, fresh);
  return fresh;
}

export async function getConversation(
  targetId: string,
): Promise<Conversation | null> {
  const cached = store.conversations.get(targetId);
  if (cached) return cached;
  const fresh = await gmail.getThread(targetId);
  if (fresh) store.conversations.set(targetId, fresh);
  return fresh;
}

export function getDeal(targetId: string): Deal | undefined {
  return store.deals.get(targetId);
}

export function setMandate(q: MandateQuery): void {
  store.mandate = q;
}

export function getMandate(): MandateQuery | null {
  return store.mandate;
}
