import type { FplEntryHistoryRow } from "@/lib/fpl";
import { getSavedGameweeks, getSavedNames, getSavedTeam } from "./fpl-saved";
import { getFplManagerMeta } from "./fpl-team";

/**
 * The linked manager's season so far, for /account.
 *
 * Same sources as /fantasy/team: finished gameweeks from our tables, the rest
 * from FPL, and the saved ones alone when FPL does not answer. `asOf` is set in
 * that last case, so the page can say how old the figures are.
 */

export interface FplSeasonGameweek {
  event: number;
  points: number;
  /** Null until the gameweek is over: a part-played average is not one. */
  average: number | null;
}

export interface FplSeason {
  state: "ok";
  teamName: string | null;
  managerName: string | null;
  totalPoints: number;
  overallRank: number | null;
  /** Places gained since the previous gameweek; negative is a drop. */
  rankGain: number | null;
  /** £m, including the bank. */
  teamValue: number | null;
  /** Oldest first, never empty. */
  gameweeks: FplSeasonGameweek[];
  /** The newest saved gameweek, when FPL could not be reached. */
  asOf: number | null;
}

export type FplSeasonResult =
  | FplSeason
  /** A real team, before its first gameweek. */
  | { state: "not_started" }
  | { state: "unknown_manager" }
  | { state: "unavailable" };

/** Call it only once the session has been read: it uses the clock. */
export async function getFplSeason(managerId: number): Promise<FplSeasonResult> {
  const [meta, saved, names, events] = await Promise.all([
    getFplManagerMeta(managerId),
    getSavedTeam(managerId),
    getSavedNames(managerId),
    getSavedGameweeks(),
  ]);
  if (meta.state === "unknown_manager") return meta;

  const entry = meta.state === "ok" ? meta.entry : null;
  const rows = new Map<number, FplEntryHistoryRow>();
  if (meta.state === "ok") {
    for (const r of meta.history.current) rows.set(r.event, r);
  }
  for (const g of saved.gameweeks) {
    // While FPL answers, its list decides which gameweeks exist. Between
    // seasons ours still holds last year's.
    if (!entry || rows.has(g.event)) rows.set(g.event, g.row);
  }

  const season = [...rows.values()].sort((a, b) => a.event - b.event);
  const last = season.at(-1);
  if (!last) return { state: entry ? "not_started" : "unavailable" };

  const averages = new Map(
    events
      .filter((e) => e.finished && e.average_entry_score)
      .map((e) => [e.id, e.average_entry_score]),
  );
  const savedEvents = new Set(saved.gameweeks.map((g) => g.event));

  const overallRank = entry?.summary_overall_rank ?? last.overall_rank;
  const previousRank = season.at(-2)?.overall_rank ?? null;
  const value = entry?.last_deadline_value ?? last.value;

  return {
    state: "ok",
    teamName: entry?.name ?? names.teams[0]?.teamName ?? null,
    managerName: entry
      ? `${entry.player_first_name} ${entry.player_last_name}`
      : names.managerName,
    totalPoints: entry?.summary_overall_points ?? last.total_points,
    overallRank,
    rankGain:
      overallRank && previousRank ? previousRank - overallRank : null,
    teamValue: value ? value / 10 : null,
    gameweeks: season.map((r) => ({
      event: r.event,
      // FPL's history lags while matches are being played; the profile does not.
      points:
        entry && r.event === entry.current_event && !savedEvents.has(r.event)
          ? (entry.summary_event_points ?? r.points)
          : r.points,
      average: averages.get(r.event) ?? null,
    })),
    asOf: entry ? null : last.event,
  };
}
