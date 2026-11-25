import { NextResponse } from "next/server";
import { isDryRunDefault } from "@/lib/env";

export async function GET() {
  return NextResponse.json({ ok: true, dryRunDefault: isDryRunDefault() });
}
