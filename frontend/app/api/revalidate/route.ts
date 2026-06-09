import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

/**
 * On-demand revalidation endpoint.
 *
 * Call after a scraper finishes to bust stale caches instantly:
 *   POST /api/revalidate
 *   Headers: { Authorization: Bearer <REVALIDATE_SECRET> }
 *   Body:    { "tags": ["wc"] }
 *
 * Each tag corresponds to a cacheTag() used in lib/queries/(wc/)*.ts.
 *
 * Accepted tags:
 *   - "wc"          → busts the ENTIRE World Cup surface in one call (every WC cached
 *                     fn also carries this coarse tag). This is what the WC scraper posts.
 *   - "wc-*"        → any granular WC tag (e.g. "wc-standings", "wc-bracket",
 *                     "wc-group-a", "wc-match-37", "wc-team-brazil",
 *                     "wc-player", "wc-player-profile-lionel-messi-arg") via prefix.
 *   - "ucl"         → the UCL 2025-26 archive (kept for parity).
 *
 * Intentionally NOT accepted: the Premier League tags (player, match, standings,
 * landing, team). The EPL 2025-26 season is archived as cold storage — its pages are
 * frozen, so a stray revalidate call must never be able to regenerate them.
 * See frontend/RENDERING_STRATEGY_PLAN.md (Part A).
 */

// Static (non-prefixed) tags that remain bustable.
const STATIC_VALID_TAGS = new Set(["ucl"]);

function isValidTag(tag: string): boolean {
  // World Cup: coarse "wc" + any granular "wc-..." entity tag.
  if (tag === "wc" || tag.startsWith("wc-")) return true;
  return STATIC_VALID_TAGS.has(tag);
}

export async function POST(request: NextRequest) {
  // Verify secret token
  const authHeader = request.headers.get("authorization");
  const secret = process.env.REVALIDATE_SECRET;

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const tags: string[] = body.tags ?? [];

    if (!Array.isArray(tags) || tags.length === 0) {
      return NextResponse.json(
        { error: "Provide a 'tags' array, e.g. [\"wc\"]" },
        { status: 400 },
      );
    }

    const revalidated: string[] = [];
    const skipped: string[] = [];

    for (const tag of tags) {
      if (isValidTag(tag)) {
        revalidateTag(tag, "max");
        revalidated.push(tag);
      } else {
        skipped.push(tag);
      }
    }

    return NextResponse.json({ revalidated, skipped, timestamp: Date.now() });
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 },
    );
  }
}
