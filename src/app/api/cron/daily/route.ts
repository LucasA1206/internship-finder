import { NextRequest, NextResponse } from "next/server";
import { requireCronSecret } from "@/lib/security";
import { pollRepliesAndFollowUps, runPipelineBatch } from "@/lib/pipeline/orchestrator";

export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const auth = requireCronSecret(req);
  if (!auth.ok) return auth.response;

  try {
    const replies = await pollRepliesAndFollowUps();
    const batch = await runPipelineBatch({ limit: 5 });
    return NextResponse.json({ ok: true, replies, batch });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Cron failed" },
      { status: 500 }
    );
  }
}
