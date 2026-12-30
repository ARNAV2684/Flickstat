import "server-only";

import { getMatchShots } from "@/lib/queries/match";
import { getMatchColours } from "@/lib/utils/match-colors";
import { kindOf, type Kind } from "@/components/match/shot-map-encoding";
import type { MatchLineupPlayer, MatchShot } from "@/types/match";
import { bad, type VizResult } from "./common";
import { loadMatch } from "./match-common";

/* ═══════════════════════════════════════════════════════════
   MATCH SHOT MAP. Every control the card shows
   (components/match/shot-map.tsx):

     team      the team chips: all, home, away
     outcome   a legend entry, pinned: goal, own-goal, saved, missed (only
               those that team has, as the legend drops empty ones)
     dot_size  the size toggle: xg or uniform
     shot      ONE shot by its shot id, picked with its detail; it must be
               among the shots shown under team and outcome

   Shots come from club_shots (Understat, or BSD while Understat has no
   shots for the match), the same ids the player shot map uses.
   ═══════════════════════════════════════════════════════════ */

const KIND_BY_PARAM = { goal: "goal", "own-goal": "own", saved: "on", missed: "off" } as const satisfies Record<string, Kind>;
type OutcomeParam = keyof typeof KIND_BY_PARAM;
const PARAM_BY_KIND = Object.fromEntries(Object.entries(KIND_BY_PARAM).map(([k, v]) => [v, k])) as Record<Kind, OutcomeParam>;
export const MATCH_SHOT_OUTCOMES = Object.keys(KIND_BY_PARAM) as OutcomeParam[];
export const MATCH_SHOT_TEAMS = ["all", "home", "away"] as const;
export const MATCH_SHOT_DOT_SIZES = ["xg", "uniform"] as const;

export interface MatchShotListing {
  shot: string;
  minute: string;
  team: string;
  player: string | null;
  outcome: OutcomeParam;
  xg: number;
  situation: string;
}

export interface MatchShotMapData {
  context: string[];
  match: { slug: string };
  filters: { team: string; outcome: string | null; dot_size: string; shot: string | null };
  options: { team: readonly string[]; outcome: string[]; dot_size: readonly string[]; shot: MatchShotListing[] };
  summary: {
    home: { team: string; shots: number; onTarget: number; xg: number };
    away: { team: string; shots: number; onTarget: number; xg: number };
    selected: MatchShotListing | null;
  };
  props: {
    shots: MatchShot[];
    homeTeam: string;
    awayTeam: string;
    homeColour: string;
    awayColour: string;
    lineups: MatchLineupPlayer[] | null;
    initial: { team: "all" | "h" | "a"; kind: Kind | null; shotId: string | null; uniformSize: boolean };
  };
  dataVersion: string;
}

export async function loadMatchShotMap(
  slug: string,
  params: { team?: string; outcome?: string; dot_size?: string; shot?: string },
): Promise<VizResult<MatchShotMapData>> {
  const loaded = await loadMatch(slug);
  if (!loaded.ok) return loaded;
  const { match, context } = loaded.data;
  if (!match.ws_match_id) return { ok: false, status: 404, error: "This match has no shot data." };

  const teamParam = (params.team ?? "all") as (typeof MATCH_SHOT_TEAMS)[number];
  if (!MATCH_SHOT_TEAMS.includes(teamParam)) return bad("team", teamParam, MATCH_SHOT_TEAMS);
  const dotSize = params.dot_size ?? "xg";
  if (!MATCH_SHOT_DOT_SIZES.includes(dotSize as (typeof MATCH_SHOT_DOT_SIZES)[number])) return bad("dot_size", dotSize, MATCH_SHOT_DOT_SIZES);

  const shots = await getMatchShots(match.ws_match_id);
  if (shots.length === 0) return { ok: false, status: 404, error: "This match has no shots yet." };

  const side = teamParam === "home" ? "h" : teamParam === "away" ? "a" : "all";
  const teamShots = side === "all" ? shots : shots.filter((s) => s.side === side);
  // The legend's entries, in the card's order, dropping empty ones.
  const liveOutcomes = (["goal", "own", "on", "off"] as Kind[]).filter((k) => teamShots.some((s) => kindOf(s) === k)).map((k) => PARAM_BY_KIND[k]);
  const outcomeParam = (params.outcome ?? null) as OutcomeParam | null;
  if (outcomeParam !== null && !liveOutcomes.includes(outcomeParam)) return bad("outcome", outcomeParam, liveOutcomes);
  const kind = outcomeParam ? KIND_BY_PARAM[outcomeParam] : null;
  const visible = kind ? teamShots.filter((s) => kindOf(s) === kind) : teamShots;

  const teamOf = (s: MatchShot) => (s.side === "h" ? match.home_team : match.away_team);
  const listingOf = (s: MatchShot): MatchShotListing => ({
    shot: s.shot_id ?? "",
    minute: `${s.minute}'`,
    team: teamOf(s),
    player: s.player_name ?? null,
    outcome: PARAM_BY_KIND[kindOf(s)],
    xg: Math.round(Number(s.xg) * 100) / 100,
    situation: s.situation,
  });

  const shotParam = params.shot ?? null;
  const picked = shotParam ? visible.find((s) => s.shot_id === shotParam) ?? null : null;
  if (shotParam && !picked) {
    return {
      ok: false,
      status: 400,
      param: "shot",
      error: shots.some((s) => s.shot_id === shotParam)
        ? "That shot is not shown under this team and outcome."
        : "No shot with that id in this match. /v1/options lists its shots.",
    };
  }

  /* The card's per-team totals: an own goal is not a shot its taker's side took. */
  const totals = (sd: "h" | "a") => {
    const own = shots.filter((s) => s.side === sd && kindOf(s) !== "own");
    return {
      team: sd === "h" ? match.home_team : match.away_team,
      shots: own.length,
      onTarget: own.filter((s) => ["goal", "on"].includes(kindOf(s))).length,
      xg: Math.round(own.reduce((a, s) => a + Math.max(0, Number(s.xg) || 0), 0) * 100) / 100,
    };
  };

  const { homeColor, awayColor } = getMatchColours(
    { primary: match.home_colour, secondary: match.home_colour_secondary },
    { primary: match.away_colour, secondary: match.away_colour_secondary },
  );

  return {
    ok: true,
    data: {
      context,
      match: { slug: loaded.data.slug },
      filters: { team: teamParam, outcome: outcomeParam, dot_size: dotSize, shot: picked?.shot_id ?? null },
      options: { team: MATCH_SHOT_TEAMS, outcome: liveOutcomes, dot_size: MATCH_SHOT_DOT_SIZES, shot: visible.map(listingOf) },
      summary: { home: totals("h"), away: totals("a"), selected: picked ? listingOf(picked) : null },
      props: {
        shots,
        homeTeam: match.home_team,
        awayTeam: match.away_team,
        // As the match page: the clash-resolved colours (vizHomeColour).
        homeColour: homeColor,
        awayColour: awayColor,
        lineups: match.lineups,
        initial: { team: side, kind, shotId: picked?.shot_id ?? null, uniformSize: dotSize === "uniform" },
      },
      dataVersion: `${shots.length}:${shots.filter((s) => s.source === "bsd").length}:${shots.map((s) => s.shot_id).join("").length}`,
    },
  };
}
