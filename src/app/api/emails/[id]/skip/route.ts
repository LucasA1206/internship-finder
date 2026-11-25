import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/security";
import { prisma } from "@/lib/db";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const email = await prisma.email.findUnique({ where: { id } });
  if (!email) {
    return NextResponse.json({ error: "Email not found" }, { status: 404 });
  }

  await prisma.email.update({
    where: { id },
    data: { status: "SKIPPED" },
  });
  await prisma.company.update({
    where: { id: email.companyId },
    data: { status: "CLOSED", skipReason: "Skipped by user in review queue." },
  });
  await prisma.event.create({
    data: {
      companyId: email.companyId,
      type: "EMAIL_SKIPPED",
      payload: { emailId: id },
    },
  });

  return NextResponse.json({ ok: true });
}
