import { NextResponse, type NextRequest } from "next/server";
import { supabase } from "@/lib/supabase/client";

/**
 * Live World Cup match state for the client widgets: score snapshot, goal
 * scorers, odds and the ball position.
 *
 * WHY THIS EXISTS. The widgets used to subscribe to Supabase Realtime from the
 * browser, which needed the database URL and key in the page's JavaScript.
 * Anyone could lift both and read every table directly, skipping Vercel's bot
 * protection. The widgets now poll this route instead, so the key never
 * leaves the server.
 *
 * WHY POLLING IS CHEAP HERE. Every response carries a short `s-maxage`, so
 * Vercel's CDN answers all viewers of the same match from one database read
 * every few seconds. Realtime opened one socket per viewer; this is one query
 * per match per window no matter how many people are watching.
 *
 * NOT A GENERIC PROXY. Each part is a fixed query with fixed columns, the ids
 * must be UUIDs, and there are at most two. Nothing here lets a caller choose
 * a table, a column or a filter.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PARTS = new Set(["snap", "goals", "odds", "ball"]);

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const match = params.get("match") ?? "";
  const also = params.get("also");
  const parts = (params.get("parts") ?? "").split(",").filter((p) => PARTS.has(p));

  if (!UUID.test(match) || (also !== null && !UUID.test(also)) || parts.length === 0) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const ids = also ? [match, also] : [match];
  const out: Record<string, unknown> = {};

  await Promise.all(
    parts.map(async (part) => {
      if (part === "snap") {
        const { data } = await supabase
          .from("wc_live_snapshots")
          .select("*")
          .in("lens_wc_match_id", ids);
        out.snap = data ?? [];
      } else if (part === "goals") {
        const { data } = await supabase
          .from("wc_live_events")
          .select("minute, added_time, is_home, player, goal_type")
          .eq("lens_wc_match_id", match)
          .eq("type", "goal")
          .order("minute", { ascending: true });
        out.goals = data ?? [];
      } else if (part === "odds") {
        const { data } = await supabase
          .from("wc_odds_snapshots")
          .select("odds_json, odds_detailed_json")
          .eq("lens_wc_match_id", match)
          .maybeSingle();
        out.odds = data ?? null;
      } else if (part === "ball") {
        const { data } = await supabase
          .from("wc_live_ball")
          .select("coordinates, side, situation, commentary, minute")
          .eq("lens_wc_match_id", match)
          .maybeSingle();
        out.ball = data ?? null;
      }
    }),
  );

  // The ball moves every second or two, so it gets the shortest window.
  const sMaxAge = parts.includes("ball") ? 2 : 5;
  return NextResponse.json(out, {
    headers: {
      "Cache-Control": `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=${sMaxAge}`,
    },
  });
}
