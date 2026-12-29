import "server-only";

import { searchPlayers } from "@/lib/queries/search";

/** A name to the player slug every card endpoint takes, with team and
 *  position to tell namesakes apart. Club players only: the World Cup area
 *  is not served by the API. */
export async function resolvePlayers(q: string) {
  const rows = await searchPlayers(q);
  return rows
    .filter((r) => r.source !== "wc")
    .slice(0, 10)
    .map((r) => ({
      slug: r.slug ?? r.normalized_name.replace(/ /g, "-"),
      name: r.name,
      team: r.team_name,
      position: r.position,
    }));
}
