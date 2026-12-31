import "server-only";

import { choosePlayerClub, onlyClub, type ClubOption } from "./player-club";
import {
  getPlayerBySlug,
  getPlayerSeasons,
  getPlayerShots,
  getTeamsForBadges,
  resolvePlayerScope,
  type TeamBadgeInfo,
} from "@/lib/queries/player";
import { classifyZone } from "@/lib/utils/shot-map";
import { ZONE_ORDER, outcomeOf, type Outcome, type ShotFilter } from "@/lib/utils/shot-map-view";
import type { Shot } from "@/types/feed";
import { bad, matchSlug, type VizResult } from "./common";

/* ═══════════════════════════════════════════════════════════
   PLAYER SHOT MAP. Every control the card shows:

     season    the player page's season switcher
     filter    the chips: all, goals, on-target, big-chances (they dim the
               other shots, as on the card)
     match     all, or one of his matches by match slug
     zone      a zone row, pinned as a tap on it does: six-yard-box,
               box-central, box-left, box-right, edge-of-box, outside-box
               (only zones he shot from)
     outcome   a legend entry, pinned: goal, saved, post, missed (only
               those he has)
     dot_size  the card's size toggle: xg (dots sized by xG) or uniform
     shot      ONE shot, by its provider shot id: picked, with its detail

   Shots come from club_shots: Understat's, or BSD's while Understat has no
   shots for a match. A BSD shot id stops resolving once Understat delivers
   that match; the error says to list the shots again.
   ═══════════════════════════════════════════════════════════ */

const FILTER_BY_PARAM = {
  all: "ALL",
  goals: "GOALS",
  "on-target": "ON TARGET",
  "big-chances": "BIG CHANCES",
} as const satisfies Record<string, ShotFilter>;
export const SHOT_FILTERS = Object.keys(FILTER_BY_PARAM) as (keyof typeof FILTER_BY_PARAM)[];

const slugOf = (zone: string) => zone.toLowerCase().replace(/[()]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const SHOT_ZONES = ZONE_ORDER.map(slugOf);
const ZONE_BY_SLUG = new Map(ZONE_ORDER.map((z) => [slugOf(z), z]));

/** Legend entries, in the card's order. Own goals never reach a player's
 *  shot map (get_player_shots leaves them out). */
const OUTCOMES: Outcome[] = ["goal", "saved", "post", "missed"];
export const SHOT_OUTCOMES = OUTCOMES;
export const SHOT_DOT_SIZES = ["xg", "uniform"] as const;

const keyOf = (s: Shot) => `${s.home_team}|${s.away_team}|${s.match_date}`;

export interface ShotListing {
  shot: string;
  minute: string;
  outcome: Outcome;
  xg: number;
  situation: string;
  shot_type: string;
  zone: string;
  match: string;
  source: string | null;
}

export interface PlayerShotMapData {
  player: { slug: string; name: string; team: string | null; position: string | null };
  season: { startYear: number; label: string; competition: string; competitionCode: string };
  clubNote: string | null;
  filters: { club: string | null; season: number; filter: string; match: string; zone: string | null; outcome: string | null; dot_size: string; shot: string | null };
  options: { club: ClubOption[];
    season: { value: number; label: string; competition: string }[];
    filter: string[];
    match: { value: string; label: string; date: string }[];
    zone: string[];
    outcome: string[];
    dot_size: readonly string[];
    /** Every shot in view (a season of shots is short enough to list). */
    shot: ShotListing[];
  };
  summary: { shots: number; goals: number; onTarget: number; xg: number; conversionPct: number; selected: ShotListing | null };
  props: {
    shots: Shot[];
    playerName: string;
    teamColour: string | null;
    teamName: string | null;
    teams: TeamBadgeInfo[];
    competitionLabel: string;
    initial: { filter: ShotFilter; match: string; zone: string | null; outcome: Outcome | null; uniformSize: boolean; shotId: string | null };
  };
  dataVersion: string;
}

export interface PlayerShotMapParams {
  /** One club: a club slug he played for that season (default: his current club). */
  club?: string;
  season?: string;
  filter?: string;
  match?: string;
  zone?: string;
  outcome?: string;
  dot_size?: string;
  shot?: string;
}

export async function loadPlayerShotMap(slug: string, params: PlayerShotMapParams): Promise<VizResult<PlayerShotMapData>> {
  const identity = await getPlayerBySlug(slug);
  if (!identity) {
    return { ok: false, status: 404, error: `No player with slug "${slug}". Use find_player / /v1/resolve to look one up.` };
  }

  const seasons = (await getPlayerSeasons(identity.lens_player_id)).filter((s) => s.has_events);
  const seasonOptions = seasons.map((s) => ({ value: s.season_start_year, label: s.season_label, competition: s.competition_name }));
  if (params.season && !seasons.some((s) => String(s.season_start_year) === params.season)) {
    return bad("season", params.season, seasonOptions.map((s) => String(s.value)));
  }
  const scope = resolvePlayerScope(seasons, params.season);
  const active = seasons.find((s) => s.season_start_year === scope?.seasonStartYear);
  if (!scope || !active) return { ok: false, status: 404, error: `${identity.name} has no event data yet.` };

  const filterParam = (params.filter ?? "all") as keyof typeof FILTER_BY_PARAM;
  if (!(filterParam in FILTER_BY_PARAM)) return bad("filter", filterParam, SHOT_FILTERS);
  const dotSize = params.dot_size ?? "xg";
  if (!SHOT_DOT_SIZES.includes(dotSize as (typeof SHOT_DOT_SIZES)[number])) return bad("dot_size", dotSize, SHOT_DOT_SIZES);

  const [shotsAllClubs, teams] = await Promise.all([getPlayerShots(identity.lens_player_id, scope), getTeamsForBadges()]);
  /* One club per card (lib/viz/player-club.ts). */
  const clubPick = await choosePlayerClub(identity, scope, active.season_label, params.club);
  if (!clubPick.ok) return clubPick;
  const club = clubPick.data;
  const shots = onlyClub(shotsAllClubs, club);
  if (shots.length === 0) return { ok: false, status: 404, error: `${identity.name} has no shots${club.options.length > 1 ? ` for ${club.name}` : ""} in ${active.season_label}.` };

  const byKey = new Map<string, { key: string; value: string; label: string; date: string }>();
  for (const s of shots) {
    const key = keyOf(s);
    if (!byKey.has(key)) byKey.set(key, { key, value: matchSlug(s.home_team, s.away_team, s.match_date), label: `${s.home_team} v ${s.away_team}`, date: s.match_date });
  }
  const matches = [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date));
  const matchParam = params.match ?? "all";
  const chosenMatch = matchParam === "all" ? null : matches.find((m) => m.value === matchParam) ?? null;
  if (matchParam !== "all" && !chosenMatch) return bad("match", matchParam, ["all", ...matches.map((m) => m.value)]);

  const list = chosenMatch ? shots.filter((s) => keyOf(s) === chosenMatch.key) : shots;

  /* Zone rows and legend entries exist only where he has shots. */
  const liveZones = ZONE_ORDER.filter((z) => list.some((s) => classifyZone(s.x, s.y) === z)).map(slugOf);
  const zoneParam = params.zone ?? null;
  if (zoneParam !== null && !liveZones.includes(zoneParam)) return bad("zone", zoneParam, liveZones);
  const liveOutcomes = OUTCOMES.filter((o) => list.some((s) => outcomeOf(s) === o));
  const outcomeParam = (params.outcome ?? null) as Outcome | null;
  if (outcomeParam !== null && !liveOutcomes.includes(outcomeParam)) return bad("outcome", outcomeParam, liveOutcomes);

  const listingOf = (s: Shot): ShotListing => ({
    shot: s.understat_shot_id ?? "",
    minute: `${s.minute}'`,
    outcome: outcomeOf(s),
    xg: Math.round(Number(s.xg) * 100) / 100,
    situation: s.situation,
    shot_type: s.shot_type,
    zone: slugOf(classifyZone(s.x, s.y)),
    match: matchSlug(s.home_team, s.away_team, s.match_date),
    source: s.source ?? null,
  });

  const shotParam = params.shot ?? null;
  const picked = shotParam ? list.find((s) => s.understat_shot_id === shotParam) ?? null : null;
  if (shotParam && !picked) {
    return {
      ok: false,
      status: 400,
      param: "shot",
      error: shots.some((s) => s.understat_shot_id === shotParam)
        ? "That shot is not in this view: check match."
        : "No shot with that id (a fallback BSD shot is replaced once Understat has the match). List his shots with /v1/options.",
    };
  }

  const goals = list.filter((s) => outcomeOf(s) === "goal").length;
  const onTarget = list.filter((s) => ["goal", "saved"].includes(outcomeOf(s))).length;
  const xg = list.reduce((a, s) => a + Number(s.xg), 0);

  return {
    ok: true,
    data: {
      player: { slug, name: identity.name, team: club.name || (active.team_name ?? identity.team_name ?? null), position: identity.position ?? null },
      season: { startYear: active.season_start_year, label: active.season_label, competition: active.competition_name, competitionCode: active.competition_code },
      clubNote: club.note,
      filters: { club: club.slug || null, season: active.season_start_year, filter: filterParam, match: chosenMatch?.value ?? "all", zone: zoneParam, outcome: outcomeParam, dot_size: dotSize, shot: picked?.understat_shot_id ?? null },
      options: { club: club.options,
        season: seasonOptions,
        filter: SHOT_FILTERS,
        match: matches.map(({ value, label, date }) => ({ value, label, date })),
        zone: liveZones,
        outcome: liveOutcomes,
        dot_size: SHOT_DOT_SIZES,
        shot: list.map(listingOf),
      },
      summary: {
        shots: list.length,
        goals,
        onTarget,
        xg: Math.round(xg * 100) / 100,
        conversionPct: list.length ? Math.round((goals / list.length) * 100) : 0,
        selected: picked ? listingOf(picked) : null,
      },
      props: {
        shots,
        playerName: identity.name,
        teamColour: club.colour ?? identity.colour_primary ?? null,
        teamName: club.name || (active.team_name ?? identity.team_name ?? null),
        teams,
        competitionLabel: `${active.season_label} · ${active.competition_name}`,
        initial: {
          filter: FILTER_BY_PARAM[filterParam],
          match: chosenMatch?.key ?? "all",
          zone: zoneParam ? ZONE_BY_SLUG.get(zoneParam) ?? null : null,
          outcome: outcomeParam,
          uniformSize: dotSize === "uniform",
          shotId: picked?.understat_shot_id ?? null,
        },
      },
      dataVersion: `${shots.length}:${matches[0]?.date ?? "none"}:${shots.filter((s) => s.source === "bsd").length}`,
    },
  };
}

