import { NextResponse } from "next/server";
import { requireSession } from "@/lib/security";
import { prisma } from "@/lib/db";

export async function GET() {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  const companies = await prisma.company.findMany({
    orderBy: [{ fitScore: "desc" }, { updatedAt: "desc" }],
    include: {
      contacts: true,
      resumeVersions: { orderBy: { createdAt: "desc" }, take: 1 },
      emails: { orderBy: { createdAt: "desc" } },
      events: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });

  return NextResponse.json({ companies });
}
