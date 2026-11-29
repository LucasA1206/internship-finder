import { describe, expect, it } from "vitest";
import { scoreCompanyFit } from "@/lib/discovery/scoring";

describe("scoreCompanyFit", () => {
  it("skips blocklisted, non-AU, >500 size, avoided industries, and 90-day cooldown", () => {
    expect(
      scoreCompanyFit({
        domain: "https://metluma.com.au",
        location: "Sydney",
        isAustralia: true,
        sizeMin: 10,
        sizeMax: 30,
        stage: "growth",
        industry: "SaaS",
        techStack: ["TypeScript"],
        hasInternshipSignal: false,
      }).skip
    ).toBe(true);

    expect(
      scoreCompanyFit({
        domain: "us-startup.com",
        location: "San Francisco",
        isAustralia: false,
        sizeMin: 20,
        sizeMax: 50,
        stage: "growth",
        industry: "SaaS",
        techStack: ["TypeScript"],
        hasInternshipSignal: false,
      }).skip
    ).toBe(true);

    expect(
      scoreCompanyFit({
        domain: "bigcorp.com.au",
        location: "Sydney",
        isAustralia: true,
        sizeMin: 600,
        sizeMax: 1000,
        stage: "enterprise",
        industry: "SaaS",
        techStack: ["TypeScript"],
        hasInternshipSignal: true,
      }).skip
    ).toBe(true);

    expect(
      scoreCompanyFit({
        domain: "betco.com.au",
        location: "Sydney",
        isAustralia: true,
        sizeMin: 20,
        sizeMax: 50,
        stage: "growth",
        industry: "Online Gambling",
        techStack: ["TypeScript"],
        hasInternshipSignal: false,
      }).skip
    ).toBe(true);
  });

  it("scores Sydney, target size, stage, stack overlap, and internship signals", () => {
    const res = scoreCompanyFit({
      domain: "edtech.com.au",
      location: "Sydney, NSW",
      isAustralia: true,
      sizeMin: 15,
      sizeMax: 60,
      stage: "growth",
      industry: "EdTech",
      techStack: ["TypeScript", "PostgreSQL", "Next.js", "Gemini"],
      hasInternshipSignal: true,
    });
    expect(res.skip).toBe(false);
    expect(res.fitScore).toBe(100);
    expect(res.reasons.length).toBeGreaterThanOrEqual(5);
  });
});
