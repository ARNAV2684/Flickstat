import "server-only";

import {
  getMatchHeader,
  getMatchKeyEvents,
  getMatchMomentumEvents,
  getMatchShots,
  getMatchTeamStats,
} from "@/lib/queries/match";
import { getMatchColours } from "@/lib/utils/match-colors";
import type { MatchHeaderData, MatchKeyEvent, MatchMomentumEvent, MatchProfile, MatchShot, MatchTeamStats } from "@/types/match";
import { bad, type VizResult } from "./common";
import { matchSides } from "./match-attack-routes";
import { loadMatch } from "./match-common";

/* ═══════════════════════════════════════════════════════════
   The match cards with no filters, served as they render:

     match-header          the score header: teams, scorers, kickoff, venue
     match-expected-goals  xG, goals against xG, chance quality
     match-momentum        the territory tide. Its play and speed buttons
                           are playback, not filters; the image is the
                           whole match at rest, the embed plays.
     match-stats           the team stat bars; rows=summary is the Summary
                           tab's six, rows=all the Stats tab's full set
   ═══════════════════════════════════════════════════════════ */

interface Base {
  context: string[];
  match: { slug: string };
  filters: Record<string, string>;
  options: Record<string, readonly string[]>;
  summary: { text: string };
  dataVersion: string;
}

async function base(slug: string) {
  const loaded = await loadMatch(slug);
  if (!loaded.ok) return loaded;
  return { ok: true as const, data: loaded.data };
}

/** Cards with nothing to show before kickoff say so, rather than drawing
 *  zeros and nulls. The header still works: it is the fixture's card too. */
const notPlayed = (m: MatchProfile) =>
  m.home_score == null
    ? { ok: false as const, status: 404, error: `${m.home_team} v ${m.away_team} has not been played yet (${m.match_date}). Only match_header works before kickoff.` }
    : null;

const scoreLine = (m: MatchProfile) => (m.home_score != null ? `${m.home_team} ${m.home_score}-${m.away_score} ${m.away_team}` : `${m.home_team} v ${m.away_team}`);

/* ── Header ── */
export interface HeaderData extends Base {
  props: { match: MatchProfile; header: MatchHeaderData | null };
}
export async function loadMatchHeader(slug: string): Promise<VizResult<HeaderData>> {
  const b = await base(slug);
  if (!b.ok) return b;
  const { match, context } = b.data;
  const header = await getMatchHeader(match.lens_match_id);
  return {
    ok: true,
    data: {
      context,
      match: { slug: b.data.slug },
      filters: {},
      options: {},
      summary: { text: `${scoreLine(match)}${header?.matchweek != null ? `, matchweek ${header.matchweek}` : ""}.` },
      props: { match, header },
      dataVersion: `${match.home_score ?? "-"}:${match.away_score ?? "-"}:${header ? 1 : 0}`,
    },
  };
}

/* ── Expected goals ── */
export interface ExpectedGoalsData extends Base {
  props: {
    shots: MatchShot[];
    home: ReturnType<typeof matchSides>["home"];
    away: ReturnType<typeof matchSides>["away"];
    score: { home: number; away: number };
    matchweek: number | null;
  };
}
export async function loadMatchExpectedGoals(slug: string): Promise<VizResult<ExpectedGoalsData>> {
  const b = await base(slug);
  if (!b.ok) return b;
  const { match, context } = b.data;
  const unplayed = notPlayed(match);
  if (unplayed) return unplayed;
  if (!match.ws_match_id) return { ok: false, status: 404, error: "This match has no shot data." };
  const [shots, header] = await Promise.all([getMatchShots(match.ws_match_id), getMatchHeader(match.lens_match_id)]);
  if (shots.length === 0) return { ok: false, status: 404, error: "This match has no shots yet." };
  const xg = (s: "h" | "a") => Math.round(shots.filter((x) => x.side === s && !x.is_own_goal).reduce((n, x) => n + (Number(x.xg) || 0), 0) * 100) / 100;
  return {
    ok: true,
    data: {
      context,
      match: { slug: b.data.slug },
      filters: {},
      options: {},
      summary: { text: `${scoreLine(match)}: xG ${match.home_team} ${xg("h")}, ${match.away_team} ${xg("a")}.` },
      props: { shots, ...matchSides(match), score: { home: match.home_score ?? 0, away: match.away_score ?? 0 }, matchweek: header?.matchweek ?? null },
      dataVersion: `${shots.length}:${xg("h")}:${xg("a")}`,
    },
  };
}

/* ── Momentum ── */
/** Who had the upper hand in each half, by the key passes and successful
 *  take-ons the momentum line is built from. */
function momentumLine(events: MatchMomentumEvent[], home: string, away: string): string {
  const half = (lo: number, hi: number) => {
    const h = events.filter((e) => e.minute >= lo && e.minute < hi && e.side === "home").length;
    const a = events.filter((e) => e.minute >= lo && e.minute < hi && e.side === "away").length;
    return h === a ? `level (${h}-${a})` : `${h > a ? home : away} on top (${Math.max(h, a)}-${Math.min(h, a)})`;
  };
  return `First half ${half(0, 46)}; second half ${half(46, 200)}.`;
}
export interface MomentumData extends Base {
  props: {
    shots: MatchShot[];
    keyEvents: MatchKeyEvent[];
    momentumEvents: MatchMomentumEvent[];
    homeTeam: string;
    awayTeam: string;
    homeBadge: string | null;
    awayBadge: string | null;
    homeColour: string;
    awayColour: string;
  };
}
export async function loadMatchMomentum(slug: string): Promise<VizResult<MomentumData>> {
  const b = await base(slug);
  if (!b.ok) return b;
  const { match, context } = b.data;
  const unplayed = notPlayed(match);
  if (unplayed) return unplayed;
  if (!match.ws_match_id) return { ok: false, status: 404, error: "This match has no event data." };
  const [shots, keyEvents, momentumEvents] = await Promise.all([
    getMatchShots(match.ws_match_id),
    getMatchKeyEvents(match.ws_match_id),
    getMatchMomentumEvents(match.ws_match_id),
  ]);
  if (momentumEvents.length === 0) return { ok: false, status: 404, error: "This match has no momentum data yet." };
  const { homeColor, awayColor } = getMatchColours(
    { primary: match.home_colour, secondary: match.home_colour_secondary },
    { primary: match.away_colour, secondary: match.away_colour_secondary },
  );
  return {
    ok: true,
    data: {
      context,
      match: { slug: b.data.slug },
      filters: {},
      options: {},
      summary: { text: `${scoreLine(match)}: momentum, minute by minute, from key passes and take-ons. ${momentumLine(momentumEvents, match.home_team, match.away_team)}` },
      props: {
        shots,
        keyEvents,
        momentumEvents,
        homeTeam: match.home_team,
        awayTeam: match.away_team,
        homeBadge: match.home_badge_url,
        awayBadge: match.away_badge_url,
        homeColour: homeColor,
        awayColour: awayColor,
      },
      dataVersion: `${momentumEvents.length}:${keyEvents.length}:${shots.length}`,
    },
  };
}

/* ── Team stats ── */
export const STATS_ROWS = ["summary", "all"] as const;
export interface StatsData extends Base {
  props: {
    stats: MatchTeamStats;
    variant: "compact" | "full";
    homeTeam: string;
    awayTeam: string;
    homeBadge: string | null;
    awayBadge: string | null;
    homeColour: string;
    awayColour: string;
  };
}
export async function loadMatchStats(slug: string, params: { rows?: string }): Promise<VizResult<StatsData>> {
  const rows = (params.rows ?? "all") as (typeof STATS_ROWS)[number];
  if (!STATS_ROWS.includes(rows)) return bad("rows", rows, STATS_ROWS);
  const b = await base(slug);
  if (!b.ok) return b;
  const { match, context } = b.data;
  const unplayed = notPlayed(match);
  if (unplayed) return unplayed;
  if (!match.ws_match_id) return { ok: false, status: 404, error: "This match has no stats." };
  const stats = await getMatchTeamStats(match.ws_match_id);
  if (!stats) return { ok: false, status: 404, error: "This match has no team stats yet." };
  return {
    ok: true,
    data: {
      context,
      match: { slug: b.data.slug },
      filters: { rows },
      options: { rows: STATS_ROWS },
      summary: {
        text:
          `${scoreLine(match)}: possession ${stats.possession_home}%-${stats.possession_away}%, shots ${stats.shots_home}-${stats.shots_away} (${stats.shots_on_target_home}-${stats.shots_on_target_away} on target), ` +
          `passes ${stats.passes_home}-${stats.passes_away} (${stats.pass_accuracy_home}%-${stats.pass_accuracy_away}% accurate), corners ${stats.corners_home}-${stats.corners_away}, fouls ${stats.fouls_home}-${stats.fouls_away}.`,
      },
      props: {
        stats,
        variant: rows === "summary" ? "compact" : "full",
        homeTeam: match.home_team,
        awayTeam: match.away_team,
        homeBadge: match.home_badge_url,
        awayBadge: match.away_badge_url,
        homeColour: match.home_colour ?? "#2e2b2c",
        awayColour: match.away_colour ?? "#2e2b2c",
      },
      dataVersion: JSON.stringify(stats).length.toString(),
    },
  };
}
