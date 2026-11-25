import { isUrlAllowedByRobots } from "@/lib/discovery/robots";

export interface DiscoveredCompanySeed {
  name: string;
  domain: string;
  websiteUrl: string;
  careersUrl?: string;
  source: string;
  rawText: string;
  fakeContact?: {
    name: string;
    role: string;
    email: string;
    confidence: "VERIFIED" | "LIKELY" | "GUESSED";
    sourceUrl: string;
  };
}

export const FAKE_DRY_RUN_COMPANIES: DiscoveredCompanySeed[] = [
  {
    name: "Kookaburra EdTech",
    domain: "kookaburra-edtech.example.com.au",
    websiteUrl: "https://kookaburra-edtech.example.com.au",
    careersUrl: "https://kookaburra-edtech.example.com.au/careers",
    source: "dry-run-fixture",
    rawText:
      "Kookaburra EdTech is a Sydney startup (25 employees, early stage) building AI study tools in TypeScript, Next.js, PostgreSQL, and Gemini for Australian universities. We welcome software engineering interns.",
    fakeContact: {
      name: "Maya Patel",
      role: "CTO",
      email: "maya@kookaburra-edtech.example.com.au",
      confidence: "VERIFIED",
      sourceUrl: "https://kookaburra-edtech.example.com.au/team",
    },
  },
  {
    name: "HarbourFlow Systems",
    domain: "harbourflow.example.com.au",
    websiteUrl: "https://harbourflow.example.com.au",
    careersUrl: "https://harbourflow.example.com.au/jobs",
    source: "dry-run-fixture",
    rawText:
      "HarbourFlow Systems is an Australia-remote SaaS scale-up (90 employees, growth stage) automating logistics workflows with Python, FastAPI, TypeScript, and PostgreSQL.",
    fakeContact: {
      name: "Liam O'Connor",
      role: "Head of Engineering",
      email: "liam@harbourflow.example.com.au",
      confidence: "LIKELY",
      sourceUrl: "https://harbourflow.example.com.au/about",
    },
  },
  {
    name: "Southern Cross Analytics",
    domain: "southerncross-analytics.example.com.au",
    websiteUrl: "https://southerncross-analytics.example.com.au",
    careersUrl: "https://southerncross-analytics.example.com.au/careers",
    source: "dry-run-fixture",
    rawText:
      "Southern Cross Analytics is a Sydney ML and data platform (18 employees, early stage) using Python, BigQuery, and PostgreSQL for retail forecasting.",
    fakeContact: {
      name: "Hannah Wu",
      role: "Co-founder & CEO",
      email: "hannah@southerncross-analytics.example.com.au",
      confidence: "VERIFIED",
      sourceUrl: "https://southerncross-analytics.example.com.au/contact",
    },
  },
];

export interface PublicBoardTarget {
  type: "greenhouse" | "lever" | "ashby" | "workable";
  slug: string;
  companyName: string;
  domain: string;
}

// Permitted public ATS board endpoints (JSON APIs intended for public job embeds)
export const PUBLIC_AU_BOARD_TARGETS: PublicBoardTarget[] = [
  { type: "greenhouse", slug: "eucalyptus", companyName: "Eucalyptus", domain: "eucalyptus.vc" },
  { type: "greenhouse", slug: "safetyculture", companyName: "SafetyCulture", domain: "safetyculture.com" },
  { type: "lever", slug: "dovetailapp", companyName: "Dovetail", domain: "dovetail.com" },
  { type: "ashby", slug: "relevanceai", companyName: "Relevance AI", domain: "relevanceai.com" },
];

export async function fetchFromPublicBoards(
  targets: PublicBoardTarget[] = PUBLIC_AU_BOARD_TARGETS
): Promise<DiscoveredCompanySeed[]> {
  const results: DiscoveredCompanySeed[] = [];

  for (const target of targets) {
    try {
      let apiUrl = "";
      if (target.type === "greenhouse") {
        apiUrl = `https://boards-api.greenhouse.io/v1/boards/${target.slug}/jobs?content=true`;
      } else if (target.type === "lever") {
        apiUrl = `https://api.lever.co/v0/postings/${target.slug}?mode=json`;
      } else if (target.type === "ashby") {
        apiUrl = `https://api.ashbyhq.com/posting-api/job-board/${target.slug}`;
      } else {
        apiUrl = `https://apply.workable.com/api/v3/accounts/${target.slug}/jobs`;
      }

      const allowed = await isUrlAllowedByRobots(apiUrl);
      if (!allowed) continue;

      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(7000) });
      if (!res.ok) continue;

      const json = (await res.json()) as Record<string, unknown>;
      const rawText = JSON.stringify(json).slice(0, 6000);

      results.push({
        name: target.companyName,
        domain: target.domain,
        websiteUrl: `https://${target.domain}`,
        careersUrl: apiUrl,
        source: `ats:${target.type}`,
        rawText,
      });
    } catch {
      // Skip unreachable boards gracefully
    }
  }

  return results;
}
