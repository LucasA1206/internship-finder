import { prisma } from "@/lib/db";
import { loadMasterProfile } from "@/lib/profile";
import { DeterministicFallbackAIProvider, getAIProvider } from "@/lib/ai/provider";
import { FAKE_DRY_RUN_COMPANIES, fetchFromPublicBoards } from "@/lib/discovery/sources";
import { scoreCompanyFit } from "@/lib/discovery/scoring";
import { findPublicContact } from "@/lib/contacts/finder";
import { selectTailoredResume } from "@/lib/resume/tailor";
import { renderResumePdfBuffer } from "@/lib/resume/pdf";
import { storeResumePdf } from "@/lib/resume/storage";
import { runFactCheck } from "@/lib/guardrails/fact-check";
import { runEmailLint } from "@/lib/guardrails/email-lint";
import { isSuppressed, normalizeDomain } from "@/lib/guardrails/dedup-suppression";
import { createGmailDraft } from "@/lib/gmail/client";
import { getOrInitSettings } from "@/lib/pipeline/settings";

export { approveAndSendEmail } from "@/lib/pipeline/send";
export { pollRepliesAndFollowUps } from "@/lib/pipeline/replies";

export async function runPipelineBatch(options?: {
  useFakeFixtures?: boolean;
  limit?: number;
}) {
  const settings = await getOrInitSettings();
  const profile = loadMasterProfile();
  const ai = options?.useFakeFixtures
    ? new DeterministicFallbackAIProvider()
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
