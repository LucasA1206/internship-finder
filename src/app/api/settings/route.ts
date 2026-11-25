import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/security";
import { prisma } from "@/lib/db";
import { getDailySendCap, isDryRunDefault } from "@/lib/env";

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

  const body = (await req.json()) as {
    autoSendEnabled?: boolean;
    killSwitch?: boolean;
    dailySendCap?: number;
    dryRun?: boolean;
  };

  const settings = await prisma.appSettings.upsert({
    where: { id: "default" },
    update: {
      ...(typeof body.autoSendEnabled === "boolean" && { autoSendEnabled: body.autoSendEnabled }),
      ...(typeof body.killSwitch === "boolean" && { killSwitch: body.killSwitch }),
      ...(typeof body.dailySendCap === "number" && {
        dailySendCap: Math.max(1, Math.min(25, body.dailySendCap)),
      }),
      ...(typeof body.dryRun === "boolean" && { dryRun: body.dryRun }),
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
