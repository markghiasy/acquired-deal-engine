import buyersSeed from "@/data/buyers.json";
import type { Buyer } from "../types";
import type { BuyerAdapter } from "./types";

/**
 * MOCK. Reads the seeded buyer roster instead of calling a buyer CRM.
 *
 * SWAP POINT: replace getBuyers with your buyer-side source and map onto
 * Buyer. The relationship is one-to-many by design — a deal may be presented
 * to several buyers and each is assessed independently against the same
 * DealRequirement. The prototype seeds one.
 */

export const buyers: BuyerAdapter = {
  async getBuyers(targetId: string): Promise<Buyer[]> {
    return (buyersSeed as Buyer[]).filter((b) => b.targetId === targetId);
  },
};

export function allBuyers(): Buyer[] {
  return buyersSeed as Buyer[];
}

export function buyersForTarget(targetId: string): Buyer[] {
  return (buyersSeed as Buyer[]).filter((b) => b.targetId === targetId);
}
