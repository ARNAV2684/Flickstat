import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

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

export async function proxy(request: NextRequest) {
  // Rate-limit ONLY the write/abuse surface (/api/*). Page and auth
  // navigations must never be throttled — a 429 on /auth/callback would drop
  // the session cookie and sign the user out. See the limiter note above.
  if (request.nextUrl.pathname.startsWith("/api/")) {
    cleanup();

    // Get client IP — Vercel provides this via x-forwarded-for
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";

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

  // Refresh the Supabase auth session and return its response (keeps session
  // cookies in sync). Runs for every matched request. See
  // lib/supabase/middleware.ts.
  return updateSession(request);
}

// Only run on pages and API routes — skip static files, images, etc.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.jpeg|apple-icon.jpeg|logo.png|sitemap.xml|robots.txt).*)",
  ],
};
