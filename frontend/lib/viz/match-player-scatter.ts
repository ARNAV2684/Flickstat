import "server-only";

import { getMatchPlayerStats } from "@/lib/queries/match";
import type { MatchPlayerStat } from "@/types/match";
import { bad, type VizResult } from "./common";
import { loadMatch, nameSlug } from "./match-common";

/* ═══════════════════════════════════════════════════════════
   MATCH PLAYER SCATTER. Every control the card shows
   (components/match/player-scatter.tsx):

     preset  the story chips, each a pair of axes: creativity, goal-threat,
             ball-carrying, defensive-work, passing-range
     x, y    the axis pickers, any of the card's nine stats (instead of, or
             to override, a preset)
     team    the team chips: all, home, away
     player  one player picked, as tapping his dot does (by name); he must
             be in the chosen team, as the card clears a pick on a team change

   METRICS and PRESETS mirror the card's (a client module).
   ═══════════════════════════════════════════════════════════ */

export const SCATTER_STATS = [
  "passes", "key_passes", "shot_assists", "goals", "dribbles",
  "progressive_passes", "defensive", "aerials_won", "fouls_drawn",
] as const;
type StatKey = (typeof SCATTER_STATS)[number];
const PRESETS: Record<string, { x: StatKey; y: StatKey; label: string }> = {
  creativity: { x: "key_passes", y: "passes", label: "Creativity" },
  "goal-threat": { x: "shot_assists", y: "goals", label: "Goal threat" },
  "ball-carrying": { x: "dribbles", y: "progressive_passes", label: "Ball carrying" },
  "defensive-work": { x: "defensive", y: "aerials_won", label: "Defensive work" },
  "passing-range": { x: "passes", y: "progressive_passes", label: "Passing range" },
};
export const SCATTER_PRESETS = Object.keys(PRESETS);
export const SCATTER_TEAMS = ["all", "home", "away"] as const;

export interface ScatterData {
  context: string[];
  match: { slug: string };
  filters: { preset: string | null; x: StatKey; y: StatKey; team: string; player: string | null };
  options: { preset: string[]; x: readonly string[]; y: readonly string[]; team: readonly string[]; player: { value: string; name: string; team: string }[] };
  summary: {
    leaders: { stat: StatKey; top: { name: string; value: number }[] }[];
    picked: (Pick<MatchPlayerStat, "name" | "team" | "minutes_played"> & Record<string, number | string>) | null;
  };
  props: {
    players: MatchPlayerStat[];
    homeTeam: string;
    awayTeam: string;
    homeBadge: string | null;
    awayBadge: string | null;
    homeColour: string;
    awayColour: string;
    homeScore: number | null;
    awayScore: number | null;
    initial: { x: StatKey; y: StatKey; team: (typeof SCATTER_TEAMS)[number]; player: number | null };
  };
  dataVersion: string;
}

export async function loadMatchPlayerScatter(
  slug: string,
  params: { preset?: string; x?: string; y?: string; team?: string; player?: string },
): Promise<VizResult<ScatterData>> {
  const loaded = await loadMatch(slug);
  if (!loaded.ok) return loaded;
  const { match, context } = loaded.data;
  if (!match.ws_match_id) return { ok: false, status: 404, error: "This match has no player data." };

  const presetParam = params.preset ?? null;
  if (presetParam !== null && !(presetParam in PRESETS)) return bad("preset", presetParam, SCATTER_PRESETS);
  const base = PRESETS[presetParam ?? "creativity"];
  const x = (params.x ?? base.x) as StatKey;
  const y = (params.y ?? base.y) as StatKey;
  if (!SCATTER_STATS.includes(x)) return bad("x", x, SCATTER_STATS);
  if (!SCATTER_STATS.includes(y)) return bad("y", y, SCATTER_STATS);
  const team = (params.team ?? "all") as (typeof SCATTER_TEAMS)[number];
  if (!SCATTER_TEAMS.includes(team)) return bad("team", team, SCATTER_TEAMS);

  const players = await getMatchPlayerStats(match.ws_match_id);
  if (players.length === 0) return { ok: false, status: 404, error: "This match has no player stats yet." };

  const pool = players.filter((p) => team === "all" || p.side === team);
  const handles = pool.map((p) => ({ value: nameSlug(p.name), name: p.name, team: p.team }));
  let pickIdx: number | null = null;
  if (params.player) {
    pickIdx = players.findIndex((p) => nameSlug(p.name) === params.player && (team === "all" || p.side === team));
    if (pickIdx < 0) return bad("player", params.player, handles.map((h) => h.value));
  }
  const picked = pickIdx === null ? null : players[pickIdx];
  const lead = (k: StatKey) => ({
    stat: k,
    top: [...pool].sort((a, b) => b[k] - a[k]).slice(0, 3).map((p) => ({ name: p.name, value: p[k] })),
  });
  // The preset the axes match, if any: a custom pair reads as no preset.
  const matching = Object.entries(PRESETS).find(([, v]) => v.x === x && v.y === y)?.[0] ?? null;

  return {
    ok: true,
    data: {
      context,
      match: { slug: loaded.data.slug },
      filters: { preset: matching, x, y, team, player: picked ? nameSlug(picked.name) : null },
      options: { preset: SCATTER_PRESETS, x: SCATTER_STATS, y: SCATTER_STATS, team: SCATTER_TEAMS, player: handles },
      summary: {
        leaders: [lead(x), lead(y)],
        picked: picked ? { name: picked.name, team: picked.team, minutes_played: picked.minutes_played, [x]: picked[x], [y]: picked[y] } : null,
      },
      props: {
        players,
        homeTeam: match.home_team,
        awayTeam: match.away_team,
        homeBadge: match.home_badge_url,
        awayBadge: match.away_badge_url,
        homeColour: match.home_colour ?? "#2e2b2c",
        awayColour: match.away_colour ?? "#2e2b2c",
        homeScore: match.home_score,
        awayScore: match.away_score,
        initial: { x, y, team, player: pickIdx },
      },
      dataVersion: `${players.length}:${players.reduce((n, p) => n + p.passes + p.defensive, 0)}`,
    },
  };
}
