import "server-only";

import { getMatchHeader, getMatchZoneControl } from "@/lib/queries/match";
import { stripPosition } from "@/lib/utils/match-minute";
import type { MatchZoneControl, ZoneCell } from "@/types/match";
import { bad, type VizResult } from "./common";
import { matchSides } from "./match-attack-routes";
import { loadMatch } from "./match-common";

/* ═══════════════════════════════════════════════════════════
   ZONE DOMINANCE. Every control the card shows
   (components/match/match-zone-dominance.tsx):

     view    the view tabs: control (who had the ball), regains (where
             they won it back), home / away (that side's own touches)
     filter  the time chips: all, h1, h2, and the game states level,
             home-ahead, away-ahead, each offered only when that state
             lasted at least a minute, as the card shows them
     zone    one of the nine zones, spotlighted as tapping it does:
             <third>-<lane> in the HOME side's direction of play
             (defensive / middle / attacking, left / centre / right)

   inFilter and stateMinutes mirror the card's (a client module), so the
   chips and counts match it.
   ═══════════════════════════════════════════════════════════ */

export const ZONE_VIEWS = ["control", "regains", "home", "away"] as const;
const FILTER_BY_PARAM = { all: "all", h1: "h1", h2: "h2", level: "level", "home-ahead": "home_ahead", "away-ahead": "away_ahead" } as const;
type Filter = (typeof FILTER_BY_PARAM)[keyof typeof FILTER_BY_PARAM];
export const ZONE_FILTERS = Object.keys(FILTER_BY_PARAM) as (keyof typeof FILTER_BY_PARAM)[];
const THIRDS = ["defensive", "middle", "attacking"] as const;
const LANES = ["left", "centre", "right"] as const;
export const DOMINANCE_ZONES = THIRDS.flatMap((t) => LANES.map((l) => `${t}-${l}`));

function inFilter(c: ZoneCell, side: "home" | "away", f: Filter): boolean {
  if (f === "all") return true;
  if (f === "h1") return c.half === 1;
  if (f === "h2") return c.half === 2;
  if (f === "level") return c.state === "level";
  const homeAhead = side === "home" ? c.state === "ahead" : c.state === "behind";
  const awayAhead = side === "home" ? c.state === "behind" : c.state === "ahead";
  return f === "home_ahead" ? homeAhead : awayAhead;
}

function stateMinutes(goals: MatchZoneControl["goals"]) {
  const marks = goals
    .map((g) => ({ at: stripPosition({ minute: Number(g.minute), period: g.period }), side: g.side }))
    .sort((a, b) => a.at - b.at);
  const out = { level: 0, home_ahead: 0, away_ahead: 0 };
  let h = 0;
  let a = 0;
  let from = 0;
  const add = (to: number) => {
    const len = Math.max(0, to - from);
    if (h === a) out.level += len;
    else if (h > a) out.home_ahead += len;
    else out.away_ahead += len;
  };
  for (const m of marks) {
    add(m.at);
    from = m.at;
    if (m.side === "home") h++;
    else a++;
  }
  add(90);
  return out;
}

export interface ZoneDominanceData {
  context: string[];
  match: { slug: string };
  filters: { view: string; filter: string; zone: string | null };
  options: { view: readonly string[]; filter: string[]; zone: string[] };
  summary: {
    fieldTiltHomePct: number | null;
    zone: { zone: string; homeOnBall: number; awayOnBall: number; homeRegains: number; awayRegains: number } | null;
    totals: { homeOnBall: number; awayOnBall: number; homeRegains: number; awayRegains: number };
  };
  props: {
    data: MatchZoneControl;
    home: ReturnType<typeof matchSides>["home"];
    away: ReturnType<typeof matchSides>["away"];
    score: { home: number; away: number };
    matchweek: number | null;
    initial: { view: (typeof ZONE_VIEWS)[number]; filter: Filter; zone: number | null };
  };
  dataVersion: string;
}

export async function loadMatchZoneDominance(
  slug: string,
  params: { view?: string; filter?: string; zone?: string },
): Promise<VizResult<ZoneDominanceData>> {
  const loaded = await loadMatch(slug);
  if (!loaded.ok) return loaded;
  const { match, context } = loaded.data;

  const view = (params.view ?? "control") as (typeof ZONE_VIEWS)[number];
  if (!ZONE_VIEWS.includes(view)) return bad("view", view, ZONE_VIEWS);

  const [data, header] = await Promise.all([getMatchZoneControl(match.lens_match_id), getMatchHeader(match.lens_match_id)]);
  if (!data) return { ok: false, status: 404, error: "This match has no zone data yet." };

  /* The time chips the card shows for this match. */
  const mins = stateMinutes(data.goals);
  const liveFilters = ZONE_FILTERS.filter((p) => {
    const f = FILTER_BY_PARAM[p];
    return f === "level" || f === "home_ahead" || f === "away_ahead" ? mins[f] >= 1 : true;
  });
  const filterParam = (params.filter ?? "all") as keyof typeof FILTER_BY_PARAM;
  if (!liveFilters.includes(filterParam)) return bad("filter", filterParam, liveFilters);
  const filter = FILTER_BY_PARAM[filterParam];

  const zoneParam = params.zone ?? null;
  const zoneIdx = zoneParam === null ? null : DOMINANCE_ZONES.indexOf(zoneParam);
  if (zoneIdx === -1) return bad("zone", zoneParam!, DOMINANCE_ZONES);

  /* The card's grid, in the home frame (away flipped). */
  const grid = Array.from({ length: 9 }, () => ({ h: 0, a: 0, hd: 0, ad: 0 }));
  for (const c of data.home.zones) {
    if (!inFilter(c, "home", filter)) continue;
    const z = grid[c.third * 3 + c.lane];
    z.h += c.on_ball;
    z.hd += c.defensive;
  }
  for (const c of data.away.zones) {
    if (!inFilter(c, "away", filter)) continue;
    const z = grid[(2 - c.third) * 3 + (2 - c.lane)];
    z.a += c.on_ball;
    z.ad += c.defensive;
  }
  const tot = grid.reduce((s, z) => ({ h: s.h + z.h, a: s.a + z.a, hd: s.hd + z.hd, ad: s.ad + z.ad }), { h: 0, a: 0, hd: 0, ad: 0 });
  const homeAtt = grid.slice(6).reduce((s, z) => s + z.h, 0);
  const awayAtt = grid.slice(0, 3).reduce((s, z) => s + z.a, 0);
  const tilt = homeAtt + awayAtt > 0 ? Math.round((homeAtt / (homeAtt + awayAtt)) * 100) : null;
  const sides = matchSides(match);
  const z = zoneIdx === null ? null : grid[zoneIdx];

  return {
    ok: true,
    data: {
      context,
      match: { slug: loaded.data.slug },
      filters: { view, filter: filterParam, zone: zoneParam },
      options: { view: ZONE_VIEWS, filter: liveFilters, zone: DOMINANCE_ZONES },
      summary: {
        fieldTiltHomePct: tilt,
        zone: z ? { zone: zoneParam!, homeOnBall: z.h, awayOnBall: z.a, homeRegains: z.hd, awayRegains: z.ad } : null,
        totals: { homeOnBall: tot.h, awayOnBall: tot.a, homeRegains: tot.hd, awayRegains: tot.ad },
      },
      props: {
        data,
        home: sides.home,
        away: sides.away,
        score: { home: match.home_score ?? 0, away: match.away_score ?? 0 },
        matchweek: header?.matchweek ?? null,
        initial: { view, filter, zone: zoneIdx },
      },
      dataVersion: `${data.home.zones.length}:${data.away.zones.length}:${tot.h}:${tot.a}:${data.goals.length}`,
    },
  };
}
