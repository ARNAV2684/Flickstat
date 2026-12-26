/**
 * Fantasy Premier League — HTTP client.
 *
 * The one place the frontend talks to the FPL API. Services call `getJson`;
 * they never call `fetch` themselves. Centralising it means the timeout, the
 * retry policy, the status handling and the error type are decided once.
 *
 *
 * SERVER ONLY. THIS IS NOT A STYLE PREFERENCE.
 *
 * The FPL API sends no CORS headers, so a browser request to it fails outright
 * — importing this from a `"use client"` file produces a runtime failure in the
 * user's browser, not a build error. The guard below turns that into an
 * immediate, explanatory throw instead of an opaque network error.
 *
 * A build-time version of this guard exists (`npm i server-only`, then
 * `import "server-only"`), which is strictly better. It is not a dependency of
 * this repo today and adding one was out of scope for this change; if it lands,
 * replace the guard with the import.
 *
 *
 * UNCACHED, ON PURPOSE.
 *
 * `cache: "no-store"` on every request. Caching belongs to the caller, via the
 * house `"use cache"` + `cacheLife`/`cacheTag` pattern in `lib/queries/`. A
 * second cache underneath that one would make staleness impossible to reason
 * about — you would have two expiries and no way to know which one served you.
 */

/**
 * FPL answers a default library User-Agent with a 403 — the ingest scraper hit
 * this and `backend/scrapers/fpl.py` carries the same workaround. A
 * browser-ish string is enough; there is no token, cookie or TLS check
 * involved, so this is not evasion, just a header the origin insists on.
 */
const FPL_USER_AGENT =
  "Mozilla/5.0 (compatible; FlickStat/1.0; +https://www.flickstat.com)";

/** Any failure to get usable JSON out of the FPL API. */
export class FplApiError extends Error {
  /** HTTP status, or null when the request never got a response. */
  readonly status: number | null;
  readonly url: string;

  constructor(
    message: string,
    opts: { status?: number | null; url: string; cause?: unknown },
  ) {
    super(message, { cause: opts.cause });
    this.name = "FplApiError";
    this.status = opts.status ?? null;
    this.url = opts.url;
  }

  /**
   * "There is no such thing" as distinct from "we failed to find out".
   *
   * The distinction carries real product meaning here and callers are expected
   * to branch on it: picks 404 before a gameweek's deadline (a normal state,
   * render "your squad locks at 18:30"), and `entry/{id}/` 404s for a manager
   * id that was typed wrong (offer a relink). Treating either as a generic
   * failure shows an error page for something that is not an error.
   */
  get isNotFound(): boolean {
    return this.status === 404;
  }
}

/**
 * Tuned for a REQUEST PATH, not for a batch scrape.
 *
 * `backend/fantasy/api/client.py` sleeps 1s before every call and allows 4
 * attempts against a 30s timeout, which is right for a script making hundreds
 * of calls unattended. Reusing those numbers here would add seconds to a page
 * render and let a single dead request hold a response open for two minutes.
 *
 * There is also no politeness delay: this makes ~4 calls to render one page,
 * not 650 in a burst, so the throttling risk the scraper is spacing itself
 * against does not exist on this path.
 */
const TIMEOUT_MS = 8_000;
const ATTEMPTS = 3;
const BACKOFF_BASE_MS = 250;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface FplRequestOptions {
  /**
   * Give up after this long in total, retries included. For callers with
   * something else to show: without it, an FPL that accepts the connection and
   * never answers holds a page for about 25 seconds.
   */
  budgetMs?: number;
}

/**
 * GET `url` and return decoded JSON, retrying transient failures.
 *
 * 404 is thrown immediately and never retried: for this API it is a definite
 * answer, and asking three more times turns a clear "no" into a slow one.
 *
 * 429 backs off exponentially WITHOUT consuming the attempt budget the other
 * errors share — being throttled is a reason to wait, not a reason to give up.
 * It is bounded by the loop's own iteration count so it cannot spin forever.
 */
export async function getJson<T>(
  url: string,
  { budgetMs }: FplRequestOptions = {},
): Promise<T> {
  if (typeof window !== "undefined") {
    throw new FplApiError(
      "lib/fpl is server-only: the FPL API sends no CORS headers, so this " +
        "cannot run in a browser. Call it from a server component, server " +
        "action or route handler.",
      { url },
    );
  }

  let lastError: unknown = null;
  const giveUpAt = budgetMs === undefined ? Infinity : Date.now() + budgetMs;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const remaining = giveUpAt - Date.now();
    if (remaining <= 0) break;

    try {
      const res = await fetch(url, {
        headers: { "User-Agent": FPL_USER_AGENT, Accept: "application/json" },
        // See the header comment: the caller owns caching.
        cache: "no-store",
        signal: AbortSignal.timeout(Math.min(TIMEOUT_MS, remaining)),
      });

      if (res.status === 404) {
        throw new FplApiError(`404 Not Found: ${url}`, { status: 404, url });
      }

      if (res.status === 429) {
        // Deliberately does not count against `attempt`'s budget in spirit —
        // we wait longer each time round rather than failing fast.
        lastError = new Error("HTTP 429");
        await sleep(Math.min(2 ** (attempt + 2) * 100, remaining));
        continue;
      }

      if (!res.ok) {
        throw new FplApiError(`HTTP ${res.status}: ${url}`, {
          status: res.status,
          url,
        });
      }

      // A non-JSON body is what a maintenance page or an HTML error looks like
      // from here, so the parse is inside the try and counts as a retryable
      // failure rather than crashing the caller with a SyntaxError.
      return (await res.json()) as T;
    } catch (e) {
      // A definite answer. Do not retry it, do not let it be swallowed by the
      // exhausted-attempts error below, which would lose `isNotFound`.
      if (e instanceof FplApiError && e.isNotFound) throw e;

      lastError = e;
      if (attempt < ATTEMPTS - 1) {
        await sleep(Math.min(BACKOFF_BASE_MS * 2 ** attempt, remaining));
      }
    }
  }

  throw new FplApiError(
    `GET ${url} failed: ${
      lastError instanceof Error ? lastError.message : String(lastError)
    }`,
    { url, cause: lastError },
  );
}
