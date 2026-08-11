import { buildBuyerAssessment } from "@/lib/buyerEngine";
import { buyersForTarget } from "@/lib/adapters/buyers";
import { equifax } from "@/lib/adapters/equifax";
import { dealRequirement } from "@/lib/dealRequirement";
import { buildCreditSubmissionWorkbook } from "@/lib/exportWorkbook";
import { buildFinanceModel } from "@/lib/financeEngine";
import { SUBMISSION_FILENAME } from "@/lib/submission";

/**
 * The credit submission download.
 *
 * Everything is rebuilt server-side from the same seeds the UI renders, so the
 * workbook cannot drift from the screen and no model payload has to be posted
 * up. exceljs stays out of the client bundle as a result.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const targetId =
    new URL(request.url).searchParams.get("target") ?? "tgt-001";

  const buyer = buyersForTarget(targetId)[0];
  if (!buyer) {
    return new Response("No buyer on file for this target", { status: 404 });
  }

  const credit = await equifax.getCreditFile(buyer.id);
  if (!credit) {
    return new Response("No credit file on record for this buyer", {
      status: 404,
    });
  }

  const model = buildFinanceModel();
  const assessment = buildBuyerAssessment(
    buyer,
    credit,
    dealRequirement(model),
  );

  const generatedAt = new Date().toLocaleString("en-AU", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Australia/Melbourne",
  });

  const buffer = await buildCreditSubmissionWorkbook(
    model,
    assessment,
    generatedAt,
  );

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${SUBMISSION_FILENAME}"`,
      "Content-Length": String(buffer.length),
      "Cache-Control": "no-store",
    },
  });
}
