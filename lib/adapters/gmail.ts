import heroThread from "@/data/hero-thread.json";
import type { Conversation } from "../types";
import type { GmailAdapter } from "./types";

/**
 * MOCK. Returns the seeded hero thread.
 *
 * SWAP POINT: replace getThread with a Gmail API users.threads.get call and
 * map the messages onto ConversationMessage. The operator address is in
 * lib/config.ts.
 */
export const gmail: GmailAdapter = {
  async getThread(targetId: string): Promise<Conversation | null> {
    const thread = heroThread as Conversation;
    return thread.targetId === targetId ? thread : null;
  },
};
