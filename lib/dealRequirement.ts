import type { DealRequirement, FinanceModel } from "./types";

/**
 * The one-way bridge from the finance model into the buyer assessment.
 *
 * This is the ONLY place the two layers meet, and it reads in one direction.
 * The finance model proves the deal is bankable irrespective of who buys it;
 * the buyer assessment proves a particular buyer can close it. Nothing the
 * buyer does — no bridge instrument, no guarantee, no shortfall — may alter
 * the model. tests/buyerEngine.test.ts asserts that.
 *
 * The MID case is deliberate. The buyer is assessed against one fixed
 * requirement, not one that moves when the operator flips the normalisation
 * toggle in the Deal Room. The mid case is the headline case throughout.
 */
export function dealRequirement(model: FinanceModel): DealRequirement {
  const su = model.sourcesAndUses.mid;
  return {
    equityRequired: su.sponsorEquity,
    totalUses: su.totalUses,
    enterpriseValue: su.enterpriseValue,
    seniorDebt: su.seniorDebt,
  };
}
