import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

/**
 * Simple IP-based rate limiter.
 *
 * Tracks requests per IP in a sliding 60-second window.
 * Returns 429 Too Many Requests when an IP exceeds the limit.
 *
 * Note: On Vercel with Fluid Compute, function instances are reused
 * across requests, so this in-memory map is effective for burst
 * protection. It won't be perfectly accurate across multiple
 * instances, but catches the vast majority of abuse.
 */

const WINDOW_MS = 60_000; // 1 minute
const MAX_REQUESTS = 100; // per window per IP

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

  // Not throttled — refresh the Supabase auth session and return its response
  // (keeps session cookies in sync). See lib/supabase/middleware.ts.
  return updateSession(request);
}

// Only run on pages and API routes — skip static files, images, etc.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.jpeg|apple-icon.jpeg|logo.png|sitemap.xml|robots.txt).*)",
  ],
};
