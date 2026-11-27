import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/security";
import { pollRepliesAndFollowUps, runPipelineBatch } from "@/lib/pipeline/orchestrator";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => ({}))) as {
    useFakeFixtures?: boolean;
    limit?: number;
    pollOnly?: boolean;
  };

  try {
    if (body.pollOnly) {
      const replies = await pollRepliesAndFollowUps();
      return NextResponse.json({ ok: true, replies });
    }

    const batch = await runPipelineBatch({
      useFakeFixtures: Boolean(body.useFakeFixtures),
      limit: typeof body.limit === "number" ? body.limit : 5,
    });

    return NextResponse.json({ ok: true, batch });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pipeline batch failed" },
      { status: 500 }
    );
  }
}
