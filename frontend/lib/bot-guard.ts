import { isIP } from "node:net";
import { Resolver } from "node:dns/promises";

/**
 * Search-engine crawler verification for proxy.ts.
 *
 * vercel.json denies any request without an `accept-language` header — real
 * browsers always send one — but lets crawlers through on their user agent,
 * because Googlebot and friends do not send it. A user agent costs nothing to
 * fake, so every request claiming to be a search engine is checked here the way
 * the engines themselves document: reverse-DNS the IP, require a hostname on
 * the engine's own domain, then resolve that hostname forward and require it to
 * point back at the same IP. A scraper calling itself Googlebot fails the
 * reverse lookup and gets a 403.
 *
 * Only list domains the engine alone can put hostnames on. googleusercontent.com
 * is deliberately absent: every Google Compute Engine VM gets a PTR record under
 * it, so anyone renting one would pass as Googlebot.
 *
 * Social preview bots (WhatsApp, X, Slack…) and AI crawlers are also exempted
 * in vercel.json but are NOT verified here: they publish no reverse-DNS scheme,
 * and blocking them breaks link cards (docs/BOT_PROTECTION.md §3.6) and AI
 * discovery (§4). Vercel's managed Bot Protection still sits in front of them.
 *
 * Keep the patterns below in sync with the user-agent list in the
 * accept-language rule of vercel.json.
 */
const SEARCH_ENGINES: { pattern: RegExp; hostSuffixes: string[] }[] = [
  {
    pattern:
      /Googlebot|Google-InspectionTool|GoogleOther|Storebot-Google|AdsBot-Google|Mediapartners-Google|APIs-Google/,
    hostSuffixes: [".googlebot.com", ".google.com"],
  },
  {
    pattern: /bingbot|BingPreview|msnbot|adidxbot/,
    hostSuffixes: [".search.msn.com"],
  },
  { pattern: /Applebot/, hostSuffixes: [".applebot.apple.com"] },
  {
    pattern: /YandexBot/,
    hostSuffixes: [".yandex.ru", ".yandex.net", ".yandex.com"],
  },
];

/**
 * "allow": not a search-engine user agent, or verified as one.
 * "deny": claims to be a search engine but the IP is not the engine's.
 * "unverified": DNS errored (timeout, SERVFAIL), as opposed to answering "no
 * such record". This must not let the request through: whoever controls an
 * IP's reverse zone can make its lookups time out on purpose. proxy.ts answers
 * with a 503, which crawlers retry later without dropping pages, so a real DNS
 * outage still cannot take the site out of Google.
 */
export type CrawlerVerdict = "allow" | "deny" | "unverified";

const VERIFIED_TTL_MS = 24 * 60 * 60_000;
const UNVERIFIED_TTL_MS = 60_000;
const CLEANUP_INTERVAL = 10 * 60_000;

const resolver = new Resolver({ timeout: 1_500, tries: 1 });

// Per-instance cache of in-flight and settled verdicts, keyed by engine + IP,
// so a crawler pays for the DNS round trips once per IP per day, and
// concurrent requests from one IP share a single lookup.
const verdicts = new Map<
  string,
  { verdict: Promise<CrawlerVerdict>; expiresAt: number }
>();
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, entry] of verdicts) {
    if (now > entry.expiresAt) verdicts.delete(key);
  }
}

/** "No such record" answers: the IP really has no matching hostname. */
function isNegativeAnswer(error: unknown): boolean {
  const code = (error as { code?: string }).code;
  return code === "ENOTFOUND" || code === "ENODATA";
}

async function lookUp(
  ip: string,
  hostSuffixes: string[],
  key: string,
): Promise<CrawlerVerdict> {
  try {
    const hostnames = await resolver.reverse(ip);
    for (const hostname of hostnames) {
      const host = hostname.toLowerCase().replace(/\.$/, "");
      if (!hostSuffixes.some((suffix) => host.endsWith(suffix))) continue;
      const addresses =
        isIP(ip) === 6
          ? await resolver.resolve6(host)
          : await resolver.resolve4(host);
      if (addresses.includes(ip)) return "allow";
    }
    return "deny";
  } catch (error) {
    if (isNegativeAnswer(error)) return "deny";
    console.warn("[bot-guard] DNS lookup failed, answering 503", ip, error);
    verdicts.set(key, {
      verdict: Promise.resolve("unverified"),
      expiresAt: Date.now() + UNVERIFIED_TTL_MS,
    });
    return "unverified";
  }
}

/**
 * Verifies a request whose user agent claims to be a search-engine crawler.
 * Every other request is "allow".
 */
export async function verifyCrawler(
  userAgent: string | null,
  ip: string | null,
): Promise<CrawlerVerdict> {
  if (!userAgent) return "allow";
  const engine = SEARCH_ENGINES.find(({ pattern }) => pattern.test(userAgent));
  if (!engine) return "allow";
  if (!ip || !isIP(ip)) return "deny";

  cleanup();
  const key = `${engine.hostSuffixes[0]}|${ip}`;
  const cached = verdicts.get(key);
  if (cached && Date.now() <= cached.expiresAt) return cached.verdict;

  const verdict = lookUp(ip, engine.hostSuffixes, key);
  verdicts.set(key, { verdict, expiresAt: Date.now() + VERIFIED_TTL_MS });
  return verdict;
}
