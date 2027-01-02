import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { pitchName } from "@/lib/utils/pitch-name";
import type { LineupPlayer, LineupSide, MatchLineups } from "@/types/match";
import type { PlayerSeasonStats } from "@/types/player";
import type {
  ChanceCreation,
  FormationPlayer,
  MatchWithTeams,
  TeamFormationData,
  TeamSquadPlayer,
} from "@/types/team";

/**
 * A club's squad and last lineup in a season that is over.
 *
 * get_team_squad and get_team_latest_formation take a team and nothing else:
 * they answer for the season under way. So Manchester City's 2025/26 page
 * listed this season's players, with this season's appearances, under last
 * season's name. This rebuilds both from that season's own matches, out of
 * functions that are already season-aware:
 *
 *   appearances, minutes, goals   get_match_lineups, one call per match
 *   assists                       get_team_chance_creation, a key pass whose
 *                                 shot was a goal (as 0159 counts them)
 *
 * Minutes follow 0159 too: a red card ends a player's match, and a match is
 * 90 at most. Everyone named in a matchday squad is listed, as the live squad
 * does.
 *
 * Those counts decide who was here and how often. The numbers shown are the
 * season record his own page shows (get_player_season_stats), as the live
 * squad's are, so the two cannot disagree: providers differ on an assist, and
 * Jarrod Bowen read 10 here and 11 there. A player who moved mid-season has a
 * record covering both clubs, so he keeps the counts for THIS club.
 */
export interface TeamPastSeason {
  squad: TeamSquadPlayer[];
  formation: TeamFormationData | null;
}

/** Calls in flight at once: a season is 38 matches, and the database is small. */
const CONCURRENCY = 6;

async function mapPooled<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await run(items[i]);
      }
    }),
  );
  return out;
}

type PlayerRow = {
  external_id: string;
  lens_player_id: string;
  players: { position: string | null; normalized_name: string | null } | null;
};

function minutesPlayed(p: LineupPlayer): number | null {
  const on = p.is_starter ? 0 : p.sub_on?.minute;
  if (on == null) return null;
  const off = Math.min(p.sub_off?.minute ?? p.red?.minute ?? 90, 90);
  return Math.max(off - on, 0);
}

async function _getTeamPastSeasonCached(
  lensTeamId: string,
  competitionCode: string,
  seasonStartYear: number,
): Promise<TeamPastSeason> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const scope = {
    p_lens_team_id: lensTeamId,
    p_competition_code: competitionCode,
    p_season_start_year: seasonStartYear,
  };
  const [matchesRes, chancesRes] = await Promise.all([
    supabase.rpc("get_team_matches", scope),
    supabase.rpc("get_team_chance_creation", scope),
  ]);
  if (matchesRes.error) throw new Error(`getTeamPastSeason matches failed: ${matchesRes.error.message}`);
  if (chancesRes.error) throw new Error(`getTeamPastSeason chances failed: ${chancesRes.error.message}`);

  const matches = ((matchesRes.data ?? []) as MatchWithTeams[])
    .filter((m) => m.home_score !== null && m.away_score !== null)
    .sort((a, b) => b.match_date.localeCompare(a.match_date));
  if (matches.length === 0) return { squad: [], formation: null };

  const { data: ids, error: idsError } = await supabase
    .from("match_external_ids")
    .select("lens_match_id, external_id")
    .eq("provider", "whoscored")
    .in("lens_match_id", matches.map((m) => m.lens_match_id));
  if (idsError) throw new Error(`getTeamPastSeason match ids failed: ${idsError.message}`);
  const wsId = new Map((ids ?? []).map((r) => [r.lens_match_id as string, r.external_id as string]));

  const sides = await mapPooled(matches, async (m): Promise<LineupSide | null> => {
    const ws = wsId.get(m.lens_match_id);
    if (!ws) return null;
    const { data, error } = await supabase.rpc("get_match_lineups", { p_ws_match_id: ws });
    if (error) throw new Error(`getTeamPastSeason lineups failed: ${error.message}`);
    const lineups = data as MatchLineups | null;
    return lineups?.[m.home_lens_team_id === lensTeamId ? "home" : "away"] ?? null;
  });

  const chances = chancesRes.data as ChanceCreation | null;
  const assistsByName = new Map<string, number>();
  for (const c of chances?.chances ?? []) {
    if (c.outcome !== "goal" || c.c === null) continue;
    const name = chances!.creators[c.c];
    assistsByName.set(name, (assistsByName.get(name) ?? 0) + 1);
  }

  const totals = new Map<string, { player: LineupPlayer; apps: number; minutes: number; goals: number }>();
  for (const side of sides) {
    for (const p of side?.players ?? []) {
      const t = totals.get(p.player_id_ws) ?? { player: p, apps: 0, minutes: 0, goals: 0 };
      const minutes = minutesPlayed(p);
      if (minutes !== null) {
        t.apps += 1;
        t.minutes += minutes;
      }
      t.goals += p.goals.length;
      totals.set(p.player_id_ws, t);
    }
  }
  if (totals.size === 0) return { squad: [], formation: null };

  const { data: playerRows, error: playersError } = await supabase
    .from("player_external_ids")
    .select("external_id, lens_player_id, players(position, normalized_name)")
    .eq("provider", "whoscored")
    .in("external_id", [...totals.keys()]);
  if (playersError) throw new Error(`getTeamPastSeason players failed: ${playersError.message}`);
  const identity = new Map(((playerRows ?? []) as unknown as PlayerRow[]).map((r) => [r.external_id, r]));

  const records = new Map(
    await mapPooled([...totals], async ([id, t]) => {
      const lensPlayerId = identity.get(id)?.lens_player_id;
      if (!lensPlayerId || t.apps === 0) return [id, null] as const;
      const { data, error } = await supabase.rpc("get_player_season_stats", {
        p_lens_player_id: lensPlayerId,
        p_competition_code: competitionCode,
        p_season_start_year: seasonStartYear,
      });
      if (error) throw new Error(`getTeamPastSeason records failed: ${error.message}`);
      const record = (Array.isArray(data) ? data[0] : data) as PlayerSeasonStats | null;
      return [id, record?.games_us === t.apps ? record : null] as const;
    }),
  );

  const squadByWsId = new Map<string, TeamSquadPlayer>();
  for (const [id, t] of totals) {
    const who = identity.get(id);
    const record = records.get(id);
    squadByWsId.set(id, {
      lens_player_id: who?.lens_player_id ?? `ws-${id}`,
      name: t.player.name,
      position: who?.players?.position ?? null,
      photo_url: t.player.photo_url,
      cutout_url: null,
      apps: t.apps,
      goals: record?.goals_us ?? t.goals,
      assists: record?.assists_us ?? assistsByName.get(t.player.name) ?? 0,
      rating: null,
      minutes: record?.minutes_us ?? t.minutes,
      normalized_name: who?.players?.normalized_name ?? null,
    });
  }
  const squad = [...squadByWsId.values()].sort((a, b) => b.apps - a.apps || b.minutes - a.minutes);

  const last = sides.findIndex((s) => s?.formation && s.players.some((p) => p.is_starter));
  if (last === -1) return { squad, formation: null };
  const match = matches[last];
  const isHome = match.home_lens_team_id === lensTeamId;
  const players = sides[last]!.players.filter((p) => p.is_starter).map((p): FormationPlayer => {
    const season = squadByWsId.get(p.player_id_ws)!;
    return {
      lens_player_id: identity.get(p.player_id_ws)?.lens_player_id ?? null,
      name: p.name,
      short_name: pitchName(p.name),
      normalized_name: season.normalized_name,
      position_ws: p.position,
      shirt_number: p.shirt,
      photo_url: p.photo_url,
      cutout_url: null,
      goals: season.goals,
      assists: season.assists,
      rating: null,
    };
  });
  return {
    squad,
    formation: {
      formation: sides[last]!.formation!,
      match_date: match.match_date,
      opponent: isHome ? match.away_team : match.home_team,
      is_home: isHome,
      players,
    },
  };
}

/** Deduped per request: the squad and the formation both read it. */
export const getTeamPastSeason = cache(_getTeamPastSeasonCached);
