import { buildFactIndex, type MasterProfile } from "@/lib/profile";

export interface FactCheckInput {
  profile: MasterProfile;
  citedFactIds: string[];
  emailBody?: string;
  selectedResumeItemIds?: string[];
  resumeTexts?: string[];
  companyRealFact?: string | null;
}

export interface FactCheckResult {
  passed: boolean;
  errors: string[];
}

const ALLOWED_FIXED_NUMBERS = new Set([
  "15", // 15-minute chat
  "2026",
  "2027",
  "2029",
  "2025",
  "2024",
  "2023",
  "2021",
  "14", // Next.js 14
  "1.5", // Gemini 1.5 Flash
  "3.11", // Python 3.11
]);

function extractNumbers(text: string): string[] {
  const matches = text.match(/\b\d+(?:\.\d+)?\b/g);
  return matches ?? [];
}

export function runFactCheck(input: FactCheckInput): FactCheckResult {
  const errors: string[] = [];
  const factIndex = buildFactIndex(input.profile);

  if (input.citedFactIds.length === 0) {
    errors.push("At least one cited master-profile fact ID is required.");
  }

  for (const id of input.citedFactIds) {
    if (!factIndex.has(id)) {
      errors.push(`Unknown cited fact ID: ${id}`);
    }
  }

  if (input.selectedResumeItemIds) {
    if (input.selectedResumeItemIds.length === 0) {
      errors.push("Tailored resume must select at least one master-profile item.");
    }
    for (const id of input.selectedResumeItemIds) {
      if (!factIndex.has(id)) {
        errors.push(`Unknown resume item ID: ${id}`);
      }
    }
  }

  // Build allowed numbers from master-profile + company real fact + fixed scheduling numbers
  const profileCorpus = [
    input.profile.identity.phone,
    input.profile.identity.availability,
    input.profile.identity.degree_summary,
    ...Array.from(factIndex.values()),
    input.companyRealFact ?? "",
  ].join(" ");

  const allowedNumbers = new Set<string>([
    ...extractNumbers(profileCorpus),
    ...ALLOWED_FIXED_NUMBERS,
  ]);

  const textsToCheck = [input.emailBody ?? "", ...(input.resumeTexts ?? [])].join(" ");
  for (const num of extractNumbers(textsToCheck)) {
    if (!allowedNumbers.has(num)) {
      errors.push(`Unverified numeric claim "${num}" not found in master-profile.json.`);
    }
  }

  return {
    passed: errors.length === 0,
    errors,
  };
}
