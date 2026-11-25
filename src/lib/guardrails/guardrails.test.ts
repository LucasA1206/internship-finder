import { describe, expect, it } from "vitest";
import { loadMasterProfile } from "@/lib/profile";
import { runFactCheck } from "@/lib/guardrails/fact-check";
import { runEmailLint } from "@/lib/guardrails/email-lint";
import { deterministicHumanize } from "@/lib/guardrails/humanizer";
import {
  canSendEmail,
  isSuppressed,
  isWithinCooldown,
  normalizeDomain,
} from "@/lib/guardrails/dedup-suppression";

describe("fact-check", () => {
  const profile = loadMasterProfile();

  it("passes when all fact IDs and numbers exist in master-profile.json", () => {
    const res = runFactCheck({
      profile,
      citedFactIds: ["proj-unitracker-1", "metric-gpa", "exp-metluma-1"],
      emailBody:
        "I built Uni-Tracker using the Canvas API and maintain a 6.5 GPA at UTS. I am available full-time from January 2027 for a 15-minute chat.",
      selectedResumeItemIds: ["proj-unitracker-1", "exp-metluma-1", "award-deans-list-2026"],
      resumeTexts: ["Maintained a 6.5 GPA throughout four semesters."],
    });
    expect(res.passed).toBe(true);
    expect(res.errors).toEqual([]);
  });

  it("fails when an unknown fact ID or unverified number is used", () => {
    const res = runFactCheck({
      profile,
      citedFactIds: ["proj-invented-99"],
      emailBody: "I increased revenue by 42% at a startup.",
      selectedResumeItemIds: ["proj-unitracker-1"],
    });
    expect(res.passed).toBe(false);
    expect(res.errors.some((e) => e.includes("proj-invented-99"))).toBe(true);
    expect(res.errors.some((e) => e.includes("42"))).toBe(true);
  });
});

describe("email-lint", () => {
  it("passes a clean, short, specific email", () => {
    const res = runEmailLint({
      kind: "INITIAL",
      subject: "Software Engineering Intern - Jan 2027 (UTS)",
      body: `Hi Sarah,

I noticed Acme EdTech's recent Canvas integration update.

I'm a second-year Software Engineering student at UTS (6.5 GPA) and built Uni-Tracker using TypeScript, PostgreSQL, the Canvas API, and the Gemini API. At Metluma, I also automated manual admin workflows.

Would you be open to a 15-minute chat, or could you point me to the right person? I'm available full-time from January 2027.

Thanks,
Lucas Ableson
0490496662
https://github.com/LucasA1206`,
      companyName: "Acme EdTech",
      contactName: "Sarah Chen",
      contactConfidence: "VERIFIED",
    });
    expect(res.passed).toBe(true);
    expect(res.wordCount).toBeLessThan(120);
  });

  it("blocks guessed emails, banned phrases, placeholders, and >=120 words", () => {
    const longBody = Array(125).fill("word").join(" ");
    const res = runEmailLint({
      kind: "INITIAL",
      subject: "AMAZING INTERN!!",
      body: `Hi [Name], I hope this email finds you well. ${longBody}`,
      companyName: "Acme",
      contactName: "Sarah",
      contactConfidence: "GUESSED",
    });
    expect(res.passed).toBe(false);
    expect(res.errors.length).toBeGreaterThanOrEqual(4);
  });
});

describe("humanizer", () => {
  it("removes em-dashes and stiff AI transitions without altering numbers or facts", () => {
    const input = "I hope this email finds you well. Furthermore, I built Uni-Tracker — with a 6.5 GPA.";
    const out = deterministicHumanize(input);
    expect(out).not.toContain("—");
    expect(out).not.toContain("Furthermore");
    expect(out).toContain("6.5 GPA");
    expect(out).toContain("Uni-Tracker");
  });
});

describe("deduplication, suppression, and send caps", () => {
  it("normalizes domains and enforces 90-day cooldown", () => {
    expect(normalizeDomain("https://www.Example.com/careers")).toBe("example.com");
    const recent = new Date("2026-10-01T00:00:00Z");
    const now = new Date("2026-11-25T00:00:00Z");
    expect(isWithinCooldown(recent, now, 90)).toBe(true);
    const old = new Date("2026-07-01T00:00:00Z");
    expect(isWithinCooldown(old, now, 90)).toBe(false);
  });

  it("checks suppression by email or domain", () => {
    const list = [{ email: "no@acme.com", domain: "acme.com" }];
    expect(isSuppressed("other@acme.com", "https://www.acme.com", list)).toBe(true);
    expect(isSuppressed("hi@other.com", "other.com", list)).toBe(false);
  });

  it("enforces kill switch, daily cap, and Sydney Tue-Thu 8:30-11:00 window", () => {
    expect(
      canSendEmail({ sentTodayCount: 2, dailyCap: 10, killSwitch: true, mode: "APPROVAL" }).allowed
    ).toBe(false);
    expect(
      canSendEmail({ sentTodayCount: 10, dailyCap: 10, killSwitch: false, mode: "APPROVAL" }).allowed
    ).toBe(false);
    // Tue 2026-11-24 09:00 AEDT (UTC+11) = 2026-11-23T22:00:00Z
    const tueMorningSydney = new Date("2026-11-23T22:00:00Z");
    expect(
      canSendEmail({
        sentTodayCount: 0,
        dailyCap: 10,
        killSwitch: false,
        mode: "AUTO_SEND",
        now: tueMorningSydney,
      }).allowed
    ).toBe(true);
    // Sat in Sydney = 2026-11-27T22:00:00Z
    const satMorningSydney = new Date("2026-11-27T22:00:00Z");
    expect(
      canSendEmail({
        sentTodayCount: 0,
        dailyCap: 10,
        killSwitch: false,
        mode: "AUTO_SEND",
        now: satMorningSydney,
      }).allowed
    ).toBe(false);
  });
});
