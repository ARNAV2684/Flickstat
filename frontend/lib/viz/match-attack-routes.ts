import "server-only";

import { getMatchAttackRoutes, getMatchHeader } from "@/lib/queries/match";
import { getMatchColours, lightenIfVisible } from "@/lib/utils/match-colors";
import { displayTeamName, shortTeamName } from "@/lib/utils/team-name";
import type { MatchAttackRoutes, MatchProfile } from "@/types/match";
import { bad, type VizResult } from "./common";
import { loadMatch } from "./match-common";

/* ═══════════════════════════════════════════════════════════
   HOW THEY ATTACKED (match attack routes). Every control the card shows
   (components/match/match-attack-routes.tsx):

     metric  the metric chips: attacks, shots, xg
     side    which side: the phone layout's tabs; on the wide card both
             sides show, and side is the one a route spotlight applies to
     route   a route spotlighted, as tapping it does: left, centre, right,
             won-high (the ball won in the final third)

   The card's "i" opens an explainer, not a filter, so it is not a
   parameter. Data: get_match_attack_routes (0165).
   ═══════════════════════════════════════════════════════════ */

export const ATTACK_METRICS = ["attacks", "shots", "xg"] as const;
const ROUTE_BY_PARAM = { left: "left", centre: "centre", right: "right", "won-high": "won_high" } as const;
export const ATTACK_ROUTES = Object.keys(ROUTE_BY_PARAM) as (keyof typeof ROUTE_BY_PARAM)[];
type Route = (typeof ROUTE_BY_PARAM)[keyof typeof ROUTE_BY_PARAM];
type Metric = (typeof ATTACK_METRICS)[number];

interface SideInfo {
  name: string;
  short: string;
  badge: string | null;
  colour: string;
}

/** The match page's sideInfo: display names, clash-resolved colours. */
export function matchSides(match: MatchProfile): { home: SideInfo; away: SideInfo } {
  const { homeColor, awayColor } = getMatchColours(
    { primary: match.home_colour, secondary: match.home_colour_secondary },
    { primary: match.away_colour, secondary: match.away_colour_secondary },
  );
  return {
    home: { name: displayTeamName(match.home_team), short: shortTeamName(match.home_team), badge: match.home_badge_url, colour: lightenIfVisible(homeColor) },
    away: { name: displayTeamName(match.away_team), short: shortTeamName(match.away_team), badge: match.away_badge_url, colour: lightenIfVisible(awayColor) },
  };
}

export interface AttackRoutesData {
  context: string[];
  match: { slug: string };
  filters: { metric: Metric; side: "home" | "away"; route: string | null };
  options: { metric: readonly string[]; side: string[]; route: string[] };
  summary: {
    side: string;
    byRoute: Record<string, { attacks: number; byPass: number; byCarry: number; shots: number; xg: number }>;
    setPieces: { shots: number; xg: number };
    spotlight: string | null;
  };
  props: {
    routes: MatchAttackRoutes;
    home: SideInfo;
    away: SideInfo;
    score: { home: number; away: number };
    matchweek: number | null;
    initial: { metric: Metric; tab: "home" | "away"; spot: { side: "home" | "away"; route: Route } | null };
  };
  dataVersion: string;
}

export async function loadMatchAttackRoutes(
  slug: string,
  params: { metric?: string; side?: string; route?: string },
): Promise<VizResult<AttackRoutesData>> {
  const loaded = await loadMatch(slug);
  if (!loaded.ok) return loaded;
  const { match, context } = loaded.data;

  const metric = (params.metric ?? "attacks") as Metric;
  if (!ATTACK_METRICS.includes(metric)) return bad("metric", metric, ATTACK_METRICS);
  const side = (params.side ?? "home") as "home" | "away";
  if (side !== "home" && side !== "away") return bad("side", params.side!, ["home", "away"]);
  const routeParam = params.route ?? null;
  if (routeParam !== null && !(routeParam in ROUTE_BY_PARAM)) return bad("route", routeParam, ATTACK_ROUTES);

  const [routes, header] = await Promise.all([getMatchAttackRoutes(match.lens_match_id), getMatchHeader(match.lens_match_id)]);
  if (!routes?.home || !routes?.away) return { ok: false, status: 404, error: "This match has no attack routes yet." };

  const d = routes[side]!;
  const byRoute: AttackRoutesData["summary"]["byRoute"] = {};
  for (const [p, k] of Object.entries(ROUTE_BY_PARAM)) {
    const r = d.routes[k];
    byRoute[p] = { attacks: r?.attacks ?? 0, byPass: r?.by_pass ?? 0, byCarry: r?.by_carry ?? 0, shots: r?.shots ?? 0, xg: Math.round((r?.xg ?? 0) * 100) / 100 };
  }
  const sides = matchSides(match);

  return {
    ok: true,
    data: {
      context,
      match: { slug: loaded.data.slug },
      filters: { metric, side, route: routeParam },
      options: { metric: ATTACK_METRICS, side: ["home", "away"], route: ATTACK_ROUTES },
      summary: {
        side: side === "home" ? match.home_team : match.away_team,
        byRoute,
        setPieces: { shots: d.set_pieces.shots, xg: Math.round(d.set_pieces.xg * 100) / 100 },
        spotlight: routeParam,
      },
      props: {
        routes,
        home: sides.home,
        away: sides.away,
        score: { home: match.home_score ?? 0, away: match.away_score ?? 0 },
        matchweek: header?.matchweek ?? null,
        initial: { metric, tab: side, spot: routeParam ? { side, route: ROUTE_BY_PARAM[routeParam as keyof typeof ROUTE_BY_PARAM] } : null },
      },
      dataVersion: [routes.home, routes.away]
        .map((x) => Object.values(x!.routes).reduce((n, r) => `${n}${r?.attacks ?? 0}.${r?.shots ?? 0}.${(r?.xg ?? 0).toFixed(2)},`, ""))
        .join("|") + `|${routes.home.season_matches}`,
    },
  };
}
