import { NextResponse } from "next/server";
import { parseMandate } from "@/lib/surfaces";
import { setMandate } from "@/lib/store";

export async function POST(request: Request) {
  const { message } = (await request.json()) as { message?: string };
  const result = await parseMandate(message ?? "");
  setMandate(result.data.query);

  return NextResponse.json({
    ...result.data,
    source: result.source,
    reason: result.reason,
  });
}
