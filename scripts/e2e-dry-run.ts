import { loadMasterProfile } from "../src/lib/profile";
import { DeterministicFallbackAIProvider } from "../src/lib/ai/provider";
import { FAKE_DRY_RUN_COMPANIES } from "../src/lib/discovery/sources";
import { scoreCompanyFit } from "../src/lib/discovery/scoring";
import { selectTailoredResume } from "../src/lib/resume/tailor";
import { renderResumePdfBuffer } from "../src/lib/resume/pdf";
import { storeResumePdf } from "../src/lib/resume/storage";
import { runFactCheck } from "../src/lib/guardrails/fact-check";
import { runEmailLint } from "../src/lib/guardrails/email-lint";

async function main() {
  const profile = loadMasterProfile();
  const ai = new DeterministicFallbackAIProvider();

  console.log(`Running 3-company E2E dry run for ${profile.identity.name}...\n`);

  for (const seed of FAKE_DRY_RUN_COMPANIES) {
    const enrichment = await ai.enrichCompanyFromPages({
      companyName: seed.name,
      domain: seed.domain,
      pageTexts: [seed.rawText],
    });

    const score = scoreCompanyFit({
      domain: seed.domain,
      location: enrichment.location,
      isAustralia: enrichment.isAustralia,
      sizeMin: enrichment.sizeMin,
      sizeMax: enrichment.sizeMax,
      stage: enrichment.stage,
      industry: enrichment.industry,
      techStack: enrichment.techStack,
      hasInternshipSignal: enrichment.hasInternshipSignal,
    });

    if (score.skip) {
      throw new Error(`Unexpected skip for ${seed.name}: ${score.skipReason}`);
    }

    const contact = seed.fakeContact!;
    const tailored = selectTailoredResume(profile, {
      name: seed.name,
      industry: enrichment.industry,
      techStack: enrichment.techStack,
      productSummary: enrichment.productSummary,
    });

    const draft = await ai.draftColdEmail({
      companyName: seed.name,
      companyRealFact: enrichment.realFact,
      productSummary: enrichment.productSummary,
      techStack: enrichment.techStack,
      contactName: contact.name,
      contactRole: contact.role,
      profile,
    });

    const humanizedBody = await ai.humanizeText(draft.body);
    const resumeTexts = [
      tailored.summaryLine,
      ...tailored.projects.flatMap((p) => p.bullets.map((b) => b.text)),
      ...tailored.experience.flatMap((e) => e.bullets.map((b) => b.text)),
      ...tailored.education.flatMap((ed) => ed.bullets.map((b) => b.text)),
    ];

    const factCheck = runFactCheck({
      profile,
      citedFactIds: draft.citedFactIds,
      emailBody: humanizedBody,
      selectedResumeItemIds: tailored.selectedItemIds,
      resumeTexts,
      companyRealFact: enrichment.realFact,
    });

    const lint = runEmailLint({
      kind: "INITIAL",
      subject: draft.subject,
      body: humanizedBody,
      companyName: seed.name,
      contactName: contact.name,
      contactConfidence: contact.confidence,
    });

    if (!factCheck.passed || !lint.passed) {
      throw new Error(
        `Guardrails failed for ${seed.name}: ${JSON.stringify({ factCheck, lint })}`
      );
    }

    const pdfBuffer = await renderResumePdfBuffer(profile, tailored);
    const blobUrl = await storeResumePdf(`dryrun-${seed.domain}`, pdfBuffer);

    console.log(
      `✓ ${seed.name} | Score: ${score.fitScore}/100 | Contact: ${contact.email} (${contact.confidence}) | Email: ${lint.wordCount}w | PDF: ${pdfBuffer.length} bytes (${blobUrl})`
    );
  }

  console.log("\nAll 3 dry-run companies passed!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
