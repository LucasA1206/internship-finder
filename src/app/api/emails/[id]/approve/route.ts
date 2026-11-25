import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/security";
import { prisma } from "@/lib/db";
import { approveAndSendEmail } from "@/lib/pipeline/orchestrator";
import { runEmailLint } from "@/lib/guardrails/email-lint";
import { runFactCheck } from "@/lib/guardrails/fact-check";
import { loadMasterProfile } from "@/lib/profile";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as {
    subject?: string;
    body?: string;
  };

  const existing = await prisma.email.findUnique({
    where: { id },
    include: { company: true, contact: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Email not found" }, { status: 404 });
  }

  if (body.subject || body.body) {
    const nextSubject = body.subject ?? existing.subject;
    const nextBody = body.body ?? existing.body;
    const profile = loadMasterProfile();

    const factCheck = runFactCheck({
      profile,
      citedFactIds: (existing.citedFactIds as string[]) ?? [],
      emailBody: nextBody,
      companyRealFact: existing.company.realFact,
    });
    const lint = runEmailLint({
      kind: existing.kind,
      subject: nextSubject,
      body: nextBody,
      companyName: existing.company.name,
      contactName: existing.contact.name,
      contactConfidence: existing.contact.confidence,
    });

    if (!factCheck.passed || !lint.passed) {
      return NextResponse.json(
        { error: "Edited email failed guardrails", factCheck, lint },
        { status: 400 }
      );
    }

    await prisma.email.update({
      where: { id },
      data: { subject: nextSubject, body: nextBody },
    });
  }

  try {
    const result = await approveAndSendEmail(id, "APPROVAL");
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send" },
      { status: 400 }
    );
  }
}
