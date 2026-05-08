import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

/**
 * On-demand revalidation endpoint.
 *
 * Call after the scraper finishes to bust stale caches instantly:
 *   POST /api/revalidate
 *   Headers: { Authorization: Bearer <REVALIDATE_SECRET> }
 *   Body:    { "tags": ["player", "match", "standings", "landing"] }
 *
 * Each tag corresponds to a cacheTag() used in lib/queries/*.ts.
 * Available tags: player, match, standings, landing, team, ucl
 */

const VALID_TAGS = new Set(["player", "match", "standings", "landing", "team", "ucl"]);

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
        { error: "Provide a 'tags' array, e.g. [\"player\", \"match\"]" },
        { status: 400 },
      );
    }

    const revalidated: string[] = [];
    const skipped: string[] = [];

    for (const tag of tags) {
      if (VALID_TAGS.has(tag)) {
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
