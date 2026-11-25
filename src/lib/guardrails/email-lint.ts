export interface EmailLintInput {
  kind: "INITIAL" | "FOLLOW_UP";
  subject: string;
  body: string;
  companyName: string;
  contactName?: string | null;
  contactConfidence: "VERIFIED" | "LIKELY" | "GUESSED";
  initialWordCount?: number;
}

export interface EmailLintResult {
  passed: boolean;
  wordCount: number;
  errors: string[];
}

const BANNED_PHRASES = [
  "hope this email finds you well",
  "hope you're doing well",
  "i am writing to express my interest",
  "synergy",
  "leverage",
  "rockstar",
  "ninja",
  "guru",
  "delve",
  "tapestry",
  "testament",
  "unpaid",
  "work for free",
  "ai detection",
  "pass ai",
  "just circling back",
  "bumping this up",
  "per my last email",
];

const PLACEHOLDER_PATTERNS = [
  /\[[A-Za-z0-9_\s-]{2,}\]/,
  /\{\{[^}]+\}\}/,
  /\bTODO\b/i,
  /\bTBD\b/i,
  /\bINSERT_[A-Z0-9_]+\b/,
  /<[A-Z_]{2,}>/,
];

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function runEmailLint(input: EmailLintInput): EmailLintResult {
  const errors: string[] = [];
  const wordCount = countWords(input.body);
  const lowerBody = input.body.toLowerCase();
  const lowerSubject = input.subject.toLowerCase();

  if (input.contactConfidence === "GUESSED") {
    errors.push("Cannot draft or send to a GUESSED email address.");
  }

  if (!input.subject.trim()) {
    errors.push("Subject cannot be empty.");
  }
  if (input.subject.includes("!") || input.subject === input.subject.toUpperCase()) {
    errors.push("Subject must be plain, not clickbait or all-caps.");
  }

  if (input.kind === "INITIAL" && wordCount >= 120) {
    errors.push(`Initial email is ${wordCount} words; must be under 120 words.`);
  }

  if (input.kind === "FOLLOW_UP") {
    if (wordCount >= 90) {
      errors.push(`Follow-up email is ${wordCount} words; must be under 90 words.`);
    }
    if (input.initialWordCount && wordCount >= input.initialWordCount) {
      errors.push(
        `Follow-up (${wordCount}w) must be shorter than initial email (${input.initialWordCount}w).`
      );
    }
  }

  for (const phrase of BANNED_PHRASES) {
    if (lowerBody.includes(phrase) || lowerSubject.includes(phrase)) {
      errors.push(`Contains banned phrase: "${phrase}".`);
    }
  }

  for (const pattern of PLACEHOLDER_PATTERNS) {
    if (pattern.test(input.body) || pattern.test(input.subject)) {
      errors.push(`Contains unresolved placeholder matching ${pattern.source}.`);
    }
  }

  if (
    input.companyName.trim().length > 0 &&
    !lowerBody.includes(input.companyName.toLowerCase()) &&
    !lowerSubject.includes(input.companyName.toLowerCase())
  ) {
    errors.push(`Email must mention the target company name "${input.companyName}".`);
  }

  if (input.contactName && input.contactName.trim().length > 0) {
    const firstName = input.contactName.trim().split(/\s+/)[0].toLowerCase();
    if (firstName.length > 1 && lowerBody.startsWith("hi ") && !lowerBody.startsWith(`hi ${firstName}`)) {
      errors.push(`Greeting does not match contact first name "${firstName}".`);
    }
  }

  return {
    passed: errors.length === 0,
    wordCount,
    errors,
  };
}
