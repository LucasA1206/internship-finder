export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .split("?")[0];
}

export function isWithinCooldown(
  lastContactedAt: Date | null | undefined,
  now: Date = new Date(),
  cooldownDays: number = 90
): boolean {
  if (!lastContactedAt) return false;
  const diffMs = now.getTime() - lastContactedAt.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  return diffDays < cooldownDays;
}

export interface SuppressionRecord {
  email: string;
  domain?: string | null;
}

export function isSuppressed(
  email: string,
  domain: string,
  suppressions: SuppressionRecord[]
): boolean {
  const normEmail = email.trim().toLowerCase();
  const normDomain = normalizeDomain(domain);
  return suppressions.some(
    (s) =>
      s.email.trim().toLowerCase() === normEmail ||
      (s.domain && normalizeDomain(s.domain) === normDomain)
  );
}

export function isWithinSydneySendWindow(now: Date = new Date()): boolean {
  const formatter = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Sydney",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")?.value;
  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? "-1");
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? "-1");

  const allowedDays = new Set(["Tue", "Wed", "Thu"]);
  if (!weekday || !allowedDays.has(weekday)) return false;

  const totalMinutes = hour * 60 + minute;
  // 08:30 (510) to 11:00 (660) Sydney time
  return totalMinutes >= 510 && totalMinutes <= 660;
}

export function canSendEmail(params: {
  sentTodayCount: number;
  dailyCap: number;
  killSwitch: boolean;
  mode: "APPROVAL" | "AUTO_SEND";
  now?: Date;
}): { allowed: boolean; reason?: string } {
  if (params.killSwitch) {
    return { allowed: false, reason: "Global kill switch is active." };
  }
  if (params.sentTodayCount >= params.dailyCap) {
    return { allowed: false, reason: `Daily send cap (${params.dailyCap}) reached.` };
  }
  if (params.mode === "AUTO_SEND" && !isWithinSydneySendWindow(params.now)) {
    return {
      allowed: false,
      reason: "Outside auto-send window (Tue-Thu 08:30-11:00 Australia/Sydney).",
    };
  }
  return { allowed: true };
}
