import { prisma } from "@/lib/db";
import { getDailySendCap, isDryRunDefault } from "@/lib/env";

export async function getOrInitSettings() {
  return prisma.appSettings.upsert({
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
}
