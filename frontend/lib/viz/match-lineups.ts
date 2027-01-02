import "server-only";

import { getMatchHeader, getMatchLineups } from "@/lib/queries/match";
import type { LineupPlayer, MatchLineups } from "@/types/match";
import { bad, type VizResult } from "./common";
import { matchSides } from "./match-attack-routes";
import { loadMatch, nameSlug } from "./match-common";

/* LINEUPS. Its one control (components/match/match-lineups.tsx):
     player  one player picked, as tapping him does: a starter, or a
             substitute who came on (lit through the player he replaced).
             By name; unused substitutes are not clickable on the card. */

export interface LineupsData {
  context: string[];
  match: { slug: string };
  filters: { player: string | null };
  options: { player: { value: string; name: string; team: string; role: "starter" | "sub" }[] };
  summary: {
    formations: { home: string | null; away: string | null };
    picked: { name: string; team: string; detail: string[] } | null;
  };
  props: {
    lineups: MatchLineups;
    home: ReturnType<typeof matchSides>["home"];
    away: ReturnType<typeof matchSides>["away"];
    score: { home: number; away: number };
    matchweek: number | null;
    initialPick: { side: "home" | "away"; playerId: string } | null;
  };
  dataVersion: string;
}

export async function loadMatchLineups(slug: string, params: { player?: string }): Promise<VizResult<LineupsData>> {
  const loaded = await loadMatch(slug);
  if (!loaded.ok) return loaded;
  const { match, context } = loaded.data;
  if (!match.ws_match_id) return { ok: false, status: 404, error: "This match has no lineups." };
  const [lineups, header] = await Promise.all([getMatchLineups(match.ws_match_id), getMatchHeader(match.lens_match_id)]);
  if (!lineups?.home || !lineups?.away) return { ok: false, status: 404, error: "This match has no lineups yet." };

  const clickable = (s: "home" | "away") =>
    lineups[s]!.players.filter((p) => p.is_starter || p.sub_on).map((p) => ({ p, side: s }));
  const all = [...clickable("home"), ...clickable("away")];
  const teamOf = (s: "home" | "away") => (s === "home" ? match.home_team : match.away_team);
  const options = all.map(({ p, side }) => ({ value: nameSlug(p.name), name: p.name, team: teamOf(side), role: (p.is_starter ? "starter" : "sub") as "starter" | "sub" }));

  let pick: { p: LineupPlayer; side: "home" | "away" } | null = null;
  if (params.player) {
    pick = all.find(({ p }) => nameSlug(p.name) === params.player) ?? null;
    if (!pick) return bad("player", params.player, options.map((o) => o.value));
  }
  const detail = (p: LineupPlayer) =>
    [
      p.shirt != null ? `#${p.shirt}` : null,
      p.position,
      ...p.goals.map((g) => `goal ${g.minute}'`),
      p.yellow ? `yellow ${p.yellow.minute}'` : null,
      p.red ? `red ${p.red.minute}'` : null,
      p.sub_on ? `on ${p.sub_on.minute}' for ${p.sub_on.for ?? "?"}` : null,
      p.sub_off ? `off ${p.sub_off.minute}' for ${p.sub_off.by ?? "?"}` : null,
    ].filter((x): x is string => !!x);

  return {
    ok: true,
    data: {
      context,
      match: { slug: loaded.data.slug },
      filters: { player: pick ? nameSlug(pick.p.name) : null },
      options: { player: options },
      summary: {
        formations: { home: lineups.home.formation, away: lineups.away.formation },
        picked: pick ? { name: pick.p.name, team: teamOf(pick.side), detail: detail(pick.p) } : null,
      },
      props: {
        lineups,
        ...matchSides(match),
        score: { home: match.home_score ?? 0, away: match.away_score ?? 0 },
        matchweek: header?.matchweek ?? null,
        initialPick: pick ? { side: pick.side, playerId: pick.p.player_id_ws } : null,
      },
      dataVersion: `${lineups.home.players.length}:${lineups.away.players.length}:${lineups.home.formation}:${lineups.away.formation}`,
    },
  };
}
