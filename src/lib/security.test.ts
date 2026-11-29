import { describe, expect, it } from "vitest";
import { assertSafePublicUrl, escapeCsvCell as escapeCsv, isPrivateIp, isValidCronHeader } from "@/lib/security-core";

describe("security hardening", () => {
  it("validates CRON_SECRET with timing-safe comparison", () => {
    expect(isValidCronHeader("Bearer secret123", "secret123")).toBe(true);
    expect(isValidCronHeader("Bearer wrong", "secret123")).toBe(false);
    expect(isValidCronHeader(null, "secret123")).toBe(false);
    expect(isValidCronHeader("Bearer secret123", undefined)).toBe(false);
  });

  it("blocks private IPs, localhost, and non-HTTP protocols", async () => {
    expect(isPrivateIp("127.0.0.1")).toBe(true);
    expect(isPrivateIp("10.0.0.5")).toBe(true);
    expect(isPrivateIp("169.254.169.254")).toBe(true);
    expect(isPrivateIp("8.8.8.8")).toBe(false);

    await expect(assertSafePublicUrl("http://localhost:3000")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://169.254.169.254/latest")).rejects.toThrow();
    await expect(assertSafePublicUrl("file:///etc/passwd")).rejects.toThrow();
  });

  it("neutralizes CSV formula injection", () => {
    expect(escapeCsv("=cmd|' /C calc'!A0")).toBe("'=cmd|' /C calc'!A0");
    expect(escapeCsv("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(escapeCsv("@evil")).toBe("'@evil");
    expect(escapeCsv("Acme, Pty")).toBe('"Acme, Pty"');
  });
});
