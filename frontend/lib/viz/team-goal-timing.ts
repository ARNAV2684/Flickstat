import "server-only";

import { getTeamGoalTimeline } from "@/lib/queries/team";
import { BAND_LABELS, bandOf, bands, totals, type GoalView } from "@/components/team/team-goal-timing-model";
import type { TimelineGoal } from "@/types/team";
import { bad, type VizResult } from "./common";
import { loadTeam } from "./team-common";

/* TEAM GOAL TIMING (components/team/team-goal-timing.tsx). Every control:
     season  the team page's season switcher
     view    both, for (scored) or against (conceded)
     band    one of the seven bands, as the band chips: 0-15 ... 90+
     goal    ONE goal, tapped on the timeline: <match slug>/<minute>; it
             selects its own band, as the tap does */

export const GOAL_VIEWS = ["both", "for", "against"] as const satisfies readonly GoalView[];
export const GOAL_BANDS = [...BAND_LABELS] as string[];

export interface GoalTimingData {
  context: string[];
  team: { slug: string; name: string };
  season: { startYear: number };
  filters: { season: number; view: GoalView; band: string; goal: string | null };
  options: { season: number[]; view: readonly string[]; band: string[]; goal: { value: string; scorer: string | null; opponent: string; for: boolean }[] };
  /** `band` is the selected band's split, when the caller chose one (a band
   *  or a goal). `busiest` is the season's busiest band for the view, which
   *  is what a summary of the untouched card should say. */
  summary: { scored: number; conceded: number; band: { label: string; scored: number; conceded: number } | null; busiest: { label: string; goals: number } | null; goal: string | null };
  props: { goals: TimelineGoal[]; teamName: string; teamColour: string; seasonLabel: string; competitionName: string; initial: { view: GoalView; band: number; goal: number | null } };
  dataVersion: string;
}

export async function loadTeamGoalTiming(
  slug: string,
  params: { season?: string; view?: string; band?: string; goal?: string },
): Promise<VizResult<GoalTimingData>> {
  const loaded = await loadTeam(slug, params.season);
  if (!loaded.ok) return loaded;
  const t = loaded.data;
  const view = (params.view ?? "both") as GoalView;
  if (!GOAL_VIEWS.includes(view)) return bad("view", view, GOAL_VIEWS);
  let bandIdx = params.band ? GOAL_BANDS.indexOf(params.band) : 0;
  if (bandIdx === -1) return bad("band", params.band!, GOAL_BANDS);
  const goals = await getTeamGoalTimeline(t.team.lens_team_id, t.scope);
  if (goals.length === 0) return { ok: false, status: 404, error: `${t.team.name} has no goals in ${t.seasonLabel}.` };

  const idOf = (g: TimelineGoal) => `${g.match_slug}/${g.minute}`;
  const shown = goals.filter((g) => view === "both" || (view === "for") === g.is_for);
  let goalIdx: number | null = null;
  if (params.goal) {
    const g = shown.find((x) => idOf(x) === params.goal);
    if (!g) return bad("goal", params.goal, shown.map(idOf));
    goalIdx = goals.indexOf(g);
    bandIdx = bandOf(g);
  }
  const b = bands(goals, "both")[bandIdx];
  const chose = !!params.band || !!params.goal;
  const count = (x: { scored: number; conceded: number }) => (view === "for" ? x.scored : view === "against" ? x.conceded : x.scored + x.conceded);
  const busiest = bands(goals, view).reduce<{ label: string; goals: number } | null>(
    (best, x) => (count(x) > (best?.goals ?? 0) ? { label: x.label, goals: count(x) } : best),
    null,
  );
  const all = totals(goals);
  const picked = goalIdx === null ? null : goals[goalIdx];

  return {
    ok: true,
    data: {
      context: t.context,
      team: { slug: t.slug, name: t.team.name },
      season: { startYear: t.season.season_start_year },
      filters: { season: t.season.season_start_year, view, band: GOAL_BANDS[bandIdx], goal: picked ? idOf(picked) : null },
      options: {
        season: t.seasons.map((s) => s.season_start_year),
        view: GOAL_VIEWS,
        band: GOAL_BANDS,
        goal: shown.map((g) => ({ value: idOf(g), scorer: g.scorer, opponent: g.opponent, for: g.is_for })),
      },
      summary: {
        scored: all.scored,
        conceded: all.conceded,
        band: chose ? { label: GOAL_BANDS[bandIdx], scored: b?.scored ?? 0, conceded: b?.conceded ?? 0 } : null,
        busiest,
        goal: picked ? `${picked.is_for ? "Scored" : "Conceded"} ${picked.minute}' v ${picked.opponent}${picked.scorer ? `, ${picked.scorer}` : ""}${picked.is_own_goal ? " (own goal)" : ""}` : null,
      },
      props: { goals, teamName: t.team.name, teamColour: t.colour, seasonLabel: t.seasonLabel, competitionName: t.competitionName, initial: { view, band: bandIdx, goal: goalIdx } },
      dataVersion: `${goals.length}:${all.scored}:${all.conceded}`,
    },
  };
}
