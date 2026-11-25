import { isWithinCooldown, normalizeDomain } from "@/lib/guardrails/dedup-suppression";

const BLOCKED_DOMAINS = new Set(["metluma.com", "metluma.com.au", "linkedin.com", "seek.com.au"]);
const AVOIDED_INDUSTRIES = ["gambling", "betting", "casino", "crypto", "web3", "blockchain", "defence", "weapons", "tobacco"];
const PROFILE_STACK = ["typescript", "postgresql", "postgres", "next.js", "nextjs", "python", "fastapi", "gemini", "ai", "ml", "edtech", "sql"];

export interface ScoreInput {
  domain: string;
  location: string | null;
  isAustralia: boolean;
  sizeMin: number | null;
  sizeMax: number | null;
  stage: string | null;
  industry: string | null;
  techStack: string[];
  hasInternshipSignal: boolean;
  lastContactedAt?: Date | null;
}

export interface ScoreResult {
  skip: boolean;
  skipReason?: string;
  fitScore: number;
  reasons: string[];
}

export function scoreCompanyFit(input: ScoreInput, now: Date = new Date()): ScoreResult {
  const domain = normalizeDomain(input.domain);

  if (BLOCKED_DOMAINS.has(domain)) {
    return { skip: true, skipReason: "Domain is on blocklist.", fitScore: 0, reasons: [] };
  }

  if (isWithinCooldown(input.lastContactedAt, now, 90)) {
    return { skip: true, skipReason: "Contacted within last 90 days.", fitScore: 0, reasons: [] };
  }

  if (!input.isAustralia) {
    return { skip: true, skipReason: "Outside Australia.", fitScore: 0, reasons: [] };
  }

  if (input.sizeMin !== null && input.sizeMin > 500) {
    return { skip: true, skipReason: "Company size exceeds 500 employees.", fitScore: 0, reasons: [] };
  }

  const lowerIndustry = (input.industry ?? "").toLowerCase();
  for (const avoided of AVOIDED_INDUSTRIES) {
    if (lowerIndustry.includes(avoided)) {
      return { skip: true, skipReason: `Avoided industry (${avoided}).`, fitScore: 0, reasons: [] };
    }
  }

  let score = 0;
  const reasons: string[] = [];

  if ((input.location ?? "").toLowerCase().includes("sydney")) {
    score += 25;
    reasons.push("+25 Sydney-based");
  } else if (input.isAustralia) {
    score += 20;
    reasons.push("+20 Australia-remote");
  }

  const maxSize = input.sizeMax ?? input.sizeMin ?? 0;
  if (maxSize >= 2 && maxSize <= 500) {
    score += 15;
    reasons.push(`+15 Target size (${input.sizeMin ?? "?"}-${input.sizeMax ?? "?"})`);
  }

  if (input.stage && ["early", "growth", "scale-up"].includes(input.stage.toLowerCase())) {
    score += 15;
    reasons.push(`+15 Stage: ${input.stage}`);
  }

  const stackMatches = input.techStack.filter((t) =>
    PROFILE_STACK.some((p) => t.toLowerCase().includes(p))
  );
  if (stackMatches.length > 0) {
    const pts = Math.min(25, stackMatches.length * 7);
    score += pts;
    reasons.push(`+${pts} Stack overlap (${stackMatches.join(", ")})`);
  }

  if (lowerIndustry.includes("edtech") || lowerIndustry.includes("ai") || lowerIndustry.includes("saas")) {
    score += 10;
    reasons.push(`+10 Preferred industry (${input.industry})`);
  }

  if (input.hasInternshipSignal) {
    score += 10;
    reasons.push("+10 Internship/early-careers signal");
  }

  return {
    skip: false,
    fitScore: Math.min(100, score),
    reasons,
  };
}
