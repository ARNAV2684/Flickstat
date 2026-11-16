import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import {
  getFplReplacementCandidates,
  getFplFixtureTicker,
  type FplCandidateRow,
} from "./fpl";
import type { FplCandidate } from "./fpl-team";
import {
  groupFixturesByClub,
  fixturesForClub,
} from "@/lib/utils/fpl-fixtures";
import { getTeamXgTable, getTeamFormTable, getLeagueStandings } from "./team";

/**
 * The FPL head-to-head band on /compare/[slugA]/[slugB].
 *
 * A SEPARATE FILE FROM fpl.ts AND fpl-team.ts, and the split is the root
 * CLAUDE.md's: `fpl.ts` holds reads that are the same for every visitor,
 * `fpl-team.ts` is the join for one MANAGER's team. This is neither — it is
 * two arbitrary players and the clubs around them, on a page with no manager
 * at all and no session to read.
 *
 *
 * THE GATE
 *
 * The band renders only when BOTH players are Fantasy Premier League players.
 * `null` means "at least one of them is not", and the page renders nothing
 * rather than a half-populated column. That check is a lens-id -> element-id
 * lookup, which is what `get_fpl_elements_by_lens_ids` (migration 0129) exists
 * for: `get_fpl_player_pool` carries `lens_player_id` but not the element id,
 * and without the element id there is no way to reach the rich row.
 *
 * Of 659 FPL players, 623 bridge to a canonical player. The other 36 have no
 * player page to compare FROM, so they cannot reach this code.
 *
 *
 * FPL'S POSITION, NEVER OURS
 *
 * Every position decision here reads `position_short` (GKP | DEF | MID | FWD)
 * from the FPL row, never `classifyPosition()`. FPL pays by where a player is
 * REGISTERED: a converted wing-back is a DEF and collects clean-sheet points
 * however far forward he plays. Getting this backwards shows clean-sheet
 * metrics to a player the game will never pay them to.
 *
 * It is also a hard requirement of the RPC rather than a preference —
 * `get_fpl_replacement_candidates(p_position, ...)` has no default and filters
 * on it, so asking for Haaland as a MID returns zero rows rather than an error.
 *
 *
 * CACHING
 *
 * `cacheTag("fpl", "standings")` — BOTH. The player half is busted by the
 * nightly FPL pipeline, the club half by the daily club pipeline's standings
 * revalidation. Carrying only one tag leaves the other half stale against a
 * pipeline that has already run.
 */

/** The club context behind one column — Block C. */
export interface FplClubContext {
  fplTeamCode: number;
  /** Null if the club does not bridge to a `teams` row. All 20 do today. */
  lensTeamId: string | null;
  name: string;
  shortName: string;
  badgeUrl: string | null;
  /** RAW hex — run through `lightenIfVisible()` before painting with it. */
  colour: string | null;
  matchesPlayed: number | null;
  xgFor: number | null;
  xgAgainst: number | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
  /** Season totals, not per game. The share-of-attack row needs a denominator
   *  that is a count of goals, not a rate. */
  goalsForTotal: number | null;
  goalsAgainstTotal: number | null;
  /** 1–20 among the clubs in the xG table. Derived here, not in SQL. */
  attackRank: number | null;
  defenceRank: number | null;
  /** "WWDLW", most recent first. */
  form: string | null;
  formPoints: number | null;
  position: number | null;
}

/**
 * One gameweek of one player — Block A. From get_fpl_player_gw_history (0130),
 * already summed per ROUND, so a double gameweek arrives as one point with
 * `fixtures: 2` rather than as two points in the same round.
 *
 * A round the player did not feature in is ABSENT from the array, not a zero:
 * a blank gameweek and a goalless one are different facts, and the bars draw
 * them differently.
 */
export interface FplGwPoint {
  round: number;
  fixtures: number;
  totalPoints: number;
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  bonus: number;
  bps: number;
  xgi: number | null;
  defensiveContribution: number;
}

export interface FplComparePlayer {
  lensPlayerId: string;
  elementId: number;
  fplCode: number;
  /** GKP | DEF | MID | FWD — FPL's, see the docblock. */
  position: string;
  /** The rich row: ICT, scoring counters, price deltas, both trend series. */
  row: FplCandidate;
  club: FplClubContext | null;
  /** Last up-to-five finished gameweeks, oldest first. See `FplGwPoint`. */
  history: FplGwPoint[];
}

export interface FplComparePair {
  a: FplComparePlayer;
  b: FplComparePlayer;
  /**
   * Every club, for resolving an OPPONENT in the fixture run. Block B reads a
   * fixture through the opposite club's numbers — a defender against the
   * attack he faces — so it needs more than the two clubs the players play
   * for. Twenty small objects, already fetched for the two columns.
   */
  clubs: FplClubContext[];
  /** Last finished gameweek — every series stops here. */
  event: number;
  /** The fixture run both columns are read over: `event + 1` onwards. */
  events: number[];
  /**
   * The gameweeks the form block actually covers, derived from the rows that
   * CAME BACK rather than from the window asked for. At GW4 a "last 5" window
   * has four rounds in it, and a label claiming five would divide by the wrong
   * number. Null when neither player has any history yet.
   */
  window: { from: number; to: number; rounds: number[] } | null;
}

/** How many upcoming fixtures the band reads. */
const FIXTURE_RUN_LENGTH = 5;

interface FplElementLookupRow {
  lens_player_id: string;
  fpl_element_id: number;
  fpl_code: number;
  position_short: string;
  web_name: string;
}

interface FplGwHistoryRow {
  fpl_code: number;
  round: number;
  fixtures: number;
  total_points: number;
  minutes: number;
  starts: number;
  goals_scored: number;
  assists: number;
  clean_sheets: number;
  bonus: number;
  bps: number;
  expected_goal_involvements: number | string | null;
  defensive_contribution: number;
}

interface FplTeamBridgeRow {
  fpl_team_code: number;
  lens_team_id: string | null;
  fpl_name: string;
  short_name: string;
  lens_name: string | null;
}

/**
 * Rank a value among its peers, 1 = best. Ties share the better rank, which is
 * what a reader expects from "3rd for xGA" when two clubs are level.
 */
function rankOf(
  values: number[],
  value: number,
  bestIs: "highest" | "lowest",
): number {
  const better = values.filter((v) =>
    bestIs === "highest" ? v > value : v < value,
  ).length;
  return better + 1;
}

function buildClubContext(
  fplTeamCode: number,
  bridge: FplTeamBridgeRow[],
  xg: Awaited<ReturnType<typeof getTeamXgTable>>,
  form: Awaited<ReturnType<typeof getTeamFormTable>>,
  standings: Awaited<ReturnType<typeof getLeagueStandings>>,
): FplClubContext | null {
  const club = bridge.find((t) => t.fpl_team_code === fplTeamCode);
  if (!club) return null;

  const xgRow = club.lens_team_id
    ? xg.find((r) => r.lens_team_id === club.lens_team_id)
    : undefined;
  const formRow = club.lens_team_id
    ? form.find((r) => r.lens_team_id === club.lens_team_id)
    : undefined;
  const tableRow = club.lens_team_id
    ? standings.find((r) => r.lens_team_id === club.lens_team_id)
    : undefined;

  // Per-game, not season totals: clubs can differ by a match played, and the
  // whole point of this block is comparing two of them to each other.
  const played = xgRow?.matches_played ?? null;
  const perGame = (total: number | null | undefined) =>
    total == null || !played ? null : total / played;

  return {
    fplTeamCode,
    lensTeamId: club.lens_team_id,
    name: club.lens_name ?? club.fpl_name,
    shortName: club.short_name,
    badgeUrl: xgRow?.badge_url ?? tableRow?.badge_url ?? null,
    colour: xgRow?.colour_primary ?? tableRow?.colour_primary ?? null,
    matchesPlayed: played,
    xgFor: perGame(xgRow?.xg_for),
    xgAgainst: perGame(xgRow?.xg_against),
    goalsFor: perGame(xgRow?.goals_for),
    goalsAgainst: perGame(xgRow?.goals_against),
    goalsForTotal: xgRow?.goals_for ?? null,
    goalsAgainstTotal: xgRow?.goals_against ?? null,
    attackRank:
      xgRow == null
        ? null
        : rankOf(xg.map((r) => r.xg_for), xgRow.xg_for, "highest"),
    defenceRank:
      xgRow == null
        ? null
        : rankOf(xg.map((r) => r.xg_against), xgRow.xg_against, "lowest"),
    form: formRow?.form ?? null,
    formPoints: formRow?.form_points ?? null,
    position: tableRow?.position ?? null,
  };
}

async function _getFplComparePairCached(
  lensIdA: string,
  lensIdB: string,
): Promise<FplComparePair | null> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl", "standings");

  const { data: lookup, error: lookupError } = await supabase.rpc(
    "get_fpl_elements_by_lens_ids",
    { p_lens_ids: [lensIdA, lensIdB] },
  );
  if (lookupError) {
    throw new Error(`get_fpl_elements_by_lens_ids failed: ${lookupError.message}`);
  }

  const rows = (lookup ?? []) as FplElementLookupRow[];
  const elA = rows.find((r) => r.lens_player_id === lensIdA);
  const elB = rows.find((r) => r.lens_player_id === lensIdB);
  // THE GATE. One of them is not an FPL player — a La Liga player, or one of
  // the 36 unbridged elements. No band at all.
  if (!elA || !elB) return null;

  const { data: eventRows, error: eventError } = await supabase.rpc(
    "get_fpl_current_event",
  );
  if (eventError) {
    throw new Error(`get_fpl_current_event failed: ${eventError.message}`);
  }
  const lastFinished = (eventRows ?? [])[0]?.last_finished ?? null;
  // Before a ball is kicked there is no season to compare over. Rendering a
  // band of zeroes would read as a broken query rather than as "not yet".
  if (lastFinished == null) return null;

  // The run starts AFTER the last finished gameweek — the same convention
  // `replacementContext` uses, so a pill run here means what it means there.
  const events = Array.from(
    { length: FIXTURE_RUN_LENGTH },
    (_, i) => lastFinished + 1 + i,
  );

  const [pageA, pageB, bridgeRes, xg, form, standings, ticker, historyRes] = await Promise.all([
    getFplReplacementCandidates({
      position: elA.position_short,
      elementIds: [elA.fpl_element_id],
      maxEvent: lastFinished,
      eventFrom: events[0],
      eventTo: events[events.length - 1],
      limit: 1,
    }),
    getFplReplacementCandidates({
      position: elB.position_short,
      elementIds: [elB.fpl_element_id],
      maxEvent: lastFinished,
      eventFrom: events[0],
      eventTo: events[events.length - 1],
      limit: 1,
    }),
    supabase.rpc("get_fpl_team_bridge"),
    getTeamXgTable("EPL"),
    getTeamFormTable("EPL"),
    getLeagueStandings("EPL"),
    getFplFixtureTicker(events[0], events[events.length - 1]),
    // Keyed on fpl_code, NEVER fpl_element_id — passing the element id returns
    // an empty set rather than an error. See 0130.
    supabase.rpc("get_fpl_player_gw_history", {
      p_fpl_codes: [elA.fpl_code, elB.fpl_code],
    }),
  ]);

  const rowA = pageA.rows[0] as FplCandidateRow | undefined;
  const rowB = pageB.rows[0] as FplCandidateRow | undefined;
  // Mapped but absent from the candidate view — a player the nightly ingest
  // has seen without a position, say. Same answer as the gate: no band.
  if (!rowA || !rowB) return null;

  if (bridgeRes.error) {
    throw new Error(`get_fpl_team_bridge failed: ${bridgeRes.error.message}`);
  }
  const bridge = (bridgeRes.data ?? []) as FplTeamBridgeRow[];

  if (historyRes.error) {
    throw new Error(`get_fpl_player_gw_history failed: ${historyRes.error.message}`);
  }
  const historyRows = (historyRes.data ?? []) as FplGwHistoryRow[];
  const historyFor = (code: number): FplGwPoint[] =>
    historyRows
      .filter((h) => Number(h.fpl_code) === Number(code))
      .map((h) => ({
        round: h.round,
        fixtures: h.fixtures,
        totalPoints: h.total_points,
        minutes: h.minutes,
        starts: h.starts,
        goals: h.goals_scored,
        assists: h.assists,
        cleanSheets: h.clean_sheets,
        bonus: h.bonus,
        bps: h.bps,
        // numeric arrives from PostgREST as a string; a null stays null.
        xgi:
          h.expected_goal_involvements == null
            ? null
            : Number(h.expected_goal_involvements),
        defensiveContribution: h.defensive_contribution,
      }))
      .sort((x, y) => x.round - y.round);

  const rounds = [...new Set(historyRows.map((h) => h.round))].sort((x, y) => x - y);
  const window =
    rounds.length === 0
      ? null
      : { from: rounds[0], to: rounds[rounds.length - 1], rounds };

  // THE RUN IS TRIMMED TO GAMEWEEKS THAT EXIST, for the reason decorate() in
  // fpl-team.ts states: `fixturesForClub` synthesises a blank for any event it
  // finds no fixture in, so an untrimmed run past GW38 would draw dashes that
  // read as blank gameweeks rather than as the end of the season.
  const byClub = groupFixturesByClub(ticker);
  const realEvents = new Set(ticker.map((f) => f.event_id));
  const runEvents = events.filter((e) => realEvents.has(e));

  const build = (
    el: FplElementLookupRow,
    row: FplCandidateRow,
  ): FplComparePlayer => ({
    lensPlayerId: el.lens_player_id,
    elementId: el.fpl_element_id,
    fplCode: el.fpl_code,
    position: el.position_short,
    // `isClubBlocked` is a squad rule (three players per club) and has no
    // meaning on a page with no squad, so it is false by construction.
    row: {
      ...row,
      fixtures: fixturesForClub(byClub, row.fpl_team_code, runEvents),
      isClubBlocked: false,
      gw_points: null,
    } as FplCandidate,
    club: buildClubContext(row.fpl_team_code, bridge, xg, form, standings),
    history: historyFor(el.fpl_code),
  });

  return {
    a: build(elA, rowA),
    b: build(elB, rowB),
    clubs: bridge
      .map((t) => buildClubContext(t.fpl_team_code, bridge, xg, form, standings))
      .filter((c): c is FplClubContext => c !== null),
    event: lastFinished,
    events: runEvents,
    window,
  };
}

/**
 * The pair, or `null` when the band should not render at all.
 *
 * The fallback is `null` rather than `[]`-style emptiness on purpose: an empty
 * list reads as "nothing matched" and is legible, but a compare column missing
 * its club context is simply wrong. A transient RPC failure therefore hides
 * the band rather than showing half of one.
 */
export async function getFplComparePair(
  lensIdA: string,
  lensIdB: string,
): Promise<FplComparePair | null> {
  return safeFallback(
    () => _getFplComparePairCached(lensIdA, lensIdB),
    null,
    "getFplComparePair",
  );
}
