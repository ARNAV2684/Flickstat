import "server-only";

import { getTeamAnalytics, getTeamPressingZones } from "@/lib/queries/team";
import { THIRD_LABEL, laneName, pressHeightMetres, teamValue, thirdOf, thirds, total, type ActionType } from "@/components/team/team-pressing-model";
import type { PressingCell, PressingZones } from "@/types/team";
import { bad, type VizResult } from "./common";
import { loadTeam } from "./team-common";

/* ═══════════════════════════════════════════════════════════
   TEAM PRESSING ZONES. Every control the card shows
   (components/team/team-pressing-zones.tsx):

     season  the team page's season switcher
     type    the action chips: all, tackle, interception, recovery
     mode    team, or diff (against the league average on each cell)
     third   one of the third bars: own, middle, final
     zone    one cell of the 9 x 6 grid, picked as clicking it does:
             <third>-<lane>-<1..3>, the card's zone name plus the column
             within that third, deepest first (final-third-left-wing-3)

   Names, thirds and counts come from the card's own model.
   ═══════════════════════════════════════════════════════════ */

export const PRESSING_TYPES = ["all", "tackle", "interception", "recovery"] as const satisfies readonly ActionType[];
export const PRESSING_MODES = ["team", "diff"] as const;
const THIRDS = ["own", "middle", "final"] as const;
export const PRESSING_THIRDS = THIRDS;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** final-third-left-half-space-2 */
export const cellSlug = (c: { col: number; row: number }) =>
  `${slug(THIRD_LABEL[thirdOf(c as PressingCell)])}-${slug(laneName(c.row))}-${(c.col % 3) + 1}`;

export interface PressingZonesData {
  context: string[];
  team: { slug: string; name: string };
  season: { startYear: number };
  filters: { season: number; type: string; mode: string; third: string | null; zone: string | null };
  options: { season: number[]; type: readonly string[]; mode: readonly string[]; third: readonly string[]; zone: string[] };
  summary: {
    actions: number;
    pressHeightM: number | null;
    thirds: { third: string; actions: number }[];
    zone: { zone: string; team: number; league: number } | null;
  };
  props: {
    data: PressingZones;
    teamName: string;
    teamColour: string;
    pressRank: number;
    seasonLabel: string;
    competitionName: string;
    initial: { type: ActionType; mode: "team" | "diff"; third: number | null; zone: { col: number; row: number } | null };
  };
  dataVersion: string;
}

export async function loadTeamPressingZones(
  teamSlug: string,
  params: { season?: string; type?: string; mode?: string; third?: string; zone?: string },
): Promise<VizResult<PressingZonesData>> {
  const loaded = await loadTeam(teamSlug, params.season);
  if (!loaded.ok) return loaded;
  const t = loaded.data;

  const type = (params.type ?? "all") as ActionType;
  if (!PRESSING_TYPES.includes(type as (typeof PRESSING_TYPES)[number])) return bad("type", type, PRESSING_TYPES);
  const mode = (params.mode ?? "team") as "team" | "diff";
  if (!PRESSING_MODES.includes(mode)) return bad("mode", mode, PRESSING_MODES);
  const thirdParam = params.third ?? null;
  const thirdIdx = thirdParam === null ? null : THIRDS.indexOf(thirdParam as (typeof THIRDS)[number]);
  if (thirdIdx === -1) return bad("third", thirdParam!, THIRDS);

  const [data, analytics] = await Promise.all([getTeamPressingZones(t.team.lens_team_id, t.scope), getTeamAnalytics(t.team.lens_team_id, t.scope)]);
  if (!data || data.cells.length === 0 || total(data.cells, type) === 0) {
    return { ok: false, status: 404, error: `${t.team.name} has no pressing data for ${t.seasonLabel}.` };
  }
  const zones = data.cells.map(cellSlug);
  const zoneParam = params.zone ?? null;
  const cell = zoneParam === null ? null : data.cells.find((c) => cellSlug(c) === zoneParam) ?? null;
  if (zoneParam !== null && !cell) return bad("zone", zoneParam, zones);
  const leagueAvg = (c: PressingCell) =>
    type === "all" ? c.league_tackle + c.league_interception + c.league_recovery : (c[`league_${type}` as keyof PressingCell] as number);

  return {
    ok: true,
    data: {
      context: t.context,
      team: { slug: t.slug, name: t.team.name },
      season: { startYear: t.season.season_start_year },
      filters: { season: t.season.season_start_year, type, mode, third: thirdParam, zone: zoneParam },
      options: { season: t.seasons.map((s) => s.season_start_year), type: PRESSING_TYPES, mode: PRESSING_MODES, third: THIRDS, zone: zones },
      summary: {
        actions: total(data.cells, type),
        pressHeightM: (() => {
          const h = pressHeightMetres(data, type);
          return h === null ? null : Math.round(h * 10) / 10;
        })(),
        thirds: thirds(data.cells, type).map((x) => ({ third: THIRDS[x.index], actions: x.count })),
        zone: cell ? { zone: zoneParam!, team: teamValue(cell, type), league: Math.round(leagueAvg(cell) * 10) / 10 } : null,
      },
      props: {
        data,
        teamName: t.team.name,
        teamColour: t.colour,
        pressRank: analytics?.press_rank ?? 0,
        seasonLabel: t.seasonLabel,
        competitionName: t.competitionName,
        initial: { type, mode, third: thirdIdx, zone: cell ? { col: cell.col, row: cell.row } : null },
      },
      dataVersion: `${total(data.cells, "all")}:${data.league_teams}`,
    },
  };
}
