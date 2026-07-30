import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import { getWcPlayerGrades } from "@/lib/queries/wc/grades";
import type { GradeTier } from "@/lib/utils/wc/grades";
import type { WcMatchTeam } from "@/types/wc";

/**
 * World Cup 2026 — pre-match context readers.
 *
 * Fetches the data that makes an upcoming-match page feel alive BEFORE kickoff:
 * each team's recent group-stage results, all-time WC pedigree, squad headline
 * stats, top performers in the tournament so far, and the stakes (what match
 * the winner feeds into).
 */

/* ─── Types ──────────────────────────────────────────────────────────────────── */

export interface PrematchResult {
  match_no: number;
  opponent: WcMatchTeam | null;
  opponent_slot_label: string | null;
  home_score: number | null;
  away_score: number | null;
  /** Whether THIS team was the home side in this fixture. */
  was_home: boolean;
  kickoff_utc: string | null;
  status: string | null;
  /** From wc_raw_bsd_matches, joined by bsd_event_id. Null unless the match
   *  went to extra time / penalties — see lib/utils/match-result.ts. */
  extra_time_score: { home: number; away: number } | null;
  penalty_shootout: { home: number; away: number } | null;
}

export interface TeamHistory {
  tournament_year: number;
  finish: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  notable_note: string | null;
}

export interface TeamPrematchProfile {
  lens_wc_team_id: string;
  country_name: string;
  badge_url: string | null;
  colour_primary: string | null;
  /** Last 3 finished results in the tournament. */
  recent_results: PrematchResult[];
  /** All-time WC history (most recent first). */
  history: TeamHistory[];
  /** Total squad market value (EUR). */
  squad_value: number;
  /** Number of players in squad. */
  squad_size: number;
  /** Group-stage form: W-D-L record + GD. */
  form: { won: number; drawn: number; lost: number; gf: number; ga: number; points: number };
}

export interface PrematchPlayerStar {
  lens_wc_player_id: string;
  full_name: string;
  photo_url: string | null;
  position: string | null;
  shirt_number: number | null;
  slug: string | null;
  /** Average tournament WhoScored/BSD match rating (the ranking key). Null in
   *  the pre-tournament market-value fallback. */
  rating: number | null;
  /** Flickstat overall grade (0–100, within-position). Null if the player is
   *  below the radar minutes floor or has no tournament data yet. */
  grade: number | null;
  grade_tier: GradeTier | null;
  /** Tournament goals + assists, for secondary context under the name. */
  goals: number;
  assists: number;
  /** Only populated in the pre-tournament fallback (no ratings yet). */
  market_value_eur: number | null;
}

export interface PrematchStakes {
  feeds_into_match_no: number | null;
  feeds_into_stage: string | null;
}

export interface WcPrematchContext {
  home: TeamPrematchProfile;
  away: TeamPrematchProfile;
  homeStars: PrematchPlayerStar[];
  awayStars: PrematchPlayerStar[];
  stakes: PrematchStakes;
}

/* ─── Implementation ─────────────────────────────────────────────────────────── */

async function _getTeamRecentResults(
  teamId: string,
): Promise<PrematchResult[]> {
  const { data: matches, error } = await supabase
    .from("wc_matches")
    .select(
      "match_no, home_team_id, away_team_id, home_slot_label, away_slot_label, home_score, away_score, kickoff_utc, status, bsd_event_id",
    )
    .eq("status", "finished")
    .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
    .order("kickoff_utc", { ascending: false })
    .limit(3);
  if (error) throw new Error(`_getTeamRecentResults: ${error.message}`);
  if (!matches || matches.length === 0) return [];

  const opponentIds = matches
    .map((m) => (m.home_team_id === teamId ? m.away_team_id : m.home_team_id))
    .filter(Boolean) as string[];
  const { data: teams } = opponentIds.length
    ? await supabase
        .from("wc_teams")
        .select("lens_wc_team_id, country_name, normalized_name, fifa_code, badge_url, colour_primary")
        .in("lens_wc_team_id", opponentIds)
    : { data: [] };
  const teamById = new Map((teams ?? []).map((t) => [t.lens_wc_team_id, t]));

  // Extra-time / penalty sub-scores live in the raw BSD layer, not wc_matches
  // itself — same join get_wc_bracket uses (see lib/queries/wc/matches.ts).
  const bsdEventIds = matches.map((m) => m.bsd_event_id).filter((id): id is number => id != null);
  const rawByEvent = new Map<
    number,
    { extra_time_score: { home: number; away: number } | null; penalty_shootout: { home: number; away: number } | null }
  >();
  if (bsdEventIds.length > 0) {
    const { data: rawRows, error: rawErr } = await supabase
      .from("wc_raw_bsd_matches")
      .select("bsd_event_id, extra_time_score, penalty_shootout")
      .in("bsd_event_id", bsdEventIds);
    if (rawErr) throw new Error(`_getTeamRecentResults raw BSD: ${rawErr.message}`);
    for (const r of rawRows ?? []) rawByEvent.set(r.bsd_event_id, r);
  }

  return matches.map((m) => {
    const wasHome = m.home_team_id === teamId;
    const oppId = wasHome ? m.away_team_id : m.home_team_id;
    const opp = oppId ? teamById.get(oppId) ?? null : null;
    const raw = m.bsd_event_id != null ? rawByEvent.get(m.bsd_event_id) : undefined;
    return {
      match_no: m.match_no,
      opponent: opp
        ? {
            lens_wc_team_id: opp.lens_wc_team_id,
            country_name: opp.country_name,
            normalized_name: opp.normalized_name,
            fifa_code: opp.fifa_code,
            badge_url: opp.badge_url,
            colour_primary: opp.colour_primary,
          }
        : null,
      opponent_slot_label: wasHome ? m.away_slot_label : m.home_slot_label,
      home_score: m.home_score,
      away_score: m.away_score,
      extra_time_score: raw?.extra_time_score ?? null,
      penalty_shootout: raw?.penalty_shootout ?? null,
      was_home: wasHome,
      kickoff_utc: m.kickoff_utc,
      status: m.status,
    };
  });
}

async function _getTeamHistory(teamId: string): Promise<TeamHistory[]> {
  const { data, error } = await supabase
    .from("wc_team_history")
    .select("tournament_year, finish, played, won, drawn, lost, goals_for, goals_against, notable_note")
    .eq("lens_wc_team_id", teamId)
    .order("tournament_year", { ascending: false });
  if (error) throw new Error(`_getTeamHistory: ${error.message}`);
  return (data ?? []) as TeamHistory[];
}

/** Minimum tournament minutes for a player to qualify as a "player to watch"
 *  by rating — one full match, mirroring the get_wc_matchday_heroes 'rated'
 *  floor so a single sub cameo can't top the list on a fluke rating. */
const STAR_MIN_MINUTES = 90;
const STAR_COUNT = 3;

type PlayerDisplay = {
  lens_wc_player_id: string;
  full_name: string;
  photo_url: string | null;
  position: string | null;
  shirt_number: number | null;
  market_value_eur: number | null;
};

/** Pre-tournament fallback: no ratings exist yet, so surface the most valuable
 *  players (grade/rating shown as null → the card renders the value instead). */
async function _teamStarsByValue(
  teamId: string,
  slugMap: Record<string, string>,
): Promise<PrematchPlayerStar[]> {
  const { data: players, error } = await supabase
    .from("wc_players")
    .select("lens_wc_player_id, full_name, photo_url, position, shirt_number, market_value_eur")
    .eq("lens_wc_team_id", teamId)
    .is("deleted_at", null)
    .order("market_value_eur", { ascending: false })
    .limit(STAR_COUNT);
  if (error || !players) return [];
  return players.map((p) => ({
    lens_wc_player_id: p.lens_wc_player_id,
    full_name: p.full_name,
    photo_url: p.photo_url,
    position: p.position,
    shirt_number: p.shirt_number,
    slug: slugMap[p.lens_wc_player_id] ?? null,
    rating: null,
    grade: null,
    grade_tier: null,
    goals: 0,
    assists: 0,
    market_value_eur: p.market_value_eur,
  }));
}

/**
 * The team's standout players so far, ranked by their average tournament match
 * rating (BSD `wc_raw_bsd_player_stats.rating`, aggregated across matches — one
 * row per player per match, joined to canonical players via the bsd bridge, same
 * path as get_wc_matchday_heroes). Each top-N player is enriched with their
 * Flickstat overall grade. Falls back to squad market value pre-tournament.
 */
async function _getTeamStars(
  teamId: string,
  slugMap: Record<string, string>,
): Promise<PrematchPlayerStar[]> {
  // 1. Team squad (canonical) + their bsd stat-ids.
  const { data: players, error: pErr } = await supabase
    .from("wc_players")
    .select("lens_wc_player_id, full_name, photo_url, position, shirt_number, market_value_eur")
    .eq("lens_wc_team_id", teamId)
    .is("deleted_at", null);
  if (pErr) throw new Error(`_getTeamStars players: ${pErr.message}`);
  if (!players || players.length === 0) return [];
  const playerById = new Map<string, PlayerDisplay>(
    players.map((p) => [p.lens_wc_player_id, p]),
  );

  const { data: bridges } = await supabase
    .from("wc_player_external_ids")
    .select("lens_wc_player_id, external_id")
    .eq("provider", "bsd")
    .in("lens_wc_player_id", [...playerById.keys()]);
  // bsd stat-id (numeric text) → lens id. A player has ≤2 bsd bridges; only the
  // stat/squad id-space matches wc_raw_bsd_player_stats rows.
  const bsdToLens = new Map<string, string>();
  for (const b of bridges ?? []) {
    if (b.external_id) bsdToLens.set(String(b.external_id), b.lens_wc_player_id);
  }
  if (bsdToLens.size === 0) return _teamStarsByValue(teamId, slugMap);

  // 2. Per-match BSD stat rows for those players, aggregated per player.
  const bsdIds = [...bsdToLens.keys()].map(Number).filter((n) => Number.isFinite(n));
  const { data: stats } = await supabase
    .from("wc_raw_bsd_player_stats")
    .select("bsd_player_id, rating, goals, goal_assist, minutes_played")
    .in("bsd_player_id", bsdIds);
  if (!stats || stats.length === 0) return _teamStarsByValue(teamId, slugMap);

  const agg = new Map<
    string,
    { ratingSum: number; ratingN: number; goals: number; assists: number; minutes: number }
  >();
  for (const s of stats) {
    const lensId = bsdToLens.get(String(s.bsd_player_id));
    if (!lensId) continue;
    const a = agg.get(lensId) ?? { ratingSum: 0, ratingN: 0, goals: 0, assists: 0, minutes: 0 };
    if (typeof s.rating === "number") {
      a.ratingSum += s.rating;
      a.ratingN += 1;
    }
    a.goals += typeof s.goals === "number" ? s.goals : 0;
    a.assists += typeof s.goal_assist === "number" ? s.goal_assist : 0;
    a.minutes += typeof s.minutes_played === "number" ? s.minutes_played : 0;
    agg.set(lensId, a);
  }

  const ranked = [...agg.entries()]
    .filter(([, a]) => a.ratingN > 0 && a.minutes >= STAR_MIN_MINUTES)
    .map(([lensId, a]) => ({
      lensId,
      rating: Math.round((a.ratingSum / a.ratingN) * 100) / 100,
      goals: a.goals,
      assists: a.assists,
    }))
    .sort((x, y) => y.rating - x.rating)
    .slice(0, STAR_COUNT);

  if (ranked.length === 0) return _teamStarsByValue(teamId, slugMap);

  // 3. Flickstat grade for each shown player (each call is independently cached).
  const grades = await Promise.all(ranked.map((r) => getWcPlayerGrades(r.lensId)));

  return ranked
    .map((r, i): PrematchPlayerStar | null => {
      const p = playerById.get(r.lensId);
      if (!p) return null;
      const g = grades[i];
      return {
        lens_wc_player_id: r.lensId,
        full_name: p.full_name,
        photo_url: p.photo_url,
        position: p.position,
        shirt_number: p.shirt_number,
        slug: slugMap[r.lensId] ?? null,
        rating: r.rating,
        grade: g?.overall ?? null,
        grade_tier: g?.tier ?? null,
        goals: r.goals,
        assists: r.assists,
        market_value_eur: p.market_value_eur,
      };
    })
    .filter((x): x is PrematchPlayerStar => x !== null);
}

async function _getWcPrematchContextCached(
  matchNo: number,
  homeTeamId: string,
  awayTeamId: string,
): Promise<WcPrematchContext | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);

  const [homeTeamRes, awayTeamRes] = await Promise.all([
    supabase
      .from("wc_teams")
      .select("lens_wc_team_id, country_name, badge_url, colour_primary")
      .eq("lens_wc_team_id", homeTeamId)
      .maybeSingle(),
    supabase
      .from("wc_teams")
      .select("lens_wc_team_id, country_name, badge_url, colour_primary")
      .eq("lens_wc_team_id", awayTeamId)
      .maybeSingle(),
  ]);
  if (homeTeamRes.error) throw new Error(`prematch home team: ${homeTeamRes.error.message}`);
  if (awayTeamRes.error) throw new Error(`prematch away team: ${awayTeamRes.error.message}`);
  if (!homeTeamRes.data || !awayTeamRes.data) return null;

  const [homeResults, awayResults, homeHist, awayHist, standingsRes, squadRes] =
    await Promise.all([
      _getTeamRecentResults(homeTeamId),
      _getTeamRecentResults(awayTeamId),
      _getTeamHistory(homeTeamId),
      _getTeamHistory(awayTeamId),
      supabase
        .from("wc_group_standings")
        .select("lens_wc_team_id, won, drawn, lost, gf, ga, points")
        .in("lens_wc_team_id", [homeTeamId, awayTeamId]),
      supabase
        .from("wc_players")
        .select("lens_wc_team_id, market_value_eur")
        .in("lens_wc_team_id", [homeTeamId, awayTeamId])
        .is("deleted_at", null),
    ]);

  const standingsByTeam = new Map(
    (standingsRes.data ?? []).map((s) => [s.lens_wc_team_id, s]),
  );
  const squadByTeam = new Map<string, { value: number; count: number }>();
  for (const p of squadRes.data ?? []) {
    const entry = squadByTeam.get(p.lens_wc_team_id) ?? { value: 0, count: 0 };
    entry.value += (p.market_value_eur as number) ?? 0;
    entry.count += 1;
    squadByTeam.set(p.lens_wc_team_id, entry);
  }

  const buildForm = (teamId: string) => {
    const s = standingsByTeam.get(teamId);
    return s
      ? { won: s.won, drawn: s.drawn, lost: s.lost, gf: s.gf, ga: s.ga, points: s.points }
      : { won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 };
  };
  const buildSquad = (teamId: string) => {
    const s = squadByTeam.get(teamId);
    return { squad_value: s?.value ?? 0, squad_size: s?.count ?? 0 };
  };

  const { getWcPlayerSlugMap } = await import("@/lib/queries/wc/players");
  const slugMap = await getWcPlayerSlugMap();

  const [homeStars, awayStars] = await Promise.all([
    _getTeamStars(homeTeamId, slugMap),
    _getTeamStars(awayTeamId, slugMap),
  ]);

  const feedsInto = await supabase
    .from("wc_matches")
    .select("feeds_into_match_id")
    .eq("match_no", matchNo)
    .maybeSingle();
  let stakes: PrematchStakes = { feeds_into_match_no: null, feeds_into_stage: null };
  if (feedsInto.data?.feeds_into_match_id) {
    const { data: nextMatch } = await supabase
      .from("wc_matches")
      .select("match_no, stage")
      .eq("lens_wc_match_id", feedsInto.data.feeds_into_match_id)
      .maybeSingle();
    if (nextMatch) {
      stakes = { feeds_into_match_no: nextMatch.match_no, feeds_into_stage: nextMatch.stage };
    }
  }

  const ht = homeTeamRes.data;
  const at = awayTeamRes.data;
  const hSquad = buildSquad(homeTeamId);
  const aSquad = buildSquad(awayTeamId);

  return {
    home: {
      lens_wc_team_id: ht.lens_wc_team_id,
      country_name: ht.country_name,
      badge_url: ht.badge_url,
      colour_primary: ht.colour_primary,
      recent_results: homeResults,
      history: homeHist,
      squad_value: hSquad.squad_value,
      squad_size: hSquad.squad_size,
      form: buildForm(homeTeamId),
    },
    away: {
      lens_wc_team_id: at.lens_wc_team_id,
      country_name: at.country_name,
      badge_url: at.badge_url,
      colour_primary: at.colour_primary,
      recent_results: awayResults,
      history: awayHist,
      squad_value: aSquad.squad_value,
      squad_size: aSquad.squad_size,
      form: buildForm(awayTeamId),
    },
    homeStars,
    awayStars,
    stakes,
  };
}

export async function getWcPrematchContext(
  matchNo: number,
  homeTeamId: string,
  awayTeamId: string,
): Promise<WcPrematchContext | null> {
  return safeFallback(
    () => _getWcPrematchContextCached(matchNo, homeTeamId, awayTeamId),
    null,
    "getWcPrematchContext",
  );
}
