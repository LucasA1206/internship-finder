import { NextResponse } from "next/server";
import { requireSession } from "@/lib/security";
import { prisma } from "@/lib/db";

function escapeCsv(val: string | number | null | undefined): string {
  const str = val === null || val === undefined ? "" : String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET() {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  const companies = await prisma.company.findMany({
    orderBy: { fitScore: "desc" },
    include: { contacts: true, emails: { orderBy: { createdAt: "desc" }, take: 1 } },
  });

  const header = [
    "Company",
    "Domain",
    "Location",
    "FitScore",
    "Status",
    "ContactEmail",
    "Confidence",
    "EmailStatus",
    "SentAt",
  ].join(",");

  const rows = companies.map((c) => {
    const contact = c.contacts[0];
    const email = c.emails[0];
    return [
      escapeCsv(c.name),
      escapeCsv(c.domain),
      escapeCsv(c.location),
      escapeCsv(c.fitScore),
      escapeCsv(c.status),
      escapeCsv(contact?.email),
      escapeCsv(contact?.confidence),
      escapeCsv(email?.status),
      escapeCsv(email?.sentAt?.toISOString()),
    ].join(",");
  });

  const csv = [header, ...rows].join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="internship-finder-export.csv"',
    },
  });
}
