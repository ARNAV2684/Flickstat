import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

/**
 * On-demand revalidation endpoint.
 *
 * Call after a scraper finishes to bust stale caches instantly:
 *   POST /api/revalidate
 *   Headers: { Authorization: Bearer <REVALIDATE_SECRET> }
 *   Body:    { "tags": ["wc"] }  or  { "tags": ["fpl"] }
 *
 * Each tag corresponds to a cacheTag() used in lib/queries/(wc/)*.ts.
 *
 * Accepted tags:
 *   - "player", "match", "standings", "landing", "team"
 *                   → the Premier League surface. Re-enabled for the club-football
 *                     swap (Phase 2): once the 2026/27 scrape pipeline is live it POSTs
 *                     these to refresh PL pages on demand. (During the WC these were
 *                     dropped so the frozen 25/26 archive could never be busted; the
 *                     season is now the live front-of-house, so they're bustable again.)
 *   - "wc"          → busts the ENTIRE World Cup surface in one call (every WC cached
 *                     fn also carries this coarse tag). This is what the WC scraper posts.
 *   - "wc-*"        → any granular WC tag (e.g. "wc-standings", "wc-bracket",
 *                     "wc-group-a", "wc-match-37", "wc-team-brazil",
 *                     "wc-player", "wc-player-profile-lionel-messi-arg") via prefix.
 *   - "ucl"         → the UCL 2025-26 archive (kept for parity).
 *
 * See frontend/RENDERING_STRATEGY_PLAN.md (Part A) for the cold-storage history.
 */

// Static (non-prefixed) tags that remain bustable. The Premier League tags are the
// coarse cacheTag()s used across lib/queries/{landing,player,team,match}.ts.
const STATIC_VALID_TAGS = new Set([
  "ucl",
  "player",
  "match",
  "standings",
  "landing",
  "team",
  // The competition registry itself (names, colours, crests, and the
  // derived has_data flag). has_data changes when matches land, which
  // "landing" already covers — this is for editing a competition row.
  "competitions",
]);

function isValidTag(tag: string): boolean {
  // World Cup: coarse "wc" + any granular "wc-..." entity tag.
  if (tag === "wc" || tag.startsWith("wc-")) return true;
  // Fantasy Premier League: same shape. The nightly FPL pipeline posts the
  // coarse "fpl"; granular "fpl-..." tags are reserved for when per-entity
  // FPL pages exist.
  if (tag === "fpl" || tag.startsWith("fpl-")) return true;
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
        // { expire: 0 }, NOT "max". "max" is stale-while-revalidate: the first
        // visitor after a pipeline run is served the OLD page while the new one
        // builds in the background. For a match that means a finished game still
        // shows the pre-match preview until someone happens to reload -- seen on
        // Leeds v Newcastle (14 Sep 2026). This endpoint is only called when data
        // has actually landed, so the next request should wait for the fresh
        // render instead. Next's docs recommend exactly this for webhooks.
        revalidateTag(tag, { expire: 0 });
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
