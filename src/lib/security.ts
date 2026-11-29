import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAllowedEmail } from "@/lib/env";
import { isValidCronHeader } from "@/lib/security-core";

export * from "@/lib/security-core";

export async function requireSession() {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (!session || !email || email !== getAllowedEmail()) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { ok: true as const, session };
}

export function requireCronSecret(req: NextRequest) {
  if (!isValidCronHeader(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Unauthorized cron" }, { status: 401 }),
    };
  }
  return { ok: true as const };
}
