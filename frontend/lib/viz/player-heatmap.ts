import "server-only";

import {
  getPlayerBySlug,
  getPlayerSeasons,
  getPlayerTouchEvents,
  getTeamsForBadges,
  resolvePlayerScope,
  type TeamBadgeInfo,
} from "@/lib/queries/player";
import { classifyPosition } from "@/lib/utils/position";
import { computeStats, eventToFilter, isLikelyCornerKick } from "@/components/player/touch-heatmap-logic";
import type { HeatmapFilter, TouchEvent } from "@/types/player";
import { bad, matchSlug, type VizResult } from "./common";

/* ═══════════════════════════════════════════════════════════
   PLAYER HEATMAP: the first card the viz API serves.

   The parameters are the card's own controls, with the card's own values
   (rule 1 of docs/VIZ_API_MCP_PLAN.md: nothing the site does not offer):

     season  the player page's season switcher (start year, e.g. 2026)
     filter  the category chips: all, pass, carry, shot, dribble, defensive
     match   the match chips: "all" or one of his matches, by match slug
     zone    a click on one of the 18 zones, by name (central-opp-half)
     zone_action  the action chips inside an open zone (phone layout):
             pass, carry, shot, dribble, defensive or other, among the
             actions that zone actually holds

   Values that depend on the data (his seasons, his matches) are checked
   against the data, so a request can never ask for a chip the card would
   not show.
   ═══════════════════════════════════════════════════════════ */

export const HEATMAP_FILTERS = ["all", "pass", "carry", "shot", "dribble", "defensive"] as const;

/** Zone names in the card's own words (use-heatmap-model.ts COL_NAMES /
 *  ROW_NAMES), slugged. Index = row * 6 + col, the model's cell index. */
const ROWS = ["left", "central", "right"] as const;
const COLS = ["own-box", "def-third", "own-half", "opp-half", "att-third", "opp-box"] as const;
export const HEATMAP_ZONES: string[] = ROWS.flatMap((r) => COLS.map((c) => `${r}-${c}`));

export interface PlayerHeatmapParams {
  season?: string;
  filter?: string;
  match?: string;
  zone?: string;
  zone_action?: string;
}

/** The zone rail's action chips: the category chips plus "other". */
export const HEATMAP_ZONE_ACTIONS = ["pass", "carry", "shot", "dribble", "defensive", "other"] as const;
type ZoneAction = (typeof HEATMAP_ZONE_ACTIONS)[number];

export interface PlayerHeatmapData {
  player: {
    slug: string;
    name: string;
    team: string | null;
    position: string | null;
    photoUrl: string | null;
  };
  season: { startYear: number; label: string; competition: string; competitionCode: string };
  /** What the card is opened with, in the API's vocabulary. */
  filters: { season: number; filter: HeatmapFilter; match: string; zone: string | null; zone_action: string | null };
  /** Every value each filter accepts for THIS player. */
  options: {
    season: { value: number; label: string; competition: string }[];
    filter: readonly string[];
    match: { value: string; label: string; date: string }[];
    zone: string[];
    /** Present only when a zone is open: the actions that zone holds. */
    zone_action: string[];
  };
  /** The card's own stat strip, so a caller can talk about the image. */
  summary: { touches: number; mainZone: string; attackingHalfPct: number; matches: number };
  /** Props for <HeatmapZones>. */
  props: {
    touchEvents: TouchEvent[];
    playerName: string;
    isGoalkeeper: boolean;
    teamName: string | null;
    teams: TeamBadgeInfo[];
    competitionLabel: string;
    initial: { filter: HeatmapFilter; match: string; zone: number | null; act: ZoneAction | null };
  };
  /** Changes whenever the data behind the card does; part of the render cache key. */
  dataVersion: string;
}

export async function loadPlayerHeatmap(
  slug: string,
  params: PlayerHeatmapParams,
): Promise<VizResult<PlayerHeatmapData>> {
  const identity = await getPlayerBySlug(slug);
  if (!identity) {
    return { ok: false, status: 404, error: `No player with slug "${slug}". Use find_player / /v1/resolve to look one up.` };
  }

  const seasons = (await getPlayerSeasons(identity.lens_player_id)).filter((s) => s.has_events);
  const seasonOptions = seasons.map((s) => ({
    value: s.season_start_year,
    label: s.season_label,
    competition: s.competition_name,
  }));
  if (params.season && !seasons.some((s) => String(s.season_start_year) === params.season)) {
    return bad("season", params.season, seasonOptions.map((s) => String(s.value)));
  }
  const scope = resolvePlayerScope(seasons, params.season);
  const active = seasons.find((s) => s.season_start_year === scope?.seasonStartYear);
  if (!scope || !active) {
    return { ok: false, status: 404, error: `${identity.name} has no event data yet.` };
  }

  const filter = (params.filter ?? "all") as HeatmapFilter;
  if (!HEATMAP_FILTERS.includes(filter)) return bad("filter", params.filter!, HEATMAP_FILTERS);

  const [touchEvents, teams] = await Promise.all([
    getPlayerTouchEvents(identity.lens_player_id, scope),
    getTeamsForBadges(),
  ]);

  /* His matches, newest first, the order the card's chips use. */
  const byKey = new Map<string, { value: string; label: string; date: string; key: string }>();
  for (const t of touchEvents) {
    if (!t.home_team || !t.away_team || !t.match_date) continue;
    const key = `${t.home_team}|${t.away_team}|${t.match_date}`;
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        value: matchSlug(t.home_team, t.away_team, t.match_date),
        label: `${t.home_team} v ${t.away_team}`,
        date: t.match_date,
      });
    }
  }
  const matches = [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date));

  const matchParam = params.match ?? "all";
  const chosenMatch = matchParam === "all" ? null : matches.find((m) => m.value === matchParam);
  if (matchParam !== "all" && !chosenMatch) {
    return bad("match", matchParam, ["all", ...matches.map((m) => m.value)]);
  }

  const zoneParam = params.zone ?? null;
  const zoneIdx = zoneParam === null ? null : HEATMAP_ZONES.indexOf(zoneParam);
  if (zoneIdx === -1) return bad("zone", zoneParam!, HEATMAP_ZONES);

  /* The stat strip, counted exactly as the card counts it: match first,
   * then corners out, then the category (use-heatmap-model.ts). */
  const isGoalkeeper = classifyPosition(identity.positions_ws, identity.position) === "Goalkeeper";
  const base = touchEvents.filter(
    (t) =>
      (!chosenMatch || `${t.home_team}|${t.away_team}|${t.match_date}` === chosenMatch.key) &&
      !isLikelyCornerKick(t),
  );
  const stats = computeStats(base, filter, isGoalkeeper);

  /* The open zone's action chips, as the card builds them: the zone's
   * touches under the current filter, by category. */
  const category = (t: TouchEvent): ZoneAction => {
    const f = eventToFilter(t.event_type);
    return f === "all" ? "other" : f;
  };
  const cellOf = (t: TouchEvent) => {
    const col = Math.min(5, Math.max(0, Math.floor((t.x / 100) * 6)));
    const row = Math.min(2, Math.max(0, Math.floor(((100 - t.y) / 100) * 3)));
    return row * 6 + col;
  };
  const zoneActions =
    zoneIdx === null
      ? []
      : HEATMAP_ZONE_ACTIONS.filter((a) =>
          base.some((t) => cellOf(t) === zoneIdx && (filter === "all" || category(t) === filter) && category(t) === a),
        );
  const actParam = params.zone_action ?? null;
  if (actParam !== null) {
    if (zoneIdx === null) {
      return { ok: false, status: 400, error: "zone_action needs a zone: it is a chip inside an open zone.", param: "zone_action" };
    }
    if (!zoneActions.includes(actParam as ZoneAction)) return bad("zone_action", actParam, zoneActions);
  }

  const competitionLabel = `${active.season_label} · ${active.competition_name}`;
  const latest = matches[0]?.date ?? "none";

  return {
    ok: true,
    data: {
      player: {
        slug,
        name: identity.name,
        team: active.team_name ?? identity.team_name ?? null,
        position: identity.position ?? null,
        photoUrl: identity.photo_url ?? null,
      },
      season: {
        startYear: active.season_start_year,
        label: active.season_label,
        competition: active.competition_name,
        competitionCode: active.competition_code,
      },
      filters: {
        season: active.season_start_year,
        filter,
        match: chosenMatch?.value ?? "all",
        zone: zoneParam,
        zone_action: actParam,
      },
      options: { season: seasonOptions, filter: HEATMAP_FILTERS, match: matches.map(({ value, label, date }) => ({ value, label, date })), zone: HEATMAP_ZONES, zone_action: zoneActions },
      summary: {
        touches: stats.total,
        mainZone: stats.total ? stats.mainZone : "none",
        attackingHalfPct: stats.attPct,
        matches: chosenMatch ? 1 : matches.length,
      },
      props: {
        touchEvents,
        playerName: identity.name,
        isGoalkeeper,
        teamName: active.team_name ?? identity.team_name ?? null,
        teams,
        competitionLabel,
        initial: { filter, match: chosenMatch?.key ?? "all", zone: zoneIdx, act: actParam as ZoneAction | null },
      },
      dataVersion: `${touchEvents.length}:${latest}`,
    },
  };
}
