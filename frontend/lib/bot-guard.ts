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
    hostSuffixes: [".googlebot.com", ".google.com", ".googleusercontent.com"],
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

const VERIFIED_TTL_MS = 24 * 60 * 60_000;
// A DNS outage must not get Googlebot banned, so a lookup that errors (rather
// than answering "no such record") lets the request through — briefly.
const UNKNOWN_TTL_MS = 5 * 60_000;
const CLEANUP_INTERVAL = 10 * 60_000;

const resolver = new Resolver({ timeout: 1_500, tries: 1 });

// Per-instance cache of in-flight and settled verdicts, keyed by engine + IP,
// so a crawler pays for the DNS round trips once per IP per day, and
// concurrent requests from one IP share a single lookup.
const verdicts = new Map<string, { ok: Promise<boolean>; expiresAt: number }>();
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
): Promise<boolean> {
  try {
    const hostnames = await resolver.reverse(ip);
    for (const hostname of hostnames) {
      const host = hostname.toLowerCase().replace(/\.$/, "");
      if (!hostSuffixes.some((suffix) => host.endsWith(suffix))) continue;
      const addresses =
        isIP(ip) === 6
          ? await resolver.resolve6(host)
          : await resolver.resolve4(host);
      if (addresses.includes(ip)) return true;
    }
    return false;
  } catch (error) {
    if (isNegativeAnswer(error)) return false;
    console.warn("[bot-guard] DNS lookup failed, letting through", ip, error);
    verdicts.set(key, {
      ok: Promise.resolve(true),
      expiresAt: Date.now() + UNKNOWN_TTL_MS,
    });
    return true;
  }
}

/**
 * Returns false only when the user agent claims to be a search-engine crawler
 * and the IP does not belong to that engine. Every other request is true.
 */
export async function isVerifiedOrNotACrawler(
  userAgent: string | null,
  ip: string | null,
): Promise<boolean> {
  if (!userAgent) return true;
  const engine = SEARCH_ENGINES.find(({ pattern }) => pattern.test(userAgent));
  if (!engine) return true;
  if (!ip || !isIP(ip)) return false;

  cleanup();
  const key = `${engine.hostSuffixes[0]}|${ip}`;
  const cached = verdicts.get(key);
  if (cached && Date.now() <= cached.expiresAt) return cached.ok;

  const ok = lookUp(ip, engine.hostSuffixes, key);
  verdicts.set(key, { ok, expiresAt: Date.now() + VERIFIED_TTL_MS });
  return ok;
}
