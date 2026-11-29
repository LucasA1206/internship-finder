import { prisma } from "@/lib/db";
import { loadMasterProfile } from "@/lib/profile";
import { selectTailoredResume } from "@/lib/resume/tailor";
import { renderResumePdfBuffer } from "@/lib/resume/pdf";
import { canSendEmail, isSuppressed } from "@/lib/guardrails/dedup-suppression";
import { sendGmailDraft } from "@/lib/gmail/client";
import { getOrInitSettings } from "@/lib/pipeline/settings";

export async function approveAndSendEmail(
  emailId: string,
  mode: "APPROVAL" | "AUTO_SEND" = "APPROVAL"
) {
  const settings = await getOrInitSettings();
  const email = await prisma.email.findUnique({
    where: { id: emailId },
    include: { company: true, contact: true, resumeVersion: true },
  });

  if (!email) throw new Error("Email not found");
  if (!email.factCheckPassed || !email.lintPassed) {
    throw new Error("Cannot send: fact-check or lint did not pass.");
  }
  if (email.contact.confidence === "GUESSED") {
    throw new Error("Cannot send to a GUESSED email address.");
  }

  const suppressions = await prisma.suppression.findMany();
  if (isSuppressed(email.contact.email, email.company.domain, suppressions)) {
    throw new Error("Cannot send: contact or domain is suppressed.");
  }

  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const sentTodayCount = await prisma.email.count({
    where: { status: "SENT", sentAt: { gte: startOfDay } },
  });

  const capCheck = canSendEmail({
    sentTodayCount,
    dailyCap: settings.dailySendCap,
    killSwitch: settings.killSwitch,
    mode,
  });
  if (!capCheck.allowed) {
    throw new Error(capCheck.reason);
  }

  let attachmentBytes: Buffer | undefined;
  if (email.resumeVersion?.blobUrl?.startsWith("http")) {
    const pdfRes = await fetch(email.resumeVersion.blobUrl).catch(() => null);
    if (pdfRes?.ok) {
      attachmentBytes = Buffer.from(await pdfRes.arrayBuffer());
    }
  }
  if (!attachmentBytes) {
    const profile = loadMasterProfile();
    const tailored = selectTailoredResume(profile, {
      name: email.company.name,
      industry: email.company.industry,
      techStack: email.company.techStack,
      productSummary: email.company.productSummary,
    });
    attachmentBytes = await renderResumePdfBuffer(profile, tailored);
  }

  const sent = await sendGmailDraft({
    draftId: email.gmailDraftId ?? "",
    to: email.contact.email,
    subject: email.subject,
    body: email.body,
    attachmentBytes,
    dryRun: settings.dryRun,
  });

  const now = new Date();
  const followUpDueAt = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);

  await prisma.email.update({
    where: { id: email.id },
    data: {
      status: "SENT",
      approvedAt: email.approvedAt ?? now,
      sentAt: now,
      gmailMessageId: sent.messageId,
      gmailThreadId: sent.threadId,
      followUpDueAt,
    },
  });

  await prisma.company.update({
    where: { id: email.companyId },
    data: {
      status: email.kind === "FOLLOW_UP" ? "CLOSED" : "SENT",
      lastContactedAt: now,
    },
  });

  await prisma.event.create({
    data: {
      companyId: email.companyId,
      type: "EMAIL_SENT",
      payload: { emailId: email.id, kind: email.kind, messageId: sent.messageId, dryRun: settings.dryRun },
    },
  });

  return { messageId: sent.messageId, threadId: sent.threadId };
}
