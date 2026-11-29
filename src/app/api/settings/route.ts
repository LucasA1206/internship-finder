import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/security";
import { prisma } from "@/lib/db";
import { getDailySendCap, isDryRunDefault } from "@/lib/env";

const SettingsPatchSchema = z.object({
  autoSendEnabled: z.boolean().optional(),
  killSwitch: z.boolean().optional(),
  dailySendCap: z.number().int().min(1).max(25).optional(),
  dryRun: z.boolean().optional(),
});

export async function GET() {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  const settings = await prisma.appSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      autoSendEnabled: false,
      killSwitch: false,
      dailySendCap: getDailySendCap(),
      dryRun: isDryRunDefault(),
    },
  });

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const sentToday = await prisma.email.count({
    where: { status: "SENT", sentAt: { gte: startOfDay } },
  });

  return NextResponse.json({ settings, sentToday });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  const parsed = SettingsPatchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
  }
  const body = parsed.data;

  const settings = await prisma.appSettings.upsert({
    where: { id: "default" },
    update: {
      ...(body.autoSendEnabled !== undefined && { autoSendEnabled: body.autoSendEnabled }),
      ...(body.killSwitch !== undefined && { killSwitch: body.killSwitch }),
      ...(body.dailySendCap !== undefined && { dailySendCap: body.dailySendCap }),
      ...(body.dryRun !== undefined && { dryRun: body.dryRun }),
    },
    create: {
      id: "default",
      autoSendEnabled: body.autoSendEnabled ?? false,
      killSwitch: body.killSwitch ?? false,
      dailySendCap: body.dailySendCap ?? getDailySendCap(),
      dryRun: body.dryRun ?? isDryRunDefault(),
    },
  });

  return NextResponse.json({ settings });
}
