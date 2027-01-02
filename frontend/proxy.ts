import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyCrawler } from "@/lib/bot-guard";
import { redirectWithSession, updateSession } from "@/lib/supabase/middleware";

/**
 * Routes that require a signed-in user, matched by prefix.
 *
 * `/fantasy` itself is deliberately NOT here: the pitch for the feature — what
 * it does, and the CTA — should be readable by someone who has never signed
 * in, because that page is what convinces them to. The gate starts where the
 * feature starts asking for their data: linking an FPL team writes to their
 * profile row, so it needs an account to write to. Signed-IN users do get sent
 * on from `/fantasy`, by `proxy()` below.
 *
 * `/account` is not listed because it already redirects in the page itself and
 * has no public shell to protect; this list is for routes where the signed-out
 * experience differs from the signed-in one part-way through a flow.
 */
const AUTH_REQUIRED_PREFIXES = ["/fantasy/connect", "/fantasy/team"];

function requiresAuth(pathname: string): boolean {
  return AUTH_REQUIRED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Simple IP-based rate limiter — APPLIED TO /api/* ROUTES ONLY.
 *
 * Tracks requests per IP in a sliding 60-second window.
 * Returns 429 Too Many Requests when an IP exceeds the limit.
 *
 * Why API-only: this middleware also refreshes the Supabase session on every
 * request (updateSession below). Throttling *page* navigations — especially
 * /auth/callback — would short-circuit the session-cookie write and silently
 * sign the user out, and Next.js <Link> prefetching means one active user can
 * burst past a per-page limit in normal use. The actual abuse surface is the
 * write endpoints under /api/* (contact form, prediction submit), so the limit
 * is scoped there; all page + auth navigations pass straight through to the
 * session refresh.
 *
 * Note: On Vercel with Fluid Compute, function instances are reused
 * across requests, so this in-memory map is effective for burst
 * protection. It won't be perfectly accurate across multiple
 * instances, but catches the vast majority of abuse.
 */

const WINDOW_MS = 60_000; // 1 minute
// Applies to /api/* only (see proxy() below). 300/min/IP sits well above any
// legitimate user's write rate (contact form, prediction submit) while still
// capping a script hammering the write endpoints.
const MAX_REQUESTS = 300; // per window per IP

const ipHits = new Map<string, { count: number; resetAt: number }>();

// Clean up stale entries every 5 minutes to prevent memory growth
let lastCleanup = Date.now();
const CLEANUP_INTERVAL = 5 * 60_000;

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [ip, entry] of ipHits) {
    if (now > entry.resetAt) ipHits.delete(ip);
  }
}

function clientIp(request: NextRequest): string | null {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip")
  );
}

/** api.flickstat.com, or api.localhost in development. */
function isApiHost(request: NextRequest): boolean {
  return (request.headers.get("host") ?? "").startsWith("api.");
}

/**
 * The api host's URL space, mapped onto the app's routes:
 *
 *   /               -> /api/v1/catalog   (what this host serves)
 *   /v1/...         -> /api/v1/...       (cards, options, resolve)
 *   /mcp/{key}      -> /api/mcp/{key}    (the MCP connector)
 *
 * Anything else is a 404: the site's pages are not served on this host, so
 * the host's firewall rule (no browser challenge, key required) can never
 * be used to reach them.
 */
function rewriteApiHost(request: NextRequest): NextResponse {
  const path = request.nextUrl.pathname;
  const url = request.nextUrl.clone();
  if (path === "/" || path === "/v1" || path === "/v1/") url.pathname = "/api/v1/catalog";
  else if (path.startsWith("/v1/") || path.startsWith("/mcp/")) url.pathname = `/api${path}`;
  else {
    return NextResponse.json(
      { error: "Not found. See https://api.flickstat.com/ for what this host serves." },
      { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" } },
    );
  }
  return NextResponse.rewrite(url);
}

export async function proxy(request: NextRequest) {
  // The World Cup area is switched off: every /worldcup URL shows the site's
  // 404 page. A rewrite to a route that doesn't exist keeps the URL in the
  // address bar and returns a real 404 status (a redirect would send a 3xx and
  // land on a different URL). Runs first so nothing else spends work on it.
  const wcPath = request.nextUrl.pathname;
  if (wcPath === "/worldcup" || wcPath.startsWith("/worldcup/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/_wc-disabled";
    url.search = "";
    return NextResponse.rewrite(url, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }

  // A request claiming to be a search-engine crawler must come from that
  // engine's network (lib/bot-guard.ts). vercel.json lets crawler user agents
  // skip its accept-language check, so this is what stops a scraper from
  // simply calling itself Googlebot. Runs first so a fake crawler never
  // refreshes a session or counts against the rate limit.
  const crawler = await verifyCrawler(
    request.headers.get("user-agent"),
    clientIp(request),
  );
  if (crawler === "deny") {
    return new NextResponse("Forbidden", {
      status: 403,
      headers: { "Cache-Control": "no-store" },
    });
  }
  if (crawler === "unverified") {
    // DNS errored, so we can't tell. A 503 makes a real crawler retry later
    // without dropping pages, and gives a spoofer nothing.
    return new NextResponse("Service Unavailable", {
      status: 503,
      headers: { "Cache-Control": "no-store", "Retry-After": "120" },
    });
  }

  // api.flickstat.com serves the viz API and the MCP connector only
  // (docs/VIZ_API_MCP_PLAN.md). It has no pages and no session.
  const apiHost = isApiHost(request);

  // Rate-limit ONLY the write/abuse surface (/api/*, and everything on the
  // api host). Page and auth navigations must never be throttled — a 429 on
  // /auth/callback would drop the session cookie and sign the user out. See
  // the limiter note above.
  if (apiHost || request.nextUrl.pathname.startsWith("/api/")) {
    cleanup();

    // Get client IP — Vercel provides this via x-forwarded-for
    const ip = clientIp(request) ?? "unknown";

    const now = Date.now();
    const entry = ipHits.get(ip);

    if (!entry || now > entry.resetAt) {
      // First request in this window or window expired
      ipHits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    } else {
      entry.count++;

      if (entry.count > MAX_REQUESTS) {
        return NextResponse.json(
          { error: "Too many requests. Please slow down." },
          {
            status: 429,
            headers: {
              "Retry-After": String(Math.ceil((entry.resetAt - now) / 1000)),
            },
          },
        );
      }
    }
  }

  if (apiHost) return rewriteApiHost(request);

  // Refresh the Supabase auth session (keeps session cookies in sync) and take
  // the user it already resolved. Runs for every matched request. See
  // lib/supabase/middleware.ts.
  const { getResponse, supabase, user } = await updateSession(request);

  // Gate the signed-in-only routes. Doing it here rather than only in the page
  // means the redirect happens before any of the page renders, and one list
  // covers every route added under those prefixes later. The pages keep their
  // own `getUser()` guard as well — middleware is a convenience, not the
  // security boundary; RLS is (a profiles write is scoped to auth.uid()).
  const { pathname, search } = request.nextUrl;
  if (!user && requiresAuth(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // Rebuild the query string: keep only `next`, so nothing from the blocked
    // URL leaks into the login page's own params.
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return redirectWithSession(url, getResponse());
  }

  // `/fantasy` is only a signpost for a signed-in user, so send them on here
  // rather than from the page. A redirect in the page arrives after its shell
  // has painted, and costs a second navigation. In production it also lets the
  // nav link prefetch the right skeleton: <Link> prefetches follow a proxy
  // redirect, but cannot see one that happens during render.
  //
  // The only database read in this file. It is one column of one row by primary
  // key, and it must stay behind this exact path: everything else on the site
  // passes through here too. If it fails, fall through: the page makes the same
  // decision itself. GET only, so a Server Action posted from the page is never
  // redirected.
  if (user && pathname === "/fantasy" && request.method === "GET") {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("fpl_manager_id")
      .eq("id", user.id)
      .maybeSingle<{ fpl_manager_id: number | null }>();

    if (!error) {
      const url = request.nextUrl.clone();
      url.pathname = profile?.fpl_manager_id
        ? "/fantasy/team"
        : "/fantasy/connect";
      url.search = "";
      return redirectWithSession(url, getResponse());
    }
  }

  return getResponse();
}

// Only run on pages and API routes — skip static files, images, etc.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.jpeg|apple-icon.jpeg|logo.png|sitemap.xml|robots.txt).*)",
  ],
};
