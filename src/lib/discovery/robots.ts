import robotsParser from "robots-parser";

const USER_AGENT = "internship-finder-bot";
const cache = new Map<string, ReturnType<typeof robotsParser> | null>();

export async function isUrlAllowedByRobots(targetUrl: string): Promise<boolean> {
  try {
    const parsed = new URL(targetUrl);
    const origin = parsed.origin;
    let parser = cache.get(origin);

    if (parser === undefined) {
      const robotsUrl = `${origin}/robots.txt`;
      const res = await fetch(robotsUrl, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const body = await res.text();
        parser = robotsParser(robotsUrl, body);
      } else {
        parser = null;
      }
      cache.set(origin, parser);
    }

    if (!parser) return true;
    return parser.isAllowed(targetUrl, USER_AGENT) ?? true;
  } catch {
    return false;
  }
}
