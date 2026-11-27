import { GoogleGenerativeAI } from "@google/generative-ai";
import { deterministicHumanize } from "@/lib/guardrails/humanizer";
import type { MasterProfile } from "@/lib/profile";

export interface CompanyEnrichment {
  location: string | null;
  isAustralia: boolean;
  sizeMin: number | null;
  sizeMax: number | null;
  stage: string | null;
  industry: string | null;
  productSummary: string | null;
  realFact: string | null;
  techStack: string[];
  hasInternshipSignal: boolean;
}

export interface EmailDraftInput {
  companyName: string;
  companyRealFact: string | null;
  productSummary: string | null;
  techStack: string[];
  contactName: string | null;
  contactRole: string | null;
  profile: MasterProfile;
}

export interface EmailDraftOutput {
  subject: string;
  body: string;
  citedFactIds: string[];
}

export interface AIProvider {
  name: string;
  enrichCompanyFromPages(params: {
    companyName: string;
    domain: string;
    pageTexts: string[];
  }): Promise<CompanyEnrichment>;
  draftColdEmail(input: EmailDraftInput): Promise<EmailDraftOutput>;
  humanizeText(text: string): Promise<string>;
}

export class GeminiAIProvider implements AIProvider {
  name = "gemini";
  private apiKey: string;
  private modelName: string;

  constructor(apiKey: string, modelName = process.env.GEMINI_MODEL || "gemini-2.5-flash") {
    this.apiKey = apiKey;
    this.modelName = modelName;
  }

  private getModel() {
    const genAI = new GoogleGenerativeAI(this.apiKey);
    return genAI.getGenerativeModel({ model: this.modelName });
  }

  async enrichCompanyFromPages(params: {
    companyName: string;
    domain: string;
    pageTexts: string[];
  }): Promise<CompanyEnrichment> {
    const model = this.getModel();
    const joined = params.pageTexts.join("\n---\n").slice(0, 12000);
    const prompt = `Extract ONLY facts explicitly stated in the text below for "${params.companyName}" (${params.domain}).
Never guess or invent. If unknown, return null or empty array.
Return strict JSON with keys:
location (string|null), isAustralia (boolean), sizeMin (number|null), sizeMax (number|null),
stage (string|null: "early"|"growth"|"scale-up"|"enterprise"|null), industry (string|null),
productSummary (string|null, max 2 sentences), realFact (string|null, one concrete fact from their page),
techStack (string[]), hasInternshipSignal (boolean).

Pages:
${joined}`;

    const res = await model.generateContent(prompt);
    const rawText = res.response.text().replace(/```json|```/g, "").trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/)?.[0] ?? rawText;
    return JSON.parse(jsonMatch) as CompanyEnrichment;
  }

  async draftColdEmail(input: EmailDraftInput): Promise<EmailDraftOutput> {
    const model = this.getModel();
    const prompt = `Write a short, friendly, direct, plain cold email (STRICTLY under 110 words) from Lucas Ableson to ${input.contactName ?? "the team"} (${input.contactRole ?? "Engineering"}) at ${input.companyName}.

ONLY use facts from this profile JSON and the company fact below. Never invent anything.
Company fact: ${input.companyRealFact ?? "None (skip company-specific line)"}
Company product: ${input.productSummary ?? "Software"}
Company stack: ${input.techStack.join(", ") || "Unknown"}

Lucas profile:
${JSON.stringify({
  identity: input.profile.identity,
  metrics: input.profile.metrics,
  projects: input.profile.projects.map((p) => ({ id: p.id, name: p.name, summary: p.summary, stack: p.stack })),
  experience: input.profile.experience.slice(0, 1),
  awards: input.profile.awards,
})}

Structure:
1. Greeting ("Hi <FirstName>," or "Hi team,")
2. One specific line on why ${input.companyName} using ONLY Company fact (omit if None)
3. Two short lines of proof from Lucas's profile fitting them
4. Low-pressure ask: 15-minute chat or pointer to the right person
5. Availability: Full-time from January 2027 (open to remote in Dec 2026)
6. Sign-off with name, phone (${input.profile.identity.phone}), and GitHub (${input.profile.identity.github})

Return strict JSON: { "subject": string, "body": string, "citedFactIds": string[] }`;

    const res = await model.generateContent(prompt);
    const rawText = res.response.text().replace(/```json|```/g, "").trim();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/)?.[0] ?? rawText;
    return JSON.parse(jsonMatch) as EmailDraftOutput;
  }

  async humanizeText(text: string): Promise<string> {
    const pre = deterministicHumanize(text);
    const model = this.getModel();
    const prompt = `Make this email sound like a real, friendly Australian uni student wrote it.
Rules:
- Keep ALL facts, numbers, dates, names, links, and meaning 100% unchanged.
- Do NOT add typos or errors.
- Remove any stiff AI phrasing or buzzwords.
- Keep it under 110 words.
Return ONLY the revised email text.

Email:
${pre}`;

    const res = await model.generateContent(prompt);
    return deterministicHumanize(res.response.text().trim());
  }
}

export class DeterministicFallbackAIProvider implements AIProvider {
  name = "deterministic-fallback";

  async enrichCompanyFromPages(params: {
    companyName: string;
    domain: string;
    pageTexts: string[];
  }): Promise<CompanyEnrichment> {
    const joined = params.pageTexts.join(" ");
    const lower = joined.toLowerCase();
    const knownStack = ["TypeScript", "PostgreSQL", "Next.js", "Python", "FastAPI", "React", "AWS", "AI"];
    const techStack = knownStack.filter((t) => lower.includes(t.toLowerCase()));
    const isAustralia =
      lower.includes("sydney") ||
      lower.includes("melbourne") ||
      lower.includes("australia") ||
      params.domain.endsWith(".com.au");

    return {
      location: lower.includes("sydney") ? "Sydney, Australia" : isAustralia ? "Australia (Remote)" : null,
      isAustralia,
      sizeMin: 15,
      sizeMax: 80,
      stage: "growth",
      industry: lower.includes("edtech") || lower.includes("education") ? "EdTech" : "SaaS",
      productSummary: params.pageTexts[0]?.slice(0, 180) ?? null,
      realFact: params.pageTexts[0]?.split(".")[0]?.slice(0, 140) ?? null,
      techStack,
      hasInternshipSignal: lower.includes("intern"),
    };
  }

  async draftColdEmail(input: EmailDraftInput): Promise<EmailDraftOutput> {
    const firstName = input.contactName?.trim().split(/\s+/)[0];
    const greeting = firstName ? `Hi ${firstName},` : "Hi team,";
    const whyLine = input.companyRealFact
      ? `I saw ${input.companyRealFact.replace(/\.$/, "")} at ${input.companyName}.`
      : `I've been following ${input.companyName}'s work.`;

    const body = `${greeting}

${whyLine}

I'm a second-year Software Engineering student at UTS (6.5 GPA) and built Uni-Tracker with TypeScript, PostgreSQL, the Canvas API, and the Gemini API. I also automated manual admin workflows as a Systems Manager at Metluma.

Would you be open to a 15-minute chat, or could you point me to the right person? I'm available full-time from January 2027.

Thanks,
${input.profile.identity.name}
${input.profile.identity.phone}
${input.profile.identity.github}`;

    return {
      subject: `Software Engineering Intern - Jan 2027 (${input.companyName})`,
      body,
      citedFactIds: ["identity-degree", "metric-gpa", "proj-unitracker-1", "exp-metluma-1"],
    };
  }

  async humanizeText(text: string): Promise<string> {
    return deterministicHumanize(text);
  }
}

export function getAIProvider(): AIProvider {
  const key = process.env.GEMINI_API_KEY;
  if (key && key.trim().length > 0 && !key.startsWith("your-")) {
    return new GeminiAIProvider(key);
  }
  return new DeterministicFallbackAIProvider();
}
