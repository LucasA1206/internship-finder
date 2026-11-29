import { isUrlAllowedByRobots } from "@/lib/discovery/robots";
import { normalizeDomain } from "@/lib/guardrails/dedup-suppression";
import { fetchBoundedText } from "@/lib/security";

export interface FoundContact {
  name: string | null;
  role: string | null;
  email: string;
  confidence: "VERIFIED" | "LIKELY" | "GUESSED";
  sourceUrl: string;
}

export function targetRolesForSize(sizeMax: number | null): string[] {
  if (!sizeMax || sizeMax < 30) {
    return ["Founder", "CEO", "CTO"];
  }
  if (sizeMax <= 200) {
    return ["CTO", "Head of Engineering", "Engineering Manager"];
  }
  return ["Engineering Manager", "Early-Careers Recruiter", "Talent"];
}

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

export async function findPublicContact(params: {
  domain: string;
  websiteUrl: string;
  sizeMax: number | null;
}): Promise<FoundContact | null> {
  const domain = normalizeDomain(params.domain);
  const paths = ["", "/about", "/team", "/contact", "/careers"];
  const targetRoles = targetRolesForSize(params.sizeMax);

  for (const p of paths) {
    const url = `${params.websiteUrl.replace(/\/$/, "")}${p}`;
    try {
      const allowed = await isUrlAllowedByRobots(url);
      if (!allowed) continue;

      const res = await fetchBoundedText(url, { timeoutMs: 5000, maxBytes: 512_000 });
      if (!res.ok) continue;
      const html = res.text;
      const emails = (html.match(EMAIL_REGEX) ?? [])
        .map((e) => e.toLowerCase())
        .filter((e) => e.endsWith(`@${domain}`) && !e.includes("noreply") && !e.includes("example"));

      if (emails.length > 0) {
        const preferred =
          emails.find((e) => e.startsWith("careers@") || e.startsWith("jobs@") || e.startsWith("hello@")) ??
          emails[0];
        return {
          name: null,
          role: preferred.startsWith("careers@") ? "Careers" : targetRoles[0],
          email: preferred,
          confidence: "VERIFIED",
          sourceUrl: url,
        };
      }
    } catch {
      // Ignore unreachable pages
    }
  }

  // Optional Hunter.io fallback if API key is provided
  const hunterKey = process.env.HUNTER_API_KEY;
  if (hunterKey && hunterKey.trim().length > 0) {
    try {
      const res = await fetch(
        `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(domain)}&api_key=${encodeURIComponent(hunterKey)}`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          data?: {
            emails?: Array<{
              value: string;
              first_name?: string;
              last_name?: string;
              position?: string;
              confidence?: number;
            }>;
          };
        };
        const candidates = json.data?.emails ?? [];
        const match = candidates.find((c) =>
          targetRoles.some((r) => (c.position ?? "").toLowerCase().includes(r.toLowerCase()))
        ) ?? candidates[0];

        if (match?.value) {
          const score = match.confidence ?? 0;
          const confidence = score >= 85 ? "VERIFIED" : score >= 60 ? "LIKELY" : "GUESSED";
          return {
            name: [match.first_name, match.last_name].filter(Boolean).join(" ") || null,
            role: match.position ?? null,
            email: match.value.toLowerCase(),
            confidence,
            sourceUrl: `https://api.hunter.io/v2/domain-search?domain=${domain}`,
          };
        }
      }
    } catch {
      // Ignore Hunter errors
    }
  }

  return null;
}
