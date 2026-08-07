import { NextResponse } from "next/server";
import { DEFAULT_ANGLE } from "@/lib/prompts";
import { generateOutreachDrafts } from "@/lib/surfaces";

export async function POST(request: Request) {
  const { targetId, angle } = (await request.json()) as {
    targetId?: string;
    angle?: string;
  };

  const result = await generateOutreachDrafts(
    targetId ?? "",
    angle || DEFAULT_ANGLE,
  );

  return NextResponse.json({
    drafts: result.data,
    source: result.source,
    reason: result.reason,
  });
}
