import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import {
  getFplReplacementCandidates,
  getFplFixtureTicker,
  type FplCandidateRow,
} from "./fpl";
import type { FplCandidate } from "./fpl-team";
import { groupFixturesByClub, fixturesForClub } from "@/lib/utils/fpl-fixtures";

/**
 * The FPL panel on /player/[slug]. See frontend/FPL_PROFILE_PANEL_PLAN.md.
 *
 * A FOURTH FILE, and the split is the root CLAUDE.md's: `fpl.ts` holds reads
 * that are the same for every visitor, `fpl-team.ts` is the join for one
 * MANAGER's team, `fpl-compare.ts` is two arbitrary players with no manager.
 * This is ONE arbitrary player with no manager — a single-column version of
 * the compare band, on a page that is mostly not about FPL at all.
 *
 *
 * NO FPL API CALL. Every number here is the same for every visitor, so it is
 * an RPC. Reaching for `lib/fpl` would mean a third-party origin inside a page
 * render, no `lens_player_id` bridge, and data we already refresh nightly.
 *
 *
 * TWO MODES, BECAUSE THE PAGE HAS A SEASON SWITCHER AND FPL DOES NOT.
 *
 * `raw_fpl_elements` is the live bootstrap — overwritten nightly, always the
 * CURRENT season, with no season column to filter on. Every other panel on
 * /player/[slug] is scoped to one competition-season. Rendering the element row
 * unchanged under a 2025/26 heading is the same bug that page's own comments
 * already record for the radar caption and the headline stat cards.
 *
 * So:
 *   · the current season  -> `mode: "current"`, everything the game publishes
 *   · a completed season   -> `mode: "past"`, totals from history_past
 *   · anything else        -> null, and the panel does not render
 *
 * A DISCRIMINATED UNION rather than one interface with two thirds of its
 * fields nullable. The two modes genuinely carry different data — history_past
 * has no xG, no xA, no xGC and no defensive contribution — and a union makes
 * the component's job "handle both" instead of "check fourteen nulls".
 *
 *
 * THE GATE. Of 667 FPL elements, 625 bridge to a `lens_player_id`. But the
 * live consequence runs the other way: this page serves the top five leagues,
 * so MOST player pages are not Premier League. `null` means "no FPL player
 * here" and the panel renders nothing — not an empty state. A card reading "no
 * FPL data" would be noise on the majority of the surface.
 *
 *
 * FPL'S POSITION, NEVER OURS. `position_short` comes off the FPL row, never
 * `classifyPosition()`. FPL pays by where a player is REGISTERED: a converted
 * wing-back is a DEF and collects clean-sheet points however far forward he
 * plays. It is also a hard requirement rather than a preference —
 * `get_fpl_replacement_candidates(p_position, …)` has no default and filters on
 * it, so asking for Haaland as a MID returns zero rows.
 */

/** How many upcoming fixtures the panel reads. */
const FIXTURE_RUN_LENGTH = 5;

// ─── Public shapes ──────────────────────────────────────────────────────────

/**
 * One gameweek of one player, from `get_fpl_player_gw_history` (0130) — already
 * summed per ROUND, so a double gameweek arrives as one point with
 * `fixtures: 2` rather than as two points in the same round.
 *
 * A round his club played and he sat out is PRESENT with `minutes: 0` — the
 * history table keeps a row for every fixture while he is registered. A round
 * his club did not play (a blank gameweek) is ABSENT. The panel draws the two
 * differently: "did not play" and "had no game" are different facts.
 */
export interface FplProfileGw {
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

/**
 * How often he cleared the defensive-contribution threshold and took the 2
 * points for it — from `get_fpl_player_defcon` (0133).
 *
 * THE THRESHOLD IS NOT OURS TO KNOW. 10 CBIT for a defender, 12 CBIRT for a
 * midfielder or forward, and both numbers live in the migration and nowhere
 * else. `threshold` is carried here so a tooltip can quote it; no component
 * hardcodes it, because FPL has moved these once already and a label reading
 * "2 pts at 10+" is a number that goes stale without anything failing.
 *
 * `apps` COUNTS MATCHES HE PLAYED, not rows: `raw_fpl_element_history` holds a
 * row for every fixture his club played while he was registered, and over half
 * of them have zero minutes. `apps: 0` therefore means "has not played", and
 * must never render as "0 of 0".
 *
 * `fromRound`/`toRound` describe what these numbers actually cover. The history
 * table is swept WEEKLY and `raw_fpl_elements` nightly, so the two are
 * routinely a gameweek out of step — "3 of 4" beside "5 starts" from the
 * element row looks broken unless the panel can say which four.
 */
export interface FplProfileDefcon {
  /** 10 for DEF, 12 for MID/FWD. Read it, never assume it. */
  threshold: number;
  /** Matches he PLAYED in the window. Zero means he has not played. */
  apps: number;
  hits: number;
  /** `2 * hits`. Carried so no component does scoring arithmetic. */
  points: number;
  /** His best single match — the "he is close" read when `hits` is 0. */
  best: number;
  fromRound: number;
  toRound: number;
  /** Which rounds paid, so the form bars can mark them. */
  roundsHit: number[];
}

/** One completed FPL season, from `get_fpl_player_past_seasons` (0133). */
export interface FplProfilePastSeason {
  /** FPL's own label, e.g. "2025/26". */
  seasonName: string;
  /** In £m, converted by the RPC. Null when FPL recorded none. */
  startCost: number | null;
  endCost: number | null;
  totalPoints: number;
  minutes: number;
  starts: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  goalsConceded: number;
  bonus: number;
  bps: number;
  influence: number | null;
  creativity: number | null;
  threat: number | null;
  ictIndex: number | null;
}

interface FplProfileBase {
  /** Season-scoped. Never persist it. */
  elementId: number;
  /** Stable Opta id. This is the one to persist and to key history on. */
  fplCode: number;
  /** GKP | DEF | MID | FWD — FPL's registered position. See the docblock. */
  position: string;
  webName: string;
  /** The season the panel is showing, for its own subheading. */
  seasonLabel: string;
}

/** The live season: everything the game publishes. */
export interface FplProfileCurrent extends FplProfileBase {
  mode: "current";
  /** The rich row: ICT, scoring counters, price deltas, both trend series. */
  row: FplCandidate;
  /** Last finished gameweek. Every series stops here. */
  event: number;
  /**
   * Every finished gameweek this season, oldest first. A round his club played
   * and he did not feature in is present with `minutes: 0`; a round his club
   * did not play at all (a blank) is absent.
   */
  history: FplProfileGw[];
  /** Null for a goalkeeper — the category does not apply — and for a player
   *  with no history rows at all. Both render the same empty state. */
  defcon: FplProfileDefcon | null;
  /**
   * The gameweeks `history` actually covers, derived from the rows that CAME
   * BACK rather than from the window asked for — a blank gameweek leaves a gap,
   * so `rounds.length` can be less than `to - from + 1`. Null when he has no
   * history yet.
   */
  window: { from: number; to: number; rounds: number[] } | null;
}

/**
 * A completed season: totals only.
 *
 * DELIBERATELY NARROWER, and the component must SAY so rather than render a
 * grid of dashes. FPL publishes no xG, xA, xGC or defensive contribution in
 * `history_past` — the last of those did not exist for most of these seasons.
 */
export interface FplProfilePast extends FplProfileBase {
  mode: "past";
  season: FplProfilePastSeason;
}

export type FplPlayerProfile = FplProfileCurrent | FplProfilePast;

// ─── Row shapes as PostgREST returns them ───────────────────────────────────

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

interface FplDefconRow {
  fpl_code: number;
  position_short: string;
  threshold: number;
  apps: number;
  hits: number;
  points: number;
  best: number;
  from_round: number;
  to_round: number;
  rounds_hit: number[] | null;
}

interface FplPastSeasonRow {
  fpl_code: number;
  season_name: string;
  start_cost: number | string | null;
  end_cost: number | string | null;
  total_points: number;
  minutes: number;
  starts: number;
  goals_scored: number;
  assists: number;
  clean_sheets: number;
  goals_conceded: number;
  bonus: number;
  bps: number;
  influence: number | string | null;
  creativity: number | string | null;
  threat: number | string | null;
  ict_index: number | string | null;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** `numeric` arrives from PostgREST as a string often enough to be worth this.
 *  A null stays null — an absent stat and a stat of zero are different facts. */
function toNumber(value: number | string | null | undefined): number | null {
  if (value == null) return null;
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * A season start year as FPL writes it: 2026 -> "2026/27".
 *
 * The same construction `app/player/[slug]/page.tsx` uses for its own caption,
 * and it has to stay the same, because the two are compared as strings against
 * `raw_fpl_element_history_past.season_name`.
 */
function seasonLabelFor(startYear: number): string {
  return `${startYear}/${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/**
 * Which season the FPL data in `raw_fpl_elements` belongs to.
 *
 * DERIVED, NEVER A CONSTANT. A hardcoded 2026 is wrong every August, and it
 * fails silently: the panel would simply stop rendering on the live season
 * while every query underneath it kept working.
 *
 * The fixture ticker is the primary source because it is a GLOBAL fact, exact,
 * and already fetched — any scheduled fixture's kickoff pins the season. July
 * is the cut: a fixture in Aug–Dec 2026 and one in Jan–May 2027 are both season
 * 2026/27.
 *
 * The fallback is the player's own past seasons + 1, for the window between the
 * last fixture of a season and the release of the next one's, when the ticker
 * can come back empty. Null when neither source can say, and the caller then
 * declines to guess.
 */
function currentSeasonStartYear(
  kickoffs: (string | null)[],
  pastSeasons: FplProfilePastSeason[],
): number | null {
  for (const iso of kickoffs) {
    if (!iso) continue;
    const at = new Date(iso);
    if (Number.isNaN(at.getTime())) continue;
    // getUTCMonth is 0-based: 6 is July.
    return at.getUTCMonth() >= 6 ? at.getUTCFullYear() : at.getUTCFullYear() - 1;
  }

  const years = pastSeasons
    .map((s) => Number.parseInt(s.seasonName.slice(0, 4), 10))
    .filter((y) => Number.isFinite(y));
  if (years.length > 0) return Math.max(...years) + 1;

  return null;
}

// ─── The read ───────────────────────────────────────────────────────────────

async function _getFplPlayerProfileCached(
  lensPlayerId: string,
  seasonStartYear: number,
): Promise<FplPlayerProfile | null> {
  "use cache";
  cacheLife("max");
  // ONE tag, not the compare band's two: this panel reads no club xG table, so
  // the club pipeline's "standings" revalidation has nothing to say about it.
  cacheTag("fpl");

  // ── The gate ──
  const { data: lookup, error: lookupError } = await supabase.rpc(
    "get_fpl_elements_by_lens_ids",
    { p_lens_ids: [lensPlayerId] },
  );
  if (lookupError) {
    throw new Error(
      `get_fpl_elements_by_lens_ids failed: ${lookupError.message}`,
    );
  }
  const element = ((lookup ?? []) as FplElementLookupRow[])[0];
  // Not an FPL player — a La Liga player, or one of the 42 unbridged elements.
  // No panel at all.
  if (!element) return null;

  const seasonLabel = seasonLabelFor(seasonStartYear);

  // ── Which season are we being asked for? ──
  //
  // Three cheap reads in parallel. `pastRes` decides the mode, `eventRows`
  // anchors every series in current mode, and the ticker does double duty: the
  // fixture run AND the derivation of which season is live.
  const [eventRes, pastRes, ticker] = await Promise.all([
    supabase.rpc("get_fpl_current_event"),
    supabase.rpc("get_fpl_player_past_seasons", {
      p_fpl_codes: [element.fpl_code],
    }),
    getFplFixtureTicker(),
  ]);

  if (eventRes.error) {
    throw new Error(`get_fpl_current_event failed: ${eventRes.error.message}`);
  }
  if (pastRes.error) {
    throw new Error(
      `get_fpl_player_past_seasons failed: ${pastRes.error.message}`,
    );
  }

  const pastSeasons: FplProfilePastSeason[] = (
    (pastRes.data ?? []) as FplPastSeasonRow[]
  ).map((p) => ({
    seasonName: p.season_name,
    startCost: toNumber(p.start_cost),
    endCost: toNumber(p.end_cost),
    totalPoints: p.total_points,
    minutes: p.minutes,
    starts: p.starts,
    goals: p.goals_scored,
    assists: p.assists,
    cleanSheets: p.clean_sheets,
    goalsConceded: p.goals_conceded,
    bonus: p.bonus,
    bps: p.bps,
    influence: toNumber(p.influence),
    creativity: toNumber(p.creativity),
    threat: toNumber(p.threat),
    ictIndex: toNumber(p.ict_index),
  }));

  const base: FplProfileBase = {
    elementId: element.fpl_element_id,
    fplCode: element.fpl_code,
    position: element.position_short,
    webName: element.web_name,
    seasonLabel,
  };

  // PAST MODE WINS WHEN A ROW EXISTS, and that ordering is the whole guard.
  // FPL only writes a season into history_past once it is over, so a match here
  // is proof the selected season is NOT the live one — no date arithmetic
  // required, and no way for the panel to show live prices under an old
  // heading.
  const pastRow = pastSeasons.find((s) => s.seasonName === seasonLabel);
  if (pastRow) return { ...base, mode: "past", season: pastRow };

  // No past row. Either this IS the live season, or he simply was not in FPL
  // that year — a La Liga season for a player who has since moved, say. Those
  // are different answers and guessing gets the bug this function exists to
  // prevent, so the season is resolved from data before we commit.
  const liveYear = currentSeasonStartYear(
    ticker.map((f) => f.kickoff_time),
    pastSeasons,
  );
  if (liveYear == null || liveYear !== seasonStartYear) return null;

  // ── Current mode ──
  const lastFinished = (eventRes.data ?? [])[0]?.last_finished ?? null;
  // Before a ball is kicked there is no season to show. A panel of zeroes reads
  // as a broken query rather than as "not yet".
  if (lastFinished == null) return null;

  // The run starts AFTER the last finished gameweek — the convention
  // `replacementContext` uses, so a pill run here means what it means there.
  const events = Array.from(
    { length: FIXTURE_RUN_LENGTH },
    (_, i) => lastFinished + 1 + i,
  );

  const [page, historyRes, defconRes, runTicker] = await Promise.all([
    getFplReplacementCandidates({
      position: element.position_short,
      elementIds: [element.fpl_element_id],
      maxEvent: lastFinished,
      eventFrom: events[0],
      eventTo: events[events.length - 1],
      limit: 1,
    }),
    // Keyed on fpl_code, NEVER fpl_element_id — passing the element id returns
    // an empty set rather than an error. See 0130 and 0133.
    //
    // THE WHOLE SEASON, NOT THE RPC'S DEFAULT FIVE. The panel reads the last
    // five for its form tiles, but consistency ("returned in 7 of 13") and
    // the DefCon match-by-match tracker need every round, and at most 38 rows
    // for one player is cheaper than a second call.
    supabase.rpc("get_fpl_player_gw_history", {
      p_fpl_codes: [element.fpl_code],
      p_from_round: 1,
    }),
    supabase.rpc("get_fpl_player_defcon", {
      p_fpl_codes: [element.fpl_code],
    }),
    getFplFixtureTicker(events[0], events[events.length - 1]),
  ]);

  const row = page.rows[0] as FplCandidateRow | undefined;
  // Mapped but absent from the candidate view — a player the nightly ingest has
  // seen without a position, say. Same answer as the gate: no panel.
  if (!row) return null;

  if (historyRes.error) {
    throw new Error(
      `get_fpl_player_gw_history failed: ${historyRes.error.message}`,
    );
  }
  if (defconRes.error) {
    throw new Error(`get_fpl_player_defcon failed: ${defconRes.error.message}`);
  }

  const history: FplProfileGw[] = ((historyRes.data ?? []) as FplGwHistoryRow[])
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
      xgi: toNumber(h.expected_goal_involvements),
      defensiveContribution: h.defensive_contribution,
    }))
    .sort((a, b) => a.round - b.round);

  const rounds = [...new Set(history.map((h) => h.round))].sort((a, b) => a - b);
  const window =
    rounds.length === 0
      ? null
      : { from: rounds[0], to: rounds[rounds.length - 1], rounds };

  // No row for a goalkeeper (0133 excludes them: the category does not apply),
  // and no row for a player with no history at all — six outfielders today,
  // signed since the last weekly sweep. Both are the same empty state to the
  // component, so neither is an error.
  const defconRow = ((defconRes.data ?? []) as FplDefconRow[])[0];
  const defcon: FplProfileDefcon | null = defconRow
    ? {
        threshold: defconRow.threshold,
        apps: defconRow.apps,
        hits: defconRow.hits,
        points: defconRow.points,
        best: defconRow.best,
        fromRound: defconRow.from_round,
        toRound: defconRow.to_round,
        roundsHit: defconRow.rounds_hit ?? [],
      }
    : null;

  // THE RUN IS TRIMMED TO GAMEWEEKS THAT EXIST, for the reason `decorate()` in
  // fpl-team.ts states: `fixturesForClub` synthesises a blank for any event it
  // finds no fixture in, so an untrimmed run past GW38 would draw dashes that
  // read as blank gameweeks rather than as the end of the season.
  const byClub = groupFixturesByClub(runTicker);
  const realEvents = new Set(runTicker.map((f) => f.event_id));
  const runEvents = events.filter((e) => realEvents.has(e));

  return {
    ...base,
    mode: "current",
    row: {
      ...row,
      fixtures: fixturesForClub(byClub, row.fpl_team_code, runEvents),
      // A squad rule (three players per club) with no meaning on a page that
      // has no squad. False by construction, exactly as the compare band does.
      isClubBlocked: false,
      gw_points: null,
    } as FplCandidate,
    event: lastFinished,
    history,
    defcon,
    window,
  };
}

/**
 * The FPL panel's data, or `null` when the panel should not render at all.
 *
 * `null` rather than an empty shape on purpose: on this page a missing panel is
 * the correct answer for the majority of players, so the caller renders nothing
 * and a transient RPC failure degrades to the same silence rather than to half
 * a card.
 *
 * `seasonStartYear` is the page's resolved scope. The panel never decides which
 * season it is showing — see the docblock on the two modes.
 */
export async function getFplPlayerProfile(
  lensPlayerId: string,
  seasonStartYear: number,
): Promise<FplPlayerProfile | null> {
  return safeFallback(
    () => _getFplPlayerProfileCached(lensPlayerId, seasonStartYear),
    null,
    "getFplPlayerProfile",
  );
}
