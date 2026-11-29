import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/security";
import { pollRepliesAndFollowUps, runPipelineBatch } from "@/lib/pipeline/orchestrator";

export const maxDuration = 300;

const RunPipelineSchema = z
  .object({
    useFakeFixtures: z.boolean().optional(),
    limit: z.number().int().min(1).max(20).optional(),
    pollOnly: z.boolean().optional(),
  })
  .default({});

export async function POST(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  const parsed = RunPipelineSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid pipeline request" }, { status: 400 });
  }
  const body = parsed.data;

  try {
    if (body.pollOnly) {
      const replies = await pollRepliesAndFollowUps();
      return NextResponse.json({ ok: true, replies });
    }

    const batch = await runPipelineBatch({
      useFakeFixtures: Boolean(body.useFakeFixtures),
      limit: body.limit ?? 5,
    });

    return NextResponse.json({ ok: true, batch });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pipeline batch failed" },
      { status: 500 }
    );
  }
}
