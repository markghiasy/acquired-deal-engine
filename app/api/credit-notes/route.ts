import { NextResponse } from "next/server";
import { generateCreditNotes } from "@/lib/surfaces";

export async function POST() {
  const result = await generateCreditNotes();

  return NextResponse.json({
    notes: result.data,
    source: result.source,
    reason: result.reason,
  });
}
