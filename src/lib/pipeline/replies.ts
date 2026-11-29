import { prisma } from "@/lib/db";
import { loadMasterProfile, type MasterProfile } from "@/lib/profile";
import { deterministicHumanize } from "@/lib/guardrails/humanizer";
import { runFactCheck } from "@/lib/guardrails/fact-check";
import { runEmailLint } from "@/lib/guardrails/email-lint";
import { checkThreadStatus, createGmailDraft } from "@/lib/gmail/client";
import { getOrInitSettings } from "@/lib/pipeline/settings";

export function buildFollowUpDraft(params: {
  companyName: string;
  contactName: string | null;
  initialSubject: string;
  profile: MasterProfile;
}): { subject: string; body: string; citedFactIds: string[] } {
  const firstName = params.contactName?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Hi ${firstName},` : "Hi team,";
  const body = deterministicHumanize(`${greeting}

Following up briefly on my note about a Software Engineering internship at ${params.companyName} starting January 2027. Happy to share a quick demo of Uni-Tracker or chat for 15 minutes if the timing suits.

Thanks,
${params.profile.identity.name}
${params.profile.identity.phone}
${params.profile.identity.github}`);

  return {
    subject: params.initialSubject.startsWith("Re:")
      ? params.initialSubject
      : `Re: ${params.initialSubject}`,
    body,
    citedFactIds: ["identity-availability", "proj-unitracker-1"],
  };
}

export async function pollRepliesAndFollowUps() {
  const settings = await getOrInitSettings();
  const profile = loadMasterProfile();

  const sentEmails = await prisma.email.findMany({
    where: { status: "SENT", gmailThreadId: { not: null } },
    include: { company: true, contact: true },
  });

  let updated = 0;
  for (const email of sentEmails) {
    if (!email.gmailThreadId) continue;
    const status = await checkThreadStatus(email.gmailThreadId);
    if (status === "REPLIED") {
      await prisma.email.update({
        where: { id: email.id },
        data: { status: "REPLIED", repliedAt: new Date() },
      });
      await prisma.company.update({
        where: { id: email.companyId },
        data: { status: "REPLIED" },
      });
      await prisma.event.create({
        data: { companyId: email.companyId, type: "REPLY_DETECTED", payload: { emailId: email.id } },
      });
      updated++;
    } else if (status === "BOUNCED") {
      await prisma.email.update({
        where: { id: email.id },
        data: { status: "BOUNCED" },
      });
      await prisma.contact.update({
        where: { id: email.contactId },
        data: { bounced: true, suppressed: true },
      });
      await prisma.suppression.upsert({
        where: { email: email.contact.email },
        update: { reason: "BOUNCED" },
        create: { email: email.contact.email, domain: email.company.domain, reason: "BOUNCED" },
      });
      await prisma.company.update({
        where: { id: email.companyId },
        data: { status: "CLOSED" },
      });
      await prisma.event.create({
        data: { companyId: email.companyId, type: "BOUNCE_DETECTED", payload: { emailId: email.id } },
      });
      updated++;
    } else if (
      email.kind === "INITIAL" &&
      email.followUpDueAt &&
      email.followUpDueAt <= new Date() &&
      email.company.status === "SENT" &&
      email.contact.confidence !== "GUESSED"
    ) {
      const existingFollowUp = await prisma.email.findFirst({
        where: { companyId: email.companyId, kind: "FOLLOW_UP" },
      });
      if (existingFollowUp) continue;

      const draft = buildFollowUpDraft({
        companyName: email.company.name,
        contactName: email.contact.name,
        initialSubject: email.subject,
        profile,
      });

      const factCheck = runFactCheck({
        profile,
        citedFactIds: draft.citedFactIds,
        emailBody: draft.body,
        companyRealFact: email.company.realFact,
      });
      const lint = runEmailLint({
        kind: "FOLLOW_UP",
        subject: draft.subject,
        body: draft.body,
        companyName: email.company.name,
        contactName: email.contact.name,
        contactConfidence: email.contact.confidence,
        initialWordCount: email.body.trim().split(/\s+/).length,
      });

      if (!factCheck.passed || !lint.passed) continue;

      const gmailDraft = await createGmailDraft({
        to: email.contact.email,
        subject: draft.subject,
        body: draft.body,
        dryRun: settings.dryRun,
      });

      await prisma.email.create({
        data: {
          companyId: email.companyId,
          contactId: email.contactId,
          resumeVersionId: email.resumeVersionId,
          kind: "FOLLOW_UP",
          subject: draft.subject,
          body: draft.body,
          citedFactIds: draft.citedFactIds,
          lintPassed: true,
          factCheckPassed: true,
          humanized: true,
          status: "DRAFTED",
          gmailDraftId: gmailDraft.draftId,
        },
      });
      await prisma.company.update({
        where: { id: email.companyId },
        data: { status: "FOLLOW_UP_DUE" },
      });
      await prisma.event.create({
        data: { companyId: email.companyId, type: "FOLLOW_UP_DRAFTED", payload: { gmailDraftId: gmailDraft.draftId } },
      });
      updated++;
    }
  }

  return { checked: sentEmails.length, updated };
}
