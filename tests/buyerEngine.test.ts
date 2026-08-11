import { describe, expect, it } from "vitest";
import { buildBuyerAssessment, buildFundingStack } from "@/lib/buyerEngine";
import { buyersForTarget } from "@/lib/adapters/buyers";
import { scoreBand, scoreFraction } from "@/lib/adapters/equifax";
import { buildFinanceModel } from "@/lib/financeEngine";
import { dealRequirement } from "@/lib/dealRequirement";
import creditSeed from "@/data/credit-files.json";
import type { CreditFile } from "@/lib/types";

const buyer = buyersForTarget("tgt-001")[0];
const credit = (creditSeed as Record<string, CreditFile>)["byr-001"];
const model = buildFinanceModel();
const requirement = dealRequirement(model);
const a = buildBuyerAssessment(buyer, credit, requirement);

describe("deal requirement — the one-way read from the finance model", () => {
  it("takes the mid case, not the active case", () => {
    expect(requirement.equityRequired).toBe(model.sourcesAndUses.mid.sponsorEquity);
    expect(requirement.seniorDebt).toBe(model.sourcesAndUses.mid.seniorDebt);
    expect(requirement.totalUses).toBe(model.sourcesAndUses.mid.totalUses);
  });

  it("matches the figures the Deal Room shows", () => {
    expect(requirement.equityRequired).toBe(2942500);
    expect(requirement.seniorDebt).toBe(2587500);
    expect(requirement.totalUses).toBe(5530000);
    expect(requirement.enterpriseValue).toBe(5175000);
  });
});

describe("total economic equation", () => {
  it("totals assets including superannuation", () => {
    // 1,170,000 liquid + 3,350,000 property + 1,150,000 super + 180,000 other
    expect(a.totalAssets).toBe(5850000);
  });

  it("totals liabilities", () => {
    expect(a.totalLiabilities).toBe(1257000);
  });

  it("computes net worth", () => {
    expect(a.netWorth).toBe(4593000);
    expect(a.netWorth).toBe(a.totalAssets - a.totalLiabilities);
  });

  it("counts superannuation towards net worth but never towards cash-to-close", () => {
    expect(a.availableToClose).toBe(a.liquidAvailable + a.propertyReleaseTotal);

    // Doubling the fund moves net worth and nothing else. If super ever leaks
    // into capacity, this is the test that catches it.
    const doubled = buildBuyerAssessment(
      {
        ...buyer,
        superannuation: {
          ...buyer.superannuation,
          balance: buyer.superannuation.balance * 2,
        },
      },
      credit,
      requirement,
    );
    expect(doubled.netWorth).toBe(a.netWorth + buyer.superannuation.balance);
    expect(doubled.availableToClose).toBe(a.availableToClose);
    expect(doubled.shortfall).toBe(a.shortfall);
  });
});

describe("property release capacity", () => {
  it("releases the principal residence to the policy ceiling", () => {
    const ppr = a.propertyReleases[0];
    // 2,400,000 x 80% = 1,920,000 less 780,000 owed
    expect(ppr.maxDebtAtPolicy).toBe(1920000);
    expect(ppr.releasable).toBe(1140000);
    expect(ppr.postReleaseDebt).toBe(1920000);
  });

  it("releases the investment property to the policy ceiling", () => {
    const ip = a.propertyReleases[1];
    // 950,000 x 80% = 760,000 less 420,000 owed
    expect(ip.maxDebtAtPolicy).toBe(760000);
    expect(ip.releasable).toBe(340000);
    expect(ip.postReleaseDebt).toBe(760000);
  });

  it("totals the release", () => {
    expect(a.propertyReleaseTotal).toBe(1480000);
  });

  it("leaves both properties at exactly the 80% ceiling", () => {
    for (const r of a.propertyReleases) {
      expect(r.postReleaseLvr).toBeCloseTo(80, 6);
    }
  });

  /**
   * This is the assertion behind the guarantee section. If it ever goes green
   * with a non-zero value, the report is claiming security capacity that the
   * equity release has already consumed.
   */
  it("leaves NO unencumbered headroom once drawn — the guarantee cannot be secured", () => {
    for (const r of a.propertyReleases) expect(r.residualHeadroom).toBe(0);
    expect(a.unencumberedSecurityHeadroom).toBe(0);
  });

  it("does not release a property that is not drawn", () => {
    const undrawn = buildBuyerAssessment(
      {
        ...buyer,
        properties: buyer.properties.map((p) => ({
          ...p,
          releasedToFundEquity: false,
        })),
      },
      credit,
      requirement,
    );
    expect(undrawn.propertyReleaseTotal).toBe(0);
    // ...and the headroom comes back, which is the trade-off.
    expect(undrawn.unencumberedSecurityHeadroom).toBe(1480000);
  });

  it("never releases a negative amount on an over-geared asset", () => {
    const overGeared = buildBuyerAssessment(
      {
        ...buyer,
        properties: [
          {
            label: "Over-geared",
            kind: "Investment property",
            marketValue: 500000,
            mortgageBalance: 480000,
            maxLvr: 0.8,
            releasedToFundEquity: true,
          },
        ],
      },
      credit,
      requirement,
    );
    expect(overGeared.propertyReleaseTotal).toBe(0);
  });
});

describe("ability to close", () => {
  it("computes liquid available", () => {
    expect(a.liquidAvailable).toBe(1170000);
  });

  it("computes what the buyer can bring", () => {
    // 1,170,000 liquid + 1,480,000 released
    expect(a.availableToClose).toBe(2650000);
  });

  it("computes the shortfall against the equity requirement", () => {
    // 2,942,500 required less 2,650,000 available
    expect(a.shortfall).toBe(292500);
  });

  it("bridges the shortfall with headroom to spare", () => {
    expect(a.bridgeTotal).toBe(300000);
    expect(a.headroom).toBe(7500);
    expect(a.fundedPosition).toBe("shortfall_bridged");
  });

  it("reports skin in the game as a share of total uses", () => {
    // 2,942,500 / 5,530,000
    expect(a.equityContributionPct).toBeCloseTo(53.21, 2);
    expect(a.equityContributionPct).toBeGreaterThan(30);
  });

  it("clamps the shortfall at zero when the buyer is fully funded", () => {
    const rich = buildBuyerAssessment(buyer, credit, {
      ...requirement,
      equityRequired: 1000000,
    });
    expect(rich.shortfall).toBe(0);
    expect(rich.fundedPosition).toBe("funded");
  });

  it("flags an open shortfall when the bridge does not cover it", () => {
    const stretched = buildBuyerAssessment(buyer, credit, {
      ...requirement,
      equityRequired: 4000000,
    });
    expect(stretched.shortfall).toBe(1350000);
    expect(stretched.fundedPosition).toBe("shortfall_open");
    expect(stretched.headroom).toBeLessThan(0);
  });
});

describe("funding stack", () => {
  const stack = buildFundingStack(a);

  it("funds total uses with the stated surplus", () => {
    // 2,587,500 senior + 1,170,000 cash + 1,480,000 release + 300,000 vendor
    expect(stack.totalFunding).toBe(5537500);
    expect(stack.totalUses).toBe(5530000);
    expect(stack.surplus).toBe(7500);
  });

  it("never leaves uses unfunded", () => {
    expect(stack.totalFunding).toBeGreaterThanOrEqual(stack.totalUses);
  });

  it("keeps the senior debt line equal to the model's", () => {
    const senior = stack.rows.find((r) => r.party === "Lender")!;
    expect(senior.value).toBe(model.sourcesAndUses.mid.seniorDebt);
  });
});

describe("credit file", () => {
  it("bands the seeded score", () => {
    expect(credit.score).toBe(855);
    expect(scoreBand(credit.score)).toBe("Excellent");
    expect(credit.band).toBe(scoreBand(credit.score));
  });

  it("has a clean file", () => {
    expect(credit.defaults).toBe(0);
    expect(credit.judgments).toBe(0);
    expect(credit.bankruptcies).toBe(0);
    expect(credit.adverseEvents).toHaveLength(0);
  });

  it("bands the scale correctly at the boundaries", () => {
    expect(scoreBand(1200)).toBe("Excellent");
    expect(scoreBand(853)).toBe("Excellent");
    expect(scoreBand(852)).toBe("Very good");
    expect(scoreBand(661)).toBe("Good");
    expect(scoreBand(460)).toBe("Average");
    expect(scoreBand(0)).toBe("Below average");
  });

  it("fractions the scale for the meter, clamped", () => {
    expect(scoreFraction(600)).toBeCloseTo(0.5, 6);
    expect(scoreFraction(-50)).toBe(0);
    expect(scoreFraction(9999)).toBe(1);
  });
});

describe("decoupling from the finance model", () => {
  /**
   * The brief is explicit: the finance model proves the DEAL is bankable
   * irrespective of buyer. Nothing the buyer does may alter it. If someone
   * later wires the bridge back into the capital structure, this fails.
   */
  it("leaves the finance model byte-identical after an assessment runs", () => {
    const before = JSON.stringify(buildFinanceModel());
    buildBuyerAssessment(buyer, credit, requirement);
    expect(JSON.stringify(buildFinanceModel())).toBe(before);
  });

  it("does not add the bridge to senior debt", () => {
    expect(model.sourcesAndUses.mid.seniorDebt).toBe(2587500);
    expect(a.bridgeTotal).toBe(300000);
    // The bridge is buyer-side. It must never appear in the lender's exposure.
    expect(model.sourcesAndUses.mid.seniorDebt).not.toBe(2587500 + a.bridgeTotal);
  });
});

describe("seeded buyer integrity", () => {
  it("declares liabilities that reconcile with the property mortgages", () => {
    const mortgageLines = buyer.liabilities
      .filter((l) => l.label.startsWith("Mortgage"))
      .reduce((s, l) => s + l.value, 0);
    const propertyMortgages = buyer.properties.reduce(
      (s, p) => s + p.mortgageBalance,
      0,
    );
    expect(mortgageLines).toBe(propertyMortgages);
  });

  it("excludes superannuation with a stated reason", () => {
    expect(buyer.superannuation.exclusionNote).toMatch(/sole purpose|in-house/i);
    expect(buyer.superannuation.arrangement).toMatch(/business real property/i);
  });

  it("offers the guarantee as a covenant, not a charge", () => {
    expect(buyer.guarantee.form).toMatch(/unsecured|covenant/i);
    expect(buyer.guarantee.supportedBy.length).toBeGreaterThan(0);
  });
});
