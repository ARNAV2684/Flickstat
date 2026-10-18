import { NextResponse, type NextRequest } from "next/server";
import { searchPlayers, searchTeams } from "@/lib/queries/search";

/**
 * Search as you type, answered by our server rather than by the browser
 * talking to Supabase directly.
 *
 * The palette used to call the `search_players` / `search_teams` RPCs from the
 * browser, which meant shipping the Supabase URL and key in the page's
 * JavaScript. Anyone could lift both out of the developer tools and read the
 * database as clean JSON, skipping Vercel's bot protection entirely. Going
 * through this route puts every read behind the firewall, and the key never
 * leaves the server.
 *
 * Bounded on purpose: a query is 3 to 60 characters, and the result sizes are
 * fixed inside the RPC calls, so this cannot be used to page through the
 * whole player table any faster than typing could.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 3 || q.length > 60) {
    return NextResponse.json({ players: [], teams: [] });
  }

  const [players, teams] = await Promise.all([searchPlayers(q), searchTeams(q)]);

  return NextResponse.json(
    { players, teams },
    {
      headers: {
        // The same query from many visitors is served by the CDN, not by the
        // database. Five minutes is well inside how often a squad changes.
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    },
  );
}
