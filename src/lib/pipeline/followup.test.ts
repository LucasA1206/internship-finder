import { describe, expect, it } from "vitest";
import { loadMasterProfile } from "@/lib/profile";
import { buildFollowUpDraft } from "@/lib/pipeline/replies";
import { runFactCheck } from "@/lib/guardrails/fact-check";
import { runEmailLint } from "@/lib/guardrails/email-lint";

describe("buildFollowUpDraft", () => {
  const profile = loadMasterProfile();

  it("produces a shorter follow-up that passes fact-check and lint", () => {
    const draft = buildFollowUpDraft({
      companyName: "Acme EdTech",
      contactName: "Sarah Chen",
      initialSubject: "Software Engineering Intern - Jan 2027 (Acme EdTech)",
      profile,
    });

    const factCheck = runFactCheck({
      profile,
      citedFactIds: draft.citedFactIds,
      emailBody: draft.body,
    });
    const lint = runEmailLint({
      kind: "FOLLOW_UP",
      subject: draft.subject,
      body: draft.body,
      companyName: "Acme EdTech",
      contactName: "Sarah Chen",
      contactConfidence: "VERIFIED",
      initialWordCount: 87,
    });

    expect(draft.subject.startsWith("Re:")).toBe(true);
    expect(factCheck.passed).toBe(true);
    expect(lint.passed).toBe(true);
  });
});
