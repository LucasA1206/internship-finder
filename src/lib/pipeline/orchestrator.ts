import { prisma } from "@/lib/db";
import { loadMasterProfile } from "@/lib/profile";
import { getAIProvider } from "@/lib/ai/provider";
import { FAKE_DRY_RUN_COMPANIES, fetchFromPublicBoards } from "@/lib/discovery/sources";
import { scoreCompanyFit } from "@/lib/discovery/scoring";
import { findPublicContact } from "@/lib/contacts/finder";
import { selectTailoredResume } from "@/lib/resume/tailor";
import { renderResumePdfBuffer } from "@/lib/resume/pdf";
import { storeResumePdf } from "@/lib/resume/storage";
import { runFactCheck } from "@/lib/guardrails/fact-check";
import { runEmailLint } from "@/lib/guardrails/email-lint";
import { canSendEmail, isSuppressed, normalizeDomain } from "@/lib/guardrails/dedup-suppression";
import { checkThreadStatus, createGmailDraft, sendGmailDraft } from "@/lib/gmail/client";
import { getDailySendCap, isDryRunDefault } from "@/lib/env";

async function getOrInitSettings() {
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

export async function runPipelineBatch(options?: {
  useFakeFixtures?: boolean;
  limit?: number;
}) {
  const settings = await getOrInitSettings();
  const profile = loadMasterProfile();
  const ai = options?.useFakeFixtures
    ? new (await import("@/lib/ai/provider")).DeterministicFallbackAIProvider()
    : getAIProvider();
  const limit = options?.limit ?? 5;

  const jobRun = await prisma.jobRun.create({
    data: { jobType: "PIPELINE_BATCH", status: "RUNNING" },
  });

  let processedCount = 0;

  try {
    const seeds = options?.useFakeFixtures
      ? FAKE_DRY_RUN_COMPANIES.slice(0, limit)
      : (await fetchFromPublicBoards()).slice(0, limit);

    const suppressions = await prisma.suppression.findMany();

    for (const seed of seeds) {
      const domain = normalizeDomain(seed.domain);
      const existing = await prisma.company.findUnique({
        where: { domain },
        include: { emails: { take: 1 } },
      });
      if (
        existing &&
        (existing.emails.length > 0 ||
          (existing.status !== "DISCOVERED" && existing.status !== "CONTACT_FOUND"))
      ) {
        continue;
      }

      const enrichment = await ai.enrichCompanyFromPages({
        companyName: seed.name,
        domain,
        pageTexts: [seed.rawText],
      });

      const score = scoreCompanyFit({
        domain,
        location: enrichment.location,
        isAustralia: enrichment.isAustralia,
        sizeMin: enrichment.sizeMin,
        sizeMax: enrichment.sizeMax,
        stage: enrichment.stage,
        industry: enrichment.industry,
        techStack: enrichment.techStack,
        hasInternshipSignal: enrichment.hasInternshipSignal,
        lastContactedAt: existing?.lastContactedAt,
      });

      const company = await prisma.company.upsert({
        where: { domain },
        update: {
          location: enrichment.location,
          isAustralia: enrichment.isAustralia,
          sizeMin: enrichment.sizeMin,
          sizeMax: enrichment.sizeMax,
          stage: enrichment.stage,
          industry: enrichment.industry,
          productSummary: enrichment.productSummary,
          realFact: enrichment.realFact,
          techStack: enrichment.techStack,
          fitScore: score.fitScore,
          scoreReasons: score.reasons,
          status: score.skip ? "SKIPPED" : "DISCOVERED",
          skipReason: score.skipReason ?? null,
        },
        create: {
          name: seed.name,
          domain,
          websiteUrl: seed.websiteUrl,
          careersUrl: seed.careersUrl,
          source: seed.source,
          location: enrichment.location,
          isAustralia: enrichment.isAustralia,
          sizeMin: enrichment.sizeMin,
          sizeMax: enrichment.sizeMax,
          stage: enrichment.stage,
          industry: enrichment.industry,
          productSummary: enrichment.productSummary,
          realFact: enrichment.realFact,
          techStack: enrichment.techStack,
          fitScore: score.fitScore,
          scoreReasons: score.reasons,
          status: score.skip ? "SKIPPED" : "DISCOVERED",
          skipReason: score.skipReason ?? null,
        },
      });

      await prisma.event.create({
        data: {
          companyId: company.id,
          jobRunId: jobRun.id,
          type: score.skip ? "COMPANY_SKIPPED" : "COMPANY_DISCOVERED",
          payload: { fitScore: score.fitScore, reasons: score.reasons, skipReason: score.skipReason },
        },
      });

      if (score.skip) {
        processedCount++;
        continue;
      }

      // 2. Contact finding
      const foundContact =
        seed.fakeContact ??
        (await findPublicContact({
          domain,
          websiteUrl: company.websiteUrl,
          sizeMax: company.sizeMax,
        }));

      if (!foundContact || foundContact.confidence === "GUESSED") {
        await prisma.company.update({
          where: { id: company.id },
          data: { status: "SKIPPED", skipReason: "No verified or likely contact found." },
        });
        processedCount++;
        continue;
      }

      const suppressed = isSuppressed(foundContact.email, domain, suppressions);
      const contact = await prisma.contact.upsert({
        where: { companyId_email: { companyId: company.id, email: foundContact.email } },
        update: {
          name: foundContact.name,
          role: foundContact.role,
          confidence: foundContact.confidence,
          sourceUrl: foundContact.sourceUrl,
          suppressed,
        },
        create: {
          companyId: company.id,
          name: foundContact.name,
          role: foundContact.role,
          email: foundContact.email,
          confidence: foundContact.confidence,
          sourceUrl: foundContact.sourceUrl,
          suppressed,
        },
      });

      if (suppressed) {
        await prisma.company.update({
          where: { id: company.id },
          data: { status: "SKIPPED", skipReason: "Contact/domain is on suppression list." },
        });
        processedCount++;
        continue;
      }

      await prisma.company.update({
        where: { id: company.id },
        data: { status: "CONTACT_FOUND" },
      });

      // 3. Resume tailoring + PDF
      const tailored = selectTailoredResume(profile, {
        name: company.name,
        industry: company.industry,
        techStack: company.techStack,
        productSummary: company.productSummary,
      });
      const resumeTexts = [
        tailored.summaryLine,
        ...tailored.projects.flatMap((p) => p.bullets.map((b) => b.text)),
        ...tailored.experience.flatMap((e) => e.bullets.map((b) => b.text)),
        ...tailored.education.flatMap((ed) => ed.bullets.map((b) => b.text)),
      ];

      // 4. Draft email + Humanizer
      const draft = await ai.draftColdEmail({
        companyName: company.name,
        companyRealFact: company.realFact,
        productSummary: company.productSummary,
        techStack: company.techStack,
        contactName: contact.name,
        contactRole: contact.role,
        profile,
      });
      const humanizedBody = await ai.humanizeText(draft.body);

      // 5. Mandatory Fact-Check & Lint
      const factCheck = runFactCheck({
        profile,
        citedFactIds: draft.citedFactIds,
        emailBody: humanizedBody,
        selectedResumeItemIds: tailored.selectedItemIds,
        resumeTexts,
        companyRealFact: company.realFact,
      });

      const lint = runEmailLint({
        kind: "INITIAL",
        subject: draft.subject,
        body: humanizedBody,
        companyName: company.name,
        contactName: contact.name,
        contactConfidence: contact.confidence,
      });

      const pdfBuffer = await renderResumePdfBuffer(profile, tailored);
      const blobUrl = await storeResumePdf(company.id, pdfBuffer);

      const resumeVersion = await prisma.resumeVersion.create({
        data: {
          companyId: company.id,
          blobUrl,
          selectedItemIds: tailored.selectedItemIds,
          diffFromMaster: tailored.diffFromMaster,
          factCheckPassed: factCheck.passed,
          factCheckErrors: factCheck.errors,
        },
      });

      if (!factCheck.passed || !lint.passed) {
        await prisma.event.create({
          data: {
            companyId: company.id,
            jobRunId: jobRun.id,
            type: "GUARDRAIL_FAILED",
            payload: { factCheckErrors: factCheck.errors, lintErrors: lint.errors },
          },
        });
        processedCount++;
        continue;
      }

      const gmailDraft = await createGmailDraft({
        to: contact.email,
        subject: draft.subject,
        body: humanizedBody,
        attachmentBytes: pdfBuffer,
        dryRun: settings.dryRun,
      });

      await prisma.email.create({
        data: {
          companyId: company.id,
          contactId: contact.id,
          resumeVersionId: resumeVersion.id,
          kind: "INITIAL",
          subject: draft.subject,
          body: humanizedBody,
          citedFactIds: draft.citedFactIds,
          lintPassed: true,
          factCheckPassed: true,
          humanized: true,
          status: "DRAFTED",
          gmailDraftId: gmailDraft.draftId,
        },
      });

      await prisma.company.update({
        where: { id: company.id },
        data: { status: "DRAFTED" },
      });

      await prisma.event.create({
        data: {
          companyId: company.id,
          jobRunId: jobRun.id,
          type: "EMAIL_DRAFTED",
          payload: { subject: draft.subject, gmailDraftId: gmailDraft.draftId, dryRun: settings.dryRun },
        },
      });

      processedCount++;
    }

    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: { status: "COMPLETED", processedCount, finishedAt: new Date() },
    });

    return { jobRunId: jobRun.id, processedCount };
  } catch (err) {
    await prisma.jobRun.update({
      where: { id: jobRun.id },
      data: {
        status: "FAILED",
        processedCount,
        error: err instanceof Error ? err.message : String(err),
        finishedAt: new Date(),
      },
    });
    throw err;
  }
}

export async function approveAndSendEmail(emailId: string, mode: "APPROVAL" | "AUTO_SEND" = "APPROVAL") {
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
  const followUpDueAt = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000); // ~6 business days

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
    data: { status: "SENT", lastContactedAt: now },
  });

  await prisma.event.create({
    data: {
      companyId: email.companyId,
      type: "EMAIL_SENT",
      payload: { emailId: email.id, messageId: sent.messageId, dryRun: settings.dryRun },
    },
  });

  return { messageId: sent.messageId, threadId: sent.threadId };
}

export async function pollRepliesAndFollowUps() {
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
      email.company.status === "SENT"
    ) {
      await prisma.company.update({
        where: { id: email.companyId },
        data: { status: "FOLLOW_UP_DUE" },
      });
      updated++;
    }
  }

  return { checked: sentEmails.length, updated };
}
