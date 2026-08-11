/**
 * Pure computation of a buyer's ability to close — the total economic
 * equation, the property release capacity, the shortfall and the bridge.
 *
 * No React, no I/O, no randomness. Deliberately does NOT import
 * financeEngine.ts: the deal's bankability and the buyer's capacity are
 * assessed independently, and the only value that crosses is DealRequirement,
 * passed in by the caller. Covered by tests/buyerEngine.test.ts.
 */

import type {
  Buyer,
  BuyerAssessment,
  CreditFile,
  DealRequirement,
  FundedPosition,
  PropertyRelease,
} from "./types";

/** Local copy rather than importing financeEngine's — see the module note. */
function round2(n: number): number {
  return Math.round(n * 100) / 100 + 0;
}

function sum(values: number[]): number {
  return round2(values.reduce((a, b) => a + b, 0));
}

// ---------------------------------------------------------------------------
// Property release capacity
//
// A lender will advance up to maxLvr against market value. What the buyer can
// actually pull out is that ceiling less what is already owed. Once drawn, the
// asset sits AT the ceiling and has no headroom left to secure anything else —
// which is precisely why the guarantee is a covenant rather than a charge.
// ---------------------------------------------------------------------------

export function computePropertyRelease(p: Buyer["properties"][number]): PropertyRelease {
  const maxDebtAtPolicy = round2(p.marketValue * p.maxLvr);
  const capacity = Math.max(0, round2(maxDebtAtPolicy - p.mortgageBalance));
  const releasable = p.releasedToFundEquity ? capacity : 0;
  const postReleaseDebt = round2(p.mortgageBalance + releasable);

  return {
    label: p.label,
    kind: p.kind,
    marketValue: p.marketValue,
    mortgageBalance: p.mortgageBalance,
    maxLvr: p.maxLvr,
    maxDebtAtPolicy,
    releasable,
    postReleaseDebt,
    postReleaseLvr: round2((postReleaseDebt / p.marketValue) * 100),
    residualHeadroom: Math.max(0, round2(maxDebtAtPolicy - postReleaseDebt)),
  };
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

export function buildBuyerAssessment(
  buyer: Buyer,
  credit: CreditFile,
  requirement: DealRequirement,
): BuyerAssessment {
  const propertyReleases = buyer.properties.map(computePropertyRelease);

  const propertyMarketValue = sum(buyer.properties.map((p) => p.marketValue));
  const liquidAvailable = sum(buyer.liquid.map((l) => l.value));
  const otherAssetsTotal = sum(buyer.otherAssets.map((a) => a.value));

  // Superannuation counts towards net worth but never towards cash-to-close.
  const totalAssets = sum([
    liquidAvailable,
    propertyMarketValue,
    buyer.superannuation.balance,
    otherAssetsTotal,
  ]);
  const totalLiabilities = sum(buyer.liabilities.map((l) => l.value));
  const netWorth = round2(totalAssets - totalLiabilities);

  const propertyReleaseTotal = sum(propertyReleases.map((r) => r.releasable));
  const availableToClose = round2(liquidAvailable + propertyReleaseTotal);

  const shortfall = Math.max(
    0,
    round2(requirement.equityRequired - availableToClose),
  );
  const bridgeTotal = sum(buyer.bridge.map((b) => b.amount));
  const headroom = round2(bridgeTotal - shortfall);

  let fundedPosition: FundedPosition = "funded";
  if (shortfall > 0) {
    fundedPosition = bridgeTotal >= shortfall ? "shortfall_bridged" : "shortfall_open";
  }

  return {
    buyer,
    credit,
    requirement,

    totalAssets,
    totalLiabilities,
    netWorth,

    liquidAvailable,
    propertyReleases,
    propertyReleaseTotal,
    availableToClose,

    shortfall,
    bridgeTotal,
    headroom,
    fundedPosition,

    equityContributionPct: round2(
      (requirement.equityRequired / requirement.totalUses) * 100,
    ),
    unencumberedSecurityHeadroom: sum(
      propertyReleases.map((r) => r.residualHeadroom),
    ),
  };
}

/**
 * The funding stack as it appears on the term sheet. Senior debt is the
 * lender's; everything else is the buyer's to prove.
 */
export function buildFundingStack(a: BuyerAssessment) {
  const rows = [
    { label: "Senior debt (business bank)", value: a.requirement.seniorDebt, party: "Lender" },
    { label: "Buyer cash — liquid", value: a.liquidAvailable, party: "Buyer" },
    {
      label: "Buyer equity release — property",
      value: a.propertyReleaseTotal,
      party: "Buyer",
    },
    ...a.buyer.bridge.map((b) => ({
      label: b.label,
      value: b.amount,
      party: "Bridge",
    })),
  ];

  const totalFunding = sum(rows.map((r) => r.value));
  return {
    rows,
    totalFunding,
    totalUses: a.requirement.totalUses,
    surplus: round2(totalFunding - a.requirement.totalUses),
  };
}
