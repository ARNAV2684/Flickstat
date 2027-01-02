import "server-only";

import { choosePlayerClub, onlyClub, type ClubOption } from "./player-club";
import {
  getGoalkeeperShotsFaced,
  getPlayerBySlug,
  getPlayerSeasons,
  getTeamsForBadges,
  resolvePlayerScope,
  type TeamBadgeInfo,
} from "@/lib/queries/player";
import { classifyZone } from "@/lib/utils/shot-map";
import { classifyPosition } from "@/lib/utils/position";
import { BIG_CHANCE_XG, ZONE_ORDER } from "@/lib/utils/shot-map-view";
import type { ShotFaced } from "@/types/player";
import { bad, matchSlug, type VizResult } from "./common";

/* ═══════════════════════════════════════════════════════════
   GOALKEEPER SAVE MAP. Every control the card shows
   (components/player/save-map-full.tsx, use-save-map-model.ts):

     season    the player page's season switcher
     filter    the chips: all, saved, conceded, big-chances (they dim the rest)
     match     all, or one of his matches by match slug
     zone      a zone row, pinned: six-yard-box ... outside-box (only zones
               shots came from)
     outcome   a legend entry, pinned: saved or conceded (only those he has)
     dot_size  the size toggle: xg or uniform
     shot      ONE shot he faced, by its shot id, picked with its detail

   saveOutcomeOf (a Goal is conceded, anything else saved) is the card's.
   ═══════════════════════════════════════════════════════════ */

const FILTER_BY_PARAM = { all: "ALL", saved: "SAVED", conceded: "CONCEDED", "big-chances": "BIG CHANCES" } as const;
export const SAVE_FILTERS = Object.keys(FILTER_BY_PARAM) as (keyof typeof FILTER_BY_PARAM)[];
export const SAVE_OUTCOMES = ["saved", "conceded"] as const;
export const SAVE_DOT_SIZES = ["xg", "uniform"] as const;
const slugOf = (z: string) => z.toLowerCase().replace(/[()]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const SAVE_ZONES = ZONE_ORDER.map(slugOf);
const ZONE_BY_SLUG = new Map(ZONE_ORDER.map((z) => [slugOf(z), z]));
const outcomeOf = (s: ShotFaced) => (s.result === "Goal" ? "conceded" : "saved");
const keyOf = (s: ShotFaced) => `${s.home_team}|${s.away_team}|${s.match_date}`;

export interface PlayerSaveMapData {
  player: { slug: string; name: string; team: string | null; position: string | null };
  season: { startYear: number; label: string; competition: string };
  clubNote: string | null;
  filters: Record<string, string | number | null>;
  options: { club: ClubOption[];
    season: { value: number; label: string }[];
    filter: string[];
    match: { value: string; label: string; date: string }[];
    zone: string[];
    outcome: string[];
    dot_size: readonly string[];
    shot: { shot: string; minute: string; shooter: string | null; outcome: string; xg: number; xgot: number | null; match: string }[];
  };
  summary: { faced: number; saves: number; conceded: number; savePct: number; xgFaced: number; bigChancesSaved: number; selected: string | null };
  props: {
    shotsFaced: ShotFaced[];
    playerName: string;
    teamColour: string | null;
    teamName: string | null;
    teams: TeamBadgeInfo[];
    competitionLabel: string;
    initial: { filter: (typeof FILTER_BY_PARAM)[keyof typeof FILTER_BY_PARAM]; match: string; zone: string | null; outcome: "saved" | "conceded" | null; uniformSize: boolean; shotId: string | null };
  };
  dataVersion: string;
}

export async function loadPlayerSaveMap(
  slug: string,
  params: { club?: string; season?: string; filter?: string; match?: string; zone?: string; outcome?: string; dot_size?: string; shot?: string },
): Promise<VizResult<PlayerSaveMapData>> {
  const identity = await getPlayerBySlug(slug);
  if (!identity) return { ok: false, status: 404, error: `No player with slug "${slug}". Use find_player / /v1/resolve to look one up.` };
  // A goalkeeper's card, as on the site (the player page only shows it for
  // keepers). For anyone else the shots "faced" are just his team's while he
  // was on the pitch, which would read as a save record he does not have.
  if (classifyPosition(identity.positions_ws, identity.position) !== "Goalkeeper") {
    return { ok: false, status: 400, param: "player", error: `The save map is a goalkeeper's card, and ${identity.name} is not a goalkeeper. Try player_shot_map or player_defensive_map.` };
  }
  const seasons = (await getPlayerSeasons(identity.lens_player_id)).filter((s) => s.has_events);
  if (params.season && !seasons.some((s) => String(s.season_start_year) === params.season)) {
    return bad("season", params.season, seasons.map((s) => String(s.season_start_year)));
  }
  const scope = resolvePlayerScope(seasons, params.season);
  const active = seasons.find((s) => s.season_start_year === scope?.seasonStartYear);
  if (!scope || !active) return { ok: false, status: 404, error: `${identity.name} has no event data yet.` };

  const filterParam = (params.filter ?? "all") as keyof typeof FILTER_BY_PARAM;
  if (!(filterParam in FILTER_BY_PARAM)) return bad("filter", filterParam, SAVE_FILTERS);
  const dotSize = params.dot_size ?? "xg";
  if (!SAVE_DOT_SIZES.includes(dotSize as (typeof SAVE_DOT_SIZES)[number])) return bad("dot_size", dotSize, SAVE_DOT_SIZES);

  const [shotsAllClubs, teams] = await Promise.all([getGoalkeeperShotsFaced(identity.lens_player_id, scope), getTeamsForBadges()]);
  /* One club per card (lib/viz/player-club.ts). */
  const clubPick = await choosePlayerClub(identity, scope, active.season_label, params.club);
  if (!clubPick.ok) return clubPick;
  const club = clubPick.data;
  const shots = onlyClub(shotsAllClubs, club);
  if (shots.length === 0) {
    return { ok: false, status: 404, error: `${identity.name} faced no shots on target${club.options.length > 1 ? ` for ${club.name}` : ""} in ${active.season_label} (the save map is a goalkeeper's card).` };
  }

  const byKey = new Map<string, { key: string; value: string; label: string; date: string }>();
  for (const s of shots) {
    const k = keyOf(s);
    if (!byKey.has(k)) byKey.set(k, { key: k, value: matchSlug(s.home_team, s.away_team, s.match_date), label: `${s.home_team} v ${s.away_team}`, date: s.match_date });
  }
  const matches = [...byKey.values()].sort((a, b) => b.date.localeCompare(a.date));
  const matchParam = params.match ?? "all";
  const chosen = matchParam === "all" ? null : matches.find((m) => m.value === matchParam) ?? null;
  if (matchParam !== "all" && !chosen) return bad("match", matchParam, ["all", ...matches.map((m) => m.value)]);
  const list = chosen ? shots.filter((s) => keyOf(s) === chosen.key) : shots;

  const liveZones = ZONE_ORDER.filter((z) => list.some((s) => classifyZone(s.x, s.y) === z)).map(slugOf);
  if (params.zone && !liveZones.includes(params.zone)) return bad("zone", params.zone, liveZones);
  const liveOutcomes = SAVE_OUTCOMES.filter((o) => list.some((s) => outcomeOf(s) === o));
  const outcome = (params.outcome ?? null) as "saved" | "conceded" | null;
  if (outcome !== null && !liveOutcomes.includes(outcome)) return bad("outcome", outcome, liveOutcomes);

  const listing = (s: ShotFaced) => ({
    shot: s.shot_id,
    minute: `${s.minute}'`,
    shooter: s.shooter_name,
    outcome: outcomeOf(s),
    xg: Math.round(Number(s.xg) * 100) / 100,
    xgot: s.xgot == null ? null : Math.round(s.xgot * 100) / 100,
    match: matchSlug(s.home_team, s.away_team, s.match_date),
  });
  const picked = params.shot ? list.find((s) => s.shot_id === params.shot) ?? null : null;
  if (params.shot && !picked) {
    return { ok: false, status: 400, param: "shot", error: shots.some((s) => s.shot_id === params.shot) ? "That shot is not in this view: check match." : "No shot with that id. /v1/options lists the shots he faced." };
  }

  const conceded = list.filter((s) => outcomeOf(s) === "conceded").length;
  const saves = list.length - conceded;
  return {
    ok: true,
    data: {
      player: { slug, name: identity.name, team: club.name || (active.team_name ?? identity.team_name ?? null), position: identity.position ?? null },
      season: { startYear: active.season_start_year, label: active.season_label, competition: active.competition_name },
      clubNote: club.note,
      filters: { club: club.slug || null, season: active.season_start_year, filter: filterParam, match: chosen?.value ?? "all", zone: params.zone ?? null, outcome, dot_size: dotSize, shot: picked?.shot_id ?? null },
      options: { club: club.options,
        season: seasons.map((s) => ({ value: s.season_start_year, label: s.season_label })),
        filter: SAVE_FILTERS,
        match: matches.map(({ value, label, date }) => ({ value, label, date })),
        zone: liveZones,
        outcome: [...liveOutcomes],
        dot_size: SAVE_DOT_SIZES,
        shot: list.map(listing),
      },
      summary: {
        faced: list.length,
        saves,
        conceded,
        savePct: list.length ? Math.round((saves / list.length) * 100) : 0,
        xgFaced: Math.round(list.reduce((n, s) => n + Number(s.xg), 0) * 100) / 100,
        bigChancesSaved: list.filter((s) => Number(s.xg) >= BIG_CHANCE_XG && outcomeOf(s) === "saved").length,
        selected: picked ? `${picked.shooter_name ?? "Unknown"} ${picked.minute}', ${outcomeOf(picked)}, ${Number(picked.xg).toFixed(2)} xG${picked.xgot != null ? `, ${picked.xgot.toFixed(2)} xGOT` : ""}` : null,
      },
      props: {
        shotsFaced: shots,
        playerName: identity.name,
        teamColour: club.colour ?? identity.colour_primary ?? null,
        teamName: club.name || (active.team_name ?? identity.team_name ?? null),
        teams,
        competitionLabel: `${active.season_label} · ${active.competition_name}`,
        initial: {
          filter: FILTER_BY_PARAM[filterParam],
          match: chosen?.key ?? "all",
          zone: params.zone ? ZONE_BY_SLUG.get(params.zone) ?? null : null,
          outcome,
          uniformSize: dotSize === "uniform",
          shotId: picked?.shot_id ?? null,
        },
      },
      dataVersion: `${shots.length}:${matches[0]?.date ?? "none"}`,
    },
  };
}
