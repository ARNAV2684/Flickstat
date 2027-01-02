import "server-only";

import { getLeagueFoulBoard, getLeaguePressingBoard } from "@/lib/queries/team";
import type { FoulBoardRow, PressingBoardRow } from "@/types/team";
import type { FoulQuadrant } from "@/components/team/team-foul-board-model";
import type { Metric } from "@/components/team/team-pressing-board-model";
import { bad, type VizResult } from "./common";
import { loadTeam } from "./team-common";

/* ═══════════════════════════════════════════════════════════
   The two league boards on the team page, each with every control it shows:

   team-pressing-board (components/team/team-pressing-board.tsx)
     season  the team page's season switcher
     metric  ppda or height, as the card's toggle
     club    spotlight another club's row, as tapping it does

   team-foul-board (components/team/team-foul-board.tsx)
     season    the team page's season switcher
     quadrant  aggressive, clean, physical or passive, as the card's chips
     club      pick a club, as tapping it does
   ═══════════════════════════════════════════════════════════ */

export const PRESSING_METRICS = ["ppda", "height"] as const satisfies readonly Metric[];
export const FOUL_QUADRANTS = ["aggressive", "clean", "physical", "passive"] as const satisfies readonly FoulQuadrant[];
const clubSlug = (r: { normalized_name: string }) => r.normalized_name.replace(/ /g, "-");

interface BoardBase {
  context: string[];
  team: { slug: string; name: string };
  season: { startYear: number };
  options: Record<string, readonly (string | number)[]>;
  dataVersion: string;
}

export interface PressingBoardData extends BoardBase {
  filters: { season: number; metric: Metric; club: string | null };
  summary: { focus: PressingBoardRow | null; club: PressingBoardRow | null };
  props: { rows: PressingBoardRow[]; teamColour: string; seasonLabel: string; competitionName: string; initial: { metric: Metric; club: string | null } };
}

export async function loadTeamPressingBoard(slug: string, params: { season?: string; metric?: string; club?: string }): Promise<VizResult<PressingBoardData>> {
  const loaded = await loadTeam(slug, params.season);
  if (!loaded.ok) return loaded;
  const t = loaded.data;
  const metric = (params.metric ?? "ppda") as Metric;
  if (!PRESSING_METRICS.includes(metric)) return bad("metric", metric, PRESSING_METRICS);
  const rows = await getLeaguePressingBoard(t.team.lens_team_id, t.scope);
  if (rows.length === 0) return { ok: false, status: 404, error: `No pressing board for ${t.seasonLabel}.` };
  const clubs = rows.map(clubSlug);
  const club = params.club ? rows.find((r) => clubSlug(r) === params.club) ?? null : null;
  if (params.club && !club) return bad("club", params.club, clubs);
  return {
    ok: true,
    data: {
      context: t.context,
      team: { slug: t.slug, name: t.team.name },
      season: { startYear: t.season.season_start_year },
      filters: { season: t.season.season_start_year, metric, club: club ? clubSlug(club) : null },
      options: { season: t.seasons.map((s) => s.season_start_year), metric: PRESSING_METRICS, club: clubs },
      summary: { focus: rows.find((r) => r.is_focus) ?? null, club },
      props: { rows, teamColour: t.colour, seasonLabel: t.seasonLabel, competitionName: t.competitionName, initial: { metric, club: club?.lens_team_id ?? null } },
      dataVersion: rows.map((r) => `${r.ppda.toFixed(2)}${r.press_height ?? ""}`).join(","),
    },
  };
}

export interface FoulBoardData extends BoardBase {
  filters: { season: number; quadrant: FoulQuadrant | null; club: string | null };
  summary: { focus: FoulBoardRow | null; club: FoulBoardRow | null };
  props: { rows: FoulBoardRow[]; teamColour: string; seasonLabel: string; competitionName: string; initial: { quadrant: FoulQuadrant | null; club: string | null } };
}

export async function loadTeamFoulBoard(slug: string, params: { season?: string; quadrant?: string; club?: string }): Promise<VizResult<FoulBoardData>> {
  const loaded = await loadTeam(slug, params.season);
  if (!loaded.ok) return loaded;
  const t = loaded.data;
  const quadrant = (params.quadrant ?? null) as FoulQuadrant | null;
  if (quadrant !== null && !FOUL_QUADRANTS.includes(quadrant)) return bad("quadrant", quadrant, FOUL_QUADRANTS);
  const rows = await getLeagueFoulBoard(t.team.lens_team_id, t.scope);
  if (rows.length === 0) return { ok: false, status: 404, error: `No foul board for ${t.seasonLabel}.` };
  const clubs = rows.map(clubSlug);
  const club = params.club ? rows.find((r) => clubSlug(r) === params.club) ?? null : null;
  if (params.club && !club) return bad("club", params.club, clubs);
  return {
    ok: true,
    data: {
      context: t.context,
      team: { slug: t.slug, name: t.team.name },
      season: { startYear: t.season.season_start_year },
      filters: { season: t.season.season_start_year, quadrant, club: club ? clubSlug(club) : null },
      options: { season: t.seasons.map((s) => s.season_start_year), quadrant: FOUL_QUADRANTS, club: clubs },
      summary: { focus: rows.find((r) => r.is_focus) ?? null, club },
      props: { rows, teamColour: t.colour, seasonLabel: t.seasonLabel, competitionName: t.competitionName, initial: { quadrant, club: club?.lens_team_id ?? null } },
      dataVersion: rows.map((r) => `${r.fouls}${r.foul_height.toFixed(1)}`).join(","),
    },
  };
}
