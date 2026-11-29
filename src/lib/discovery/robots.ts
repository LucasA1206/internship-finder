import robotsParser from "robots-parser";
import { fetchBoundedText } from "@/lib/security";

const USER_AGENT = "internship-finder-bot";
const cache = new Map<string, ReturnType<typeof robotsParser> | null>();

export async function isUrlAllowedByRobots(targetUrl: string): Promise<boolean> {
  try {
    const parsed = new URL(targetUrl);
    const origin = parsed.origin;
    let parser = cache.get(origin);

    if (parser === undefined) {
      const robotsUrl = `${origin}/robots.txt`;
      const res = await fetchBoundedText(robotsUrl, {
        userAgent: USER_AGENT,
        timeoutMs: 5000,
        maxBytes: 128_000,
      });
      parser = res.ok ? robotsParser(robotsUrl, res.text) : null;
      cache.set(origin, parser);
    }

    if (!parser) return true;
    return parser.isAllowed(targetUrl, USER_AGENT) ?? true;
  } catch {
    return false;
  }
}
