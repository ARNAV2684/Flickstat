import { NextResponse, type NextRequest } from "next/server";

/**
 * The scraper trap. Nothing on the site links here except the hidden footer
 * link, and robots.txt disallows it, so a person or a well-behaved crawler
 * never arrives. A request here is a script that follows every href it finds.
 *
 * The block itself is a Vercel firewall rule on this path with a persistent
 * deny (docs/BOT_PROTECTION.md), which bans the IP from the whole site for an
 * hour. Until that rule is in place, or for anything that slips past it, this
 * route logs the hit so the traffic is visible in the Vercel logs, and answers
 * like a page that does not exist so the trap is not obvious.
 */
export function GET(request: NextRequest) {
  console.warn(
    "[trap] /stats-export hit",
    JSON.stringify({
      ua: request.headers.get("user-agent"),
      country: request.headers.get("x-vercel-ip-country"),
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    }),
  );
  return new NextResponse("Not found", {
    status: 404,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
