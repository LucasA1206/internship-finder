export function isPreviewDeployment(): boolean {
  return process.env.VERCEL_ENV === "preview";
}

export function isDryRunDefault(): boolean {
  if (isPreviewDeployment()) return true;
  return process.env.DRY_RUN !== "false";
}

export function getAllowedEmail(): string {
  return (process.env.ALLOWED_EMAIL || "lucas7.ableson@gmail.com").toLowerCase();
}

export function getDailySendCap(): number {
  const parsed = Number(process.env.DAILY_SEND_CAP ?? "10");
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 50) : 10;
}
