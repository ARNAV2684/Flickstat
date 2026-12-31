import "server-only";

import {
  getLeagueRace,
  getLeagueStandings,
  getTeamFixtureDetails,
  getTeamFormation,
  getTeamFormTable,
  getTeamMatches,
  getTeamPositionHistory,
  getTeamSquad,
} from "@/lib/queries/team";
import { buildRows, type VenueFilter, type ViewFilter } from "@/components/team/team-fixtures-model";
import type { TableView } from "@/components/team/team-standings-model";
import { ordinal, type ChartView } from "@/components/team/season-trajectory-model";
import { bad, matchSlug, type VizResult, poss } from "./common";
import type { StandingsRow } from "@/types/team";
import { loadTeam, type LoadedTeam } from "./team-common";
import { nameSlug } from "./match-common";
import { currentSeasonStartYear } from "./player-club";

/* ═══════════════════════════════════════════════════════════
   The rest of the team page's cards, each with every control it shows:

   team-season-trajectory  view (race / pace), club (pin a rival's line, as
                           tapping it does), game (select one match card by
                           gameweek)
   team-standings          view (full / form / near), club (expand a row)
   team-fixtures           venue (all / home / away), view (all / results /
                           upcoming), match (expand one fixture, by slug)
   team-squad              sort (apps / minutes / goals / assists)
   team-header             no filters
   team-formation          no filters: the latest match formation
   All take the season.
   ═══════════════════════════════════════════════════════════ */

interface Base {
  context: string[];
  team: { slug: string; name: string };
  season: { startYear: number };
  filters: Record<string, string | number | null>;
  options: Record<string, readonly (string | number)[]>;
  summary: { text: string };
  dataVersion: string;
}
const base = (t: LoadedTeam) => ({
  context: t.context,
  team: { slug: t.slug, name: t.team.name },
  season: { startYear: t.season.season_start_year },
});
const seasonsOf = (t: LoadedTeam) => t.seasons.map((s) => s.season_start_year);
const slugOf = (n: string) => n.replace(/ /g, "-");

/** "2nd on 35 points from 18 (W10 D5 L3), 3 behind leaders Arsenal" */
function placeLine(standings: StandingsRow[], teamId: string): string | null {
  const me = standings.find((r) => r.lens_team_id === teamId);
  if (!me) return null;
  const top = standings.find((r) => r.position === 1);
  const gap =
    me.position === 1
      ? (() => {
          const second = standings.find((r) => r.position === 2);
          return second ? `, ${me.points - second.points} clear of ${second.team_name}` : "";
        })()
      : top
        ? `, ${top.points - me.points} behind leaders ${top.team_name}`
        : "";
  return `${ordinal(me.position)} on ${me.points} points from ${me.played} (W${me.won} D${me.drawn} L${me.lost}, ${me.gd > 0 ? "+" : ""}${me.gd})${gap}`;
}

/* ── Season trajectory ── */
export const TRAJECTORY_VIEWS = ["race", "pace"] as const satisfies readonly ChartView[];
export interface TrajectoryData extends Base {
  props: Record<string, unknown> & { initial: { view: ChartView; pinned: string | null; sel: number | null } };
}
export async function loadTeamTrajectory(slug: string, p: { season?: string; view?: string; club?: string; game?: string }): Promise<VizResult<TrajectoryData>> {
  const l = await loadTeam(slug, p.season);
  if (!l.ok) return l;
  const t = l.data;
  const view = (p.view ?? "race") as ChartView;
  if (!TRAJECTORY_VIEWS.includes(view)) return bad("view", view, TRAJECTORY_VIEWS);
  const [points, race, matches, standings] = await Promise.all([
    getTeamPositionHistory(t.team.lens_team_id, t.scope),
    getLeagueRace(t.team.lens_team_id, t.scope),
    getTeamMatches(t.team.lens_team_id, t.scope),
    getLeagueStandings(t.scope.competitionCode),
  ]);
  if (points.length === 0) return { ok: false, status: 404, error: `${t.team.name} has no matches in ${t.seasonLabel}.` };
  const clubs = race.teams.filter((r) => r.series?.length).map((r) => ({ v: slugOf(r.normalized_name), id: r.lens_team_id }));
  const club = p.club ? clubs.find((c) => c.v === p.club) ?? null : null;
  if (p.club && !club) return bad("club", p.club, clubs.map((c) => c.v));
  const games = points.map((x) => String(x.gameweek));
  if (p.game && !games.includes(p.game)) return bad("game", p.game, games);
  const pt = p.game ? points.find((x) => String(x.gameweek) === p.game)! : points[points.length - 1];
  const upcoming = buildRows(matches, t.team.match_names ?? [t.team.name], []).filter((r) => !r.played).slice(0, 3);
  return {
    ok: true,
    data: {
      ...base(t),
      filters: { season: t.season.season_start_year, view, club: club?.v ?? null, game: p.game ?? null },
      options: { season: seasonsOf(t), view: TRAJECTORY_VIEWS, club: clubs.map((c) => c.v), game: games },
      summary: {
        text:
          `${t.context.join(", ")}: after game ${pt.gameweek}, ${ordinal(pt.position)} on ${pt.points} points (W${pt.won} D${pt.drawn} L${pt.lost}).` +
          ` ${p.game ? "That game" : "Latest"}: ${pt.result} ${pt.goals_for}-${pt.goals_against} ${pt.is_home ? "v" : "at"} ${pt.opponent}.` +
          (() => {
            const r = club ? race.teams.find((x) => x.lens_team_id === club.id) : null;
            return r ? ` Pinned: ${r.name}, ${ordinal(r.position)} on ${r.points} points.` : "";
          })(),
      },
      props: {
        points, race, upcoming, standings,
        teamName: t.team.name, teamColour: t.colour, teamMatchNames: t.team.match_names ?? [t.team.name],
        seasonLabel: t.seasonLabel, competitionName: t.competitionName,
        initial: { view, pinned: club?.id ?? null, sel: p.game ? Number(p.game) : null },
      },
      dataVersion: `${points.length}:${race.teams.length}`,
    },
  };
}


/** The league table is only kept for the season under way: a past season's
 *  table card would otherwise show this season's table under last season's
 *  name (the standings queries take no season). */
function pastTable(t: LoadedTeam): VizResult<never> | null {
  if (t.season.season_start_year >= currentSeasonStartYear()) return null;
  return {
    ok: false, status: 400, param: "season",
    error: `The league table is only kept for the season under way; ${poss(t.team.name)} ${t.seasonLabel} is a past season. For that season use team_season_trajectory (position and points after every game), team_fixtures or team_goal_timing.`,
  };
}

/* ── Standings ── */
export const STANDINGS_VIEWS = ["full", "form", "near"] as const satisfies readonly TableView[];
export interface StandingsData extends Base {
  props: Record<string, unknown> & { initial: { view: TableView; open: string | null } };
}
export async function loadTeamStandings(slug: string, p: { season?: string; view?: string; club?: string }): Promise<VizResult<StandingsData>> {
  const l = await loadTeam(slug, p.season);
  if (!l.ok) return l;
  const t = l.data;
  const past = pastTable(t);
  if (past) return past;
  const view = (p.view ?? "full") as TableView;
  if (!STANDINGS_VIEWS.includes(view)) return bad("view", view, STANDINGS_VIEWS);
  const [standings, formTable] = await Promise.all([getLeagueStandings(t.scope.competitionCode), getTeamFormTable(t.scope.competitionCode)]);
  if (standings.length === 0) return { ok: false, status: 404, error: "No table for this season." };
  const clubs = standings.map((r) => ({ v: nameSlug(r.team_name), id: r.lens_team_id, name: r.team_name }));
  const club = p.club ? clubs.find((c) => c.v === p.club) ?? null : null;
  if (p.club && !club) return bad("club", p.club, clubs.map((c) => c.v));
  const me = standings.find((r) => r.lens_team_id === t.team.lens_team_id);
  return {
    ok: true,
    data: {
      ...base(t),
      filters: { season: t.season.season_start_year, view, club: club?.v ?? null },
      options: { season: seasonsOf(t), view: STANDINGS_VIEWS, club: clubs.map((c) => c.v) },
      summary: { text: `${t.context.join(", ")}: ${t.team.name} ${placeLine(standings, t.team.lens_team_id) ?? "not in the table"}.${club ? ` Expanded: ${club.name}.` : ""}` },
      props: { standings, formTable, teamId: t.team.lens_team_id, teamName: t.team.name, seasonLabel: t.seasonLabel, competitionName: t.competitionName, initial: { view, open: club?.id ?? null } },
      dataVersion: `${standings.length}:${formTable.length}`,
    },
  };
}

/* ── Fixtures ── */
export const FIXTURE_VENUES = ["all", "home", "away"] as const satisfies readonly VenueFilter[];
export const FIXTURE_VIEWS = ["all", "results", "upcoming"] as const satisfies readonly ViewFilter[];
export interface FixturesData extends Base {
  props: Record<string, unknown> & { initial: { venue: VenueFilter; view: ViewFilter; open: string | null } };
}
export async function loadTeamFixtures(slug: string, p: { season?: string; venue?: string; view?: string; match?: string }): Promise<VizResult<FixturesData>> {
  const l = await loadTeam(slug, p.season);
  if (!l.ok) return l;
  const t = l.data;
  const venue = (p.venue ?? "all") as VenueFilter;
  if (!FIXTURE_VENUES.includes(venue)) return bad("venue", venue, FIXTURE_VENUES);
  const view = (p.view ?? "all") as ViewFilter;
  if (!FIXTURE_VIEWS.includes(view)) return bad("view", view, FIXTURE_VIEWS);
  const [matches, details, standings] = await Promise.all([
    getTeamMatches(t.team.lens_team_id, t.scope),
    getTeamFixtureDetails(t.team.lens_team_id, t.scope),
    getLeagueStandings(t.scope.competitionCode),
  ]);
  if (matches.length === 0) return { ok: false, status: 404, error: `${t.team.name} has no fixtures in ${t.seasonLabel}.` };
  const rows = buildRows(matches, t.team.match_names ?? [t.team.name], details)
    .filter((r) => (venue === "all" || (venue === "home") === r.isHome) && (view === "all" || (view === "results") === r.played));
  const ymd = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  const slugs = rows.map((r) => ({ v: matchSlug(r.homeTeam, r.awayTeam, ymd(r.date)), id: r.lensMatchId }));
  const m = p.match ? slugs.find((s) => s.v === p.match) ?? null : null;
  if (p.match && !m) return bad("match", p.match, slugs.map((s) => s.v));
  const played = rows.filter((r) => r.played);
  return {
    ok: true,
    data: {
      ...base(t),
      filters: { season: t.season.season_start_year, venue, view, match: m?.v ?? null },
      options: { season: seasonsOf(t), venue: FIXTURE_VENUES, view: FIXTURE_VIEWS, match: slugs.map((s) => s.v) },
      summary: { text: `${t.context.join(", ")}: ${rows.length} fixtures shown, ${played.filter((r) => r.result === "W").length}W ${played.filter((r) => r.result === "D").length}D ${played.filter((r) => r.result === "L").length}L.` },
      props: {
        matches, details, standings,
        teamName: t.team.name, teamMatchNames: t.team.match_names ?? [t.team.name],
        seasonLabel: t.seasonLabel, competitionName: t.competitionName,
        initial: { venue, view, open: m?.id ?? null },
      },
      dataVersion: `${matches.length}:${details.length}`,
    },
  };
}

/* ── Squad ── */
export const SQUAD_SORTS = ["apps", "minutes", "goals", "assists"] as const;
export interface SquadData extends Base {
  props: Record<string, unknown> & { initialSort: (typeof SQUAD_SORTS)[number] };
}
export async function loadTeamSquad(slug: string, p: { season?: string; sort?: string }): Promise<VizResult<SquadData>> {
  const l = await loadTeam(slug, p.season);
  if (!l.ok) return l;
  const t = l.data;
  const sort = (p.sort ?? "apps") as (typeof SQUAD_SORTS)[number];
  if (!SQUAD_SORTS.includes(sort)) return bad("sort", sort, SQUAD_SORTS);
  const players = await getTeamSquad(t.team.lens_team_id);
  if (players.length === 0) return { ok: false, status: 404, error: `${t.team.name} has no squad listed.` };
  return {
    ok: true,
    data: {
      ...base(t),
      filters: { season: t.season.season_start_year, sort },
      options: { season: seasonsOf(t), sort: SQUAD_SORTS },
      summary: { text: `${poss(t.team.name)} squad, ${players.length} players, by ${sort}.` },
      props: { players, teamColour: t.colour, initialSort: sort },
      dataVersion: `${players.length}`,
    },
  };
}

/* ── Header ── */
export interface TeamHeaderData extends Base {
  props: Record<string, unknown>;
}
export async function loadTeamHeader(slug: string, p: { season?: string }): Promise<VizResult<TeamHeaderData>> {
  const l = await loadTeam(slug, p.season);
  if (!l.ok) return l;
  const t = l.data;
  const past = pastTable(t);
  if (past) return past;
  const [standings, matches] = await Promise.all([getLeagueStandings(t.scope.competitionCode), getTeamMatches(t.team.lens_team_id, t.scope)]);
  return {
    ok: true,
    data: {
      ...base(t),
      filters: { season: t.season.season_start_year },
      options: { season: seasonsOf(t) },
      summary: { text: `${t.context.join(", ")}: ${placeLine(standings, t.team.lens_team_id) ?? "no league position yet"}.` },
      props: {
        team: t.team,
        standing: standings.find((s) => s.lens_team_id === t.team.lens_team_id),
        standings, matches, seasonLabel: t.seasonLabel, competitionName: t.competitionName,
      },
      dataVersion: `${standings.length}:${matches.length}`,
    },
  };
}

/* ── Formation ── */
export interface FormationData extends Base {
  props: Record<string, unknown>;
}
export async function loadTeamFormation(slug: string, p: { season?: string }): Promise<VizResult<FormationData>> {
  const l = await loadTeam(slug, p.season);
  if (!l.ok) return l;
  const t = l.data;
  const formation = await getTeamFormation(t.team.lens_team_id);
  if (!formation || formation.players.length === 0) return { ok: false, status: 404, error: `${t.team.name} has no recent lineup.` };
  return {
    ok: true,
    data: {
      ...base(t),
      filters: { season: t.season.season_start_year },
      options: { season: seasonsOf(t) },
      summary: { text: `${poss(t.team.name)} latest match formation: ${formation.formation}.` },
      props: { formation: formation.formation, players: formation.players, teamColour: t.colour },
      dataVersion: formation.players.map((x) => (x as { name?: string }).name ?? "").join("|"),
    },
  };
}
