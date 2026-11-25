import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAllowedEmail } from "@/lib/env";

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
  const expected = process.env.CRON_SECRET;
  const header = req.headers.get("authorization");
  if (!expected || header !== `Bearer ${expected}`) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Unauthorized cron" }, { status: 401 }),
    };
  }
  return { ok: true as const };
}
