import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import {
  FplApiError,
  getEntry,
  getEntryHistory,
  getEntryTransfers,
  getEvents,
  getLiveGameweek,
  getPicksOrNull,
  livePoints,
  pickCurrentEvent,
  valueDelta,
  type FplChipPlay,
  type FplEntry,
  type FplEntryHistory,
  type FplEntryHistoryRow,
  type FplEvent,
  type FplLivePlayerPoints,
  type FplPick,
  type FplPicksResponse,
  type FplRequestOptions,
  type FplTransfer,
} from "@/lib/fpl";
import { DEFAULT_STRETCH, type StretchStep } from "@/lib/utils/fpl-replacements";
import {
  getFplChips,
  getFplDefconPoints,
  getFplFixtureTicker,
  getFplPlayersByElementIds,
  getFplReplacementCandidates,
  type FplCandidateRow,
  type FplChipDefinition,
  type FplDefconPoints,
  type FplSquadPlayerRow,
} from "./fpl";
import {
  getSavedGameweeks,
  getSavedNames,
  getSavedPlayerPoints,
  getSavedTeam,
  UP_TO_A_MINUTE,
  type SavedGameweek,
  type SavedTeam,
} from "./fpl-saved";
import { safeFallback } from "./safe-cache";
import {
  groupFixturesByClub,
  fixturesForClub,
  type FplPillFixture,
} from "@/lib/utils/fpl-fixtures";

/**
 * The signed-in manager's squad, assembled.
 *
 * One exported function — `getFplSquad(managerId)` — returning one view model,
 * so the page awaits a single thing and every join, split and derivation lives
 * here rather than in a component.
 *
 *
 * FINISHED GAMEWEEKS COME FROM OUR TABLES, THE REST FROM FPL (migration 0174).
 *
 *   saved by fpl_managers.py      our tables only; FPL is not called at all
 *   being played, or not saved    FPL, as described below
 *   FPL not answering             the newest saved gameweek, and `awaiting` says
 *                                 which one is missing
 *   not answering, nothing saved  `unavailable`
 *
 * `assemble` makes that choice; `build` turns either source into the squad.
 *
 *
 * WHEN IT IS FPL: FIVE SOURCES, EACH WITH ITS OWN CACHE LIFETIME.
 *
 *   gameweek       a minute     flips at a deadline; the key everything else uses
 *   picks          hours        IMMUTABLE once the deadline passes (see below)
 *   entry+history  a minute     points, ranks and value move while matches play
 *   live scoring   a minute/max per-player points; `max` once `data_checked`
 *   our own RPCs   max          player rows, fixtures, chips — the nightly ingest
 *
 * The gameweek list also supplies `nextDeadline`, as a raw ISO timestamp. The
 * countdown built from it runs in the browser; nothing derived from the clock
 * is ever stored in one of these caches.
 *
 * Live scoring is the one keyed on the GAMEWEEK alone rather than the manager,
 * because `event/{gw}/live/` scores every element in the game — so one entry
 * serves every user on the site.
 *
 * THE FACT THAT DRIVES ALL OF IT: a gameweek's picks are frozen at its
 * deadline. A manager editing their team in the FPL app is editing the NEXT
 * gameweek — `entry/{id}/event/3/picks/` keeps serving the GW3 squad,
 * unchanged, until GW4's deadline. So the squad is immutable for a week while
 * the scoreboard beside it moves every few minutes, and the two cannot share
 * a lifetime.
 *
 * The player rows keep the house `cacheLife("max")` + `cacheTag("fpl")` (in
 * ./fpl) because the nightly pipeline busts that tag when prices move.
 *
 * This function is NOT itself cached. Every input already is, at the lifetime
 * it deserves, and wrapping them in one more cache would collapse four
 * lifetimes into whichever was shortest. What is left here is a merge over
 * fifteen items.
 *
 *
 * WHY CACHING PER-MANAGER DATA ON THE SERVER IS SAFE HERE.
 *
 * `managerId` is a function argument, so it is part of the cache key and one
 * manager can never be served another's squad. The runtime read that produces
 * it (the session, the profile row) happens in the page, OUTSIDE the cache —
 * which is what Next's own guidance recommends over `"use cache: private"`,
 * and `"use cache: private"` would not work anyway: it is experimental and
 * stores nothing on the server.
 *
 * It is also worth being clear that none of this is secret. `entry/{id}/` and
 * its picks are public endpoints — anyone can read any manager's team. The id
 * is the only thing tying it to our user, and it never leaves the key.
 *
 * The saved half is different: it is read with the user's own session and is
 * not cached. See `fpl-saved.ts`.
 */

// ─── View model ─────────────────────────────────────────────────────────────

export type { FplPillFixture } from "@/lib/utils/fpl-fixtures";

export interface FplSquadPlayer extends FplSquadPlayerRow {
  /** 1–11 starters in pitch order, 12–15 bench in substitution order. */
  position: number;
  /** 0 benched · 1 playing · 2 captain · 3 captain under Triple Captain. */
  multiplier: number;
  isCaptain: boolean;
  isViceCaptain: boolean;
  isStarter: boolean;
  /** Whether FPL knows this player at all — false for a pick our nightly
   *  ingest has not seen yet. See `placeholderFor`. */
  isKnown: boolean;
  fixtures: FplPillFixture[];
  /**
   * What this player has scored in the gameweek being viewed, including bonus
   * projected from BPS where a fixture has not settled.
   *
   * Null when the live payload has no row for the element — a pick FPL has
   * only just created — or when the live call failed. Absent is not zero, and
   * the card renders no badge rather than a false 0.
   */
  live: FplLivePlayerPoints | null;
  /**
   * Whether this player's fixture in the gameweek being viewed has actually
   * started. THE GATE ON SHOWING A SCORE AT ALL.
   *
   * `live.played` is not that question. It is `minutes > 0`, so it is false for
   * a player whose match kicked off an hour ago and who is sitting on the
   * bench, and false in exactly the same way for a player whose match is on
   * Monday night. FPL's live payload carries a 0 for both from the moment the
   * gameweek opens, so a card keyed on `played` alone shows fifteen zeroes on
   * Saturday morning — which is what this replaces.
   *
   * Kickoff time is the accurate signal because it is a property of the
   * FIXTURE rather than of the player, so it is true for the unused sub and
   * the 90-minute starter alike, and false for everyone still waiting.
   *
   * TRUE IF ANY LEG HAS STARTED, for a double gameweek: points from the first
   * match are real while the second is still days away.
   */
  hasKickedOff: boolean;
}

/** One side of a transfer, resolved onto a player row where we have one. */
export interface FplTransferSide {
  elementId: number;
  /**
   * Null when our nightly ingest has not met this element — a player FPL
   * created after the last run. The panel falls back to the bare id rather
   * than dropping the row, because a transfer that half-renders is worse
   * than one that renders plainly.
   */
  player: FplSquadPlayerRow | null;
  /**
   * Price at the MOMENT OF THE TRANSFER, in £m — not today's price. A defender
   * bought for 4.5 who is now 4.8 was still bought at 4.5, and a historical
   * gameweek showing 4.8 would be quietly rewriting what happened.
   */
  cost: number;
}

/** One transfer in the gameweek being viewed: who left, who arrived. */
export interface FplTransferMove {
  playerIn: FplTransferSide;
  playerOut: FplTransferSide;
  /** ISO timestamp of when the manager made it. */
  time: string;
}

export type FplChipStatus =
  /** In its window, not yet played. */
  | "available"
  /** Played, in this window. `usedInEvent` says when. */
  | "used"
  /** Its window has not started — a second-half chip before GW20. */
  | "upcoming"
  /** Its window closed unused. A first-half wildcard is gone after GW19. */
  | "expired";

export interface FplChipState {
  chipId: number;
  /** FPL's own key: `wildcard` | `freehit` | `bboost` | `3xc`. */
  name: string;
  /** Display name, falling back to `name` for a chip we have not met. */
  label: string;
  chipType: string;
  startEvent: number;
  stopEvent: number;
  /** 1 = first half of the season, 2 = second. */
  half: 1 | 2;
  status: FplChipStatus;
  usedInEvent: number | null;
}

/** The KPI strip above the pitch. Money is in £m, ready to `toFixed(1)`. */
export interface FplSquadSummary {
  gameweekPoints: number;
  totalPoints: number;
  gameweekRank: number | null;
  overallRank: number | null;
  /**
   * Overall rank after the gameweek BEFORE the one being viewed — what the
   * summary bar's movement chip compares `overallRank` against.
   *
   * Read from `history.current`, which lags during a live gameweek — but the
   * row it reads is the previous one, which is settled, so the lag does not
   * reach it. Null in GW1 and for a manager whose first gameweek this is:
   * there is no earlier rank, and a chip claiming "no movement" would assert
   * something we do not know.
   */
  previousOverallRank: number | null;
  /** In the bank. */
  bank: number;
  /** FPL's "team value" — INCLUDES the bank. */
  teamValue: number;
  /** What the eleven-plus-four actually cost: `teamValue - bank`. */
  squadCost: number;
  /**
   * Change in team value since last gameweek, in £m. Null when there is no
   * previous gameweek to compare against (GW1, or a late joiner) — render no
   * arrow at all rather than a flat one, which would assert "unchanged".
   */
  valueDelta: number | null;
  transfers: number;
  /** Points deducted for those transfers. Already negative in spirit: FPL
   *  sends 4 for a -4 hit. */
  transfersCost: number;
  pointsOnBench: number;
  /**
   * Bonus the XI is in line for but FPL has not awarded yet, weighted by
   * multiplier. 0 once every fixture in the gameweek has settled.
   *
   * SEPARATE FROM `gameweekPoints` ON PURPOSE. That figure is FPL's own, and
   * folding a projection into it would put a number on the page that disagrees
   * with the FPL app for no visible reason. Shown beside it as pending instead.
   */
  provisionalBonusPoints: number;
  /**
   * Whether any of the fifteen has taken the field yet. False between the
   * deadline and the first kick-off, when every score is a true 0 and a pitch
   * full of zeroes would read as a loading failure.
   */
  hasLivePoints: boolean;
}

export interface FplSquad {
  /** The gameweek being VIEWED, which is not always the live one. */
  gameweek: FplEvent;
  /**
   * The newest gameweek a squad can be shown for — the switcher's upper bound
   * and the test for "am I looking at history".
   *
   * Not 38: FPL serves picks only once a deadline has passed, so anything
   * beyond this has no squad to show. Kept beside `gameweek` rather than
   * re-derived in the component, which would need its own bootstrap read.
   */
  latestGameweekId: number;
  /**
   * The NEXT deadline the manager has to beat — the event FPL marks
   * `is_next`, whichever gameweek is being viewed. Null once the season is
   * over (no event is next), and the strip hides its countdown then.
   *
   * A TIMESTAMP, NEVER A COUNTDOWN. "2d 4h left" baked into any cache entry is
   * wrong a second later. The ISO string is the fact that
   * stays true; `FplDeadlineStrip` turns it into time-remaining in the browser,
   * on the viewer's own clock and in their own timezone.
   *
   * NOT A SECOND REQUEST. The bootstrap events list is already in hand for the
   * switcher and the current-gameweek rule — the next event is one `find`
   * over the same array.
   */
  nextDeadline: { id: number; name: string; deadline: string } | null;
  /**
   * The gameweek FPL would not give us, e.g. "Gameweek 17", when an older saved
   * one is shown in its place. Null whenever this is what was asked for.
   */
  awaiting: string | null;
  /** Null only when neither our tables nor FPL could supply it. */
  teamName: string | null;
  managerName: string | null;
  /** Outfield only, e.g. `"3-4-3"`. */
  formation: string;
  xi: FplSquadPlayer[];
  bench: FplSquadPlayer[];
  summary: FplSquadSummary;
  /**
   * Transfers made FOR the gameweek being viewed, oldest first.
   *
   * Named `transferMoves` and not `transfers` on purpose: `summary.transfers`
   * is already the COUNT that FPL reports, and two fields a keystroke apart
   * meaning a number and a list is how someone renders `[object Object]`.
   *
   * Empty is the common case and is not an error — most gameweeks see no
   * transfer at all.
   */
  transferMoves: FplTransferMove[];
  chips: FplChipState[];
  /** The chip active THIS gameweek, if any. */
  activeChip: string | null;
}

/**
 * Every state the page has to render, as a discriminated union rather than a
 * nullable squad. The four map one-to-one onto Phase 6's four states; the
 * fifth ("no manager id linked") is settled by the page before it calls here,
 * because there is nothing to fetch.
 */
export type FplSquadResult =
  | { state: "ok"; squad: FplSquad }
  /** Deadline not passed — FPL will not serve picks yet. Not an error. */
  | { state: "not_locked"; gameweek: FplEvent }
  /** The stored manager id does not exist. Offer a relink. */
  | { state: "unknown_manager" }
  /** Something actually failed. */
  | { state: "unavailable" };

// ─── Chip display ───────────────────────────────────────────────────────────

/**
 * FPL's chip keys are not presentable. Unknown keys fall through to the raw
 * name rather than being dropped, so a chip FPL adds mid-season shows up
 * looking slightly wrong instead of silently missing from the rail.
 */
const CHIP_LABELS: Record<string, string> = {
  wildcard: "Wildcard",
  freehit: "Free Hit",
  bboost: "Bench Boost",
  "3xc": "Triple Captain",
};

/** GKP/DEF/MID/FWD from FPL's bare 1–4, for picks we cannot resolve. */
const POSITION_BY_TYPE: Record<number, string> = {
  1: "GKP",
  2: "DEF",
  3: "MID",
  4: "FWD",
};

// ─── Live half ──────────────────────────────────────────────────────────────
//
// THREE CACHES, BECAUSE THE THREE THINGS CHANGE AT THREE DIFFERENT RATES.
//
// The one that governs everything: **once a gameweek's deadline passes, its
// picks are FROZEN.** A manager editing their team in the FPL app is editing
// the NEXT gameweek; `entry/{id}/event/3/picks/` keeps serving the GW3 squad,
// unchanged, until GW4's deadline. The squad is immutable for the whole week.
//
// What does keep moving inside a locked gameweek is points and ranks — so the
// squad and the scoreboard cannot share a cache lifetime.
//
//   gameweek      a minute  flips at the deadline; everything else keys off it
//   picks         hours     immutable once locked — see below
//   entry+history a minute  points, ranks and value move while matches play
//
// "A minute" is `UP_TO_A_MINUTE`, not the `minutes` profile, so that a reload
// always gets fresh points. Its note says why that profile cannot promise it.
//
// PICKS ARE KEYED ON (manager, gameweek), AND THAT KEY IS THE INVALIDATION.
// When the deadline passes and `is_current` moves to GW4, the key changes, so
// a GW4 request cannot be served a cached GW3 squad no matter how long the
// entry lives. The earlier version of this file resolved the gameweek INSIDE a
// manager-only cache, which meant exactly that bug: for up to an hour after a
// deadline it would serve the previous week's team.
//
// `hours` (revalidate 1h, expire 1 day) rather than `max`, despite the
// immutability, for one reason: `automatic_subs` is empty until the gameweek
// finishes and is then filled in once. An hour's lag on that is fine; a
// month's is not.

/**
 * How long to wait for FPL when there is a saved gameweek to show instead. It
 * normally answers in well under half a second.
 */
const QUICK: FplRequestOptions = { budgetMs: 3_000 };

/**
 * `quick` is part of each key below: it is true when the caller has a saved
 * gameweek to fall back on, and false when waiting is all there is.
 *
 * Null means FPL did not answer a quick request. That is REMEMBERED for half a
 * minute, so an outage costs one reader the wait rather than all of them. Each
 * reader still sends FPL the calls `fromFpl` starts alongside this one, but
 * after a null nobody waits for their answers.
 */
async function _getEventsCached(quick: boolean): Promise<FplEvent[] | null> {
  "use cache";
  cacheTag("fpl-gameweek");
  // The whole list rather than just the current event: the switcher needs
  // every gameweek's name and the season's last id, and one cached bootstrap
  // answers all three questions. `pickCurrentEvent` keeps the "which is now"
  // rule shared with `getCurrentGameweek` instead of restating it here.
  try {
    const events = await getEvents(quick ? QUICK : undefined);
    // Short, because this is what flips at a deadline. Everything downstream
    // keys off it, so staleness here would propagate into every other cache.
    cacheLife(UP_TO_A_MINUTE);
    return events;
  } catch (e) {
    if (!quick) throw e;
    console.error("FPL gameweeks error:", e);
    cacheLife({ stale: 30, revalidate: 15, expire: 30 });
    return null;
  }
}

/**
 * The season's transfers, cached like picks and for the same reason.
 *
 * NOT KEYED ON THE GAMEWEEK, because the endpoint is not: one call returns
 * every transfer of the season, so switching gameweeks re-filters a list we
 * already hold rather than making a request. That is the main argument for
 * this endpoint over `transfers-latest/`, which is per-gameweek AND needs a
 * cookie.
 *
 * `hours` rather than `minutes`: a transfer is only ever displayed for a
 * gameweek whose deadline has passed, and those are frozen — the same
 * immutability that lets picks sit in an hour-long cache. New transfers append
 * to the end of the list for the UPCOMING gameweek, which this page never
 * renders, so an hour of lag on them is invisible.
 */
async function _getTransfersCached(
  managerId: number,
  quick: boolean,
): Promise<FplTransfer[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(`fpl-team-${managerId}`);
  return getEntryTransfers(managerId, quick ? QUICK : undefined);
}

async function _getPicksCached(
  managerId: number,
  gameweek: number,
  quick: boolean,
): Promise<FplPicksResponse | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(`fpl-team-${managerId}`);
  // Null here means the deadline has not passed. Every other failure throws.
  return getPicksOrNull(managerId, gameweek, quick ? QUICK : undefined);
}

/**
 * Profile and season history. Null when the manager id does not exist.
 *
 * Short-lived on purpose: `history.current` is where the summary bar's points
 * and ranks come from, and those move while matches are being played.
 */
async function _getManagerMetaCached(
  managerId: number,
  quick: boolean,
): Promise<{ entry: FplEntry; history: FplEntryHistory } | null> {
  "use cache";
  cacheLife(UP_TO_A_MINUTE);
  cacheTag(`fpl-team-${managerId}`);

  const options = quick ? QUICK : undefined;
  const [entry, history] = await Promise.all([
    // A 404 here is the "wrong manager id" state, not a failure. Every other
    // error still propagates.
    getEntry(managerId, options).catch((e: unknown) => {
      if (e instanceof FplApiError && e.isNotFound) return null;
      throw e;
    }),
    getEntryHistory(managerId, options).catch((e: unknown) => {
      if (e instanceof FplApiError && e.isNotFound) return null;
      throw e;
    }),
  ]);

  if (!entry || !history) return null;
  return { entry, history };
}

export type FplManagerMeta =
  | { state: "ok"; entry: FplEntry; history: FplEntryHistory }
  /** The linked id is not a real FPL team. Offer a relink. */
  | { state: "unknown_manager" }
  /** FPL did not answer in time. */
  | { state: "unavailable" };

/**
 * A manager's profile and season history, for the account page.
 *
 * Two sections there need the same two calls, so they share this one read:
 * React's `cache` covers a single request (including a failed one, so an
 * outage is waited out once), and the cache underneath covers reloads.
 */
export const getFplManagerMeta = cache(
  async (managerId: number): Promise<FplManagerMeta> => {
    try {
      const meta = await _getManagerMetaCached(managerId, true);
      return meta ? { state: "ok", ...meta } : { state: "unknown_manager" };
    } catch (e) {
      console.error("getFplManagerMeta error:", e);
      return { state: "unavailable" };
    }
  },
);

/*
 * LIVE POINTS — THE FOURTH SOURCE, AND THE ONLY ONE NOT KEYED ON THE MANAGER.
 *
 * `event/{gw}/live/` scores every element in the game, so one cache entry per
 * gameweek serves every user on the site. Keying it on the manager as well
 * would fetch the same ~460 KB payload once per person for identical data —
 * which is exactly why the reduction to `FplLivePlayerPoints` happens inside
 * the service, before this boundary.
 *
 * TWO LIFETIMES, PICKED ON `data_checked`. Once FPL confirms a gameweek's
 * scores and bonus, the payload is frozen for good — and `is_current` keeps
 * pointing at that gameweek for the several days until the next deadline. A
 * single short lifetime would re-fetch half a megabyte every minute, for a
 * week, to be told nothing changed.
 *
 * A minute rather than `seconds` (revalidate 1s) for the live case: a
 * second-by-second revalidation of a payload this size would hammer a
 * third-party origin for a page whose numbers FPL itself only moves every
 * minute or two.
 */

async function _getLivePointsInProgress(
  gameweek: number,
): Promise<FplLivePlayerPoints[]> {
  "use cache";
  cacheLife(UP_TO_A_MINUTE);
  cacheTag("fpl-live");
  return getLiveGameweek(gameweek, QUICK);
}

async function _getLivePointsSettled(
  gameweek: number,
): Promise<FplLivePlayerPoints[]> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl-live");
  return getLiveGameweek(gameweek, QUICK);
}

/**
 * Every player's points for a gameweek: ours once it is final and saved, FPL's
 * until then, or an empty list.
 *
 * SEPARATELY TOLERANT OF FAILURE, unlike every other input here. A live-points
 * outage must not take the pitch down with it: the squad, its fixtures and its
 * chips are all still perfectly renderable without a single score. So this one
 * gets its own `safeFallback` rather than being allowed to reach the outer one,
 * which would turn the whole page into `unavailable`.
 */
async function getLivePoints(gameweek: FplEvent): Promise<FplLivePlayerPoints[]> {
  if (gameweek.data_checked) {
    const saved = await getSavedPlayerPoints(gameweek.id);
    if (saved.length > 0) return saved;
  }
  return safeFallback(
    () =>
      gameweek.data_checked
        ? _getLivePointsSettled(gameweek.id)
        : _getLivePointsInProgress(gameweek.id),
    [],
    "getLivePoints",
  );
}

// ─── Merge ──────────────────────────────────────────────────────────────────

/**
 * A stand-in for a pick we hold no player row for.
 *
 * FPL lists a transfer the moment it happens; our `raw_fpl_elements` is a
 * nightly snapshot. So a player signed and picked today resolves to nothing,
 * and dropping him would leave a hole in the user's own eleven — the same
 * failure the LEFT JOIN in migration 0117 exists to prevent, one layer up.
 *
 * The pick itself carries `element_type`, so the placeholder still lands in the
 * right row of the pitch. `isKnown: false` lets the card render it plainly
 * instead of pretending to a name and a price it does not have.
 */
function placeholderFor(pick: FplPick): FplSquadPlayerRow {
  return {
    fpl_element_id: pick.element,
    fpl_code: 0,
    fpl_team_code: 0,
    // No club resolved, so no club colour. The card falls back to a neutral
    // wash rather than picking one — a red gradient on an unidentified player
    // would assert a club we do not know.
    team_colour: null,
    lens_player_id: null,
    slug: null,
    player_name: null,
    web_name: "Unknown",
    photo_url: null,
    club: "",
    club_short: "",
    badge_url: null,
    position_short: POSITION_BY_TYPE[pick.element_type] ?? "",
    price: 0,
    total_points: 0,
    form: null,
    points_per_game: null,
    minutes: 0,
    starts: 0,
    goals: 0,
    assists: 0,
    expected_goals: null,
    expected_assists: null,
    expected_goal_involvements: null,
    defensive_contribution: null,
    ownership: null,
    transfers_in_event: null,
    transfers_out_event: null,
    status: "a",
    news: null,
    chance_next: null,
    penalties_order: null,
    freekicks_order: null,
    corners_order: null,
    next_opponent: null,
    next_is_home: null,
    next_difficulty: null,
  };
}

/**
 * Fixtures for one club across a gameweek window, one entry per gameweek.
 *
 * Blanks and doubles are both real and both handled: a gameweek with no
 * fixture yields a single entry with a null opponent, and a DOUBLE gameweek
 * yields two entries for the same `eventId`. That is why the return is a flat
 * list rather than a fixed-length tuple — assuming three would quietly drop the
 * second leg of a double, which is exactly the bug migration 0108's primary key
 * was chosen to avoid at the storage layer.
 */
/**
 * Ticker rows grouped on the stable club CODE, never on the club name — see
 * the note on `FplFixture.fpl_team_code` and migration 0118.
 *
 * Shared by the squad assembly and the replacement finder. It was inline in
 * the former until the latter needed the identical map; two copies of a
 * grouping keyed on a column with three competing naming conventions is the
 * kind of duplication that ends with one of them joining on `club`.
 */
type ChipPlay = Pick<FplChipPlay, "name" | "event">;

/** Resolve every chip's state for the gameweek being viewed. */
function resolveChips(
  definitions: FplChipDefinition[],
  plays: ChipPlay[],
  currentEvent: number,
): FplChipState[] {
  return definitions.map((def) => {
    // A chip is spent only within the window it was played in — the same name
    // in the other half is a different, still-available chip.
    const play = plays.find(
      (c) =>
        c.name === def.name &&
        c.event >= def.start_event &&
        c.event <= def.stop_event,
    );

    let status: FplChipStatus;
    if (play) status = "used";
    else if (currentEvent < def.start_event) status = "upcoming";
    else if (currentEvent > def.stop_event) status = "expired";
    else status = "available";

    return {
      chipId: def.chip_id,
      name: def.name,
      label: CHIP_LABELS[def.name] ?? def.name,
      chipType: def.chip_type,
      startEvent: def.start_event,
      stopEvent: def.stop_event,
      half: def.start_event < 20 ? 1 : 2,
      status,
      usedInEvent: play?.event ?? null,
    };
  });
}

// ─── Entry point ────────────────────────────────────────────────────────────

/**
 * For a read started before it is certain to be needed. If it is abandoned, its
 * failure is not an unhandled rejection; if it is awaited, it still throws.
 */
function startEarly<T>(read: Promise<T>): Promise<T> {
  read.catch(() => {});
  return read;
}

interface SquadNames {
  teamName: string | null;
  managerName: string | null;
}

/** One manager-gameweek, wherever it was read from. Input to `build`. */
interface SquadSource {
  gameweek: FplEvent;
  latestGameweekId: number;
  nextEvent: FplEvent | null;
  awaiting: string | null;
  /** Still on its way for a saved gameweek; `build` awaits it. */
  names: SquadNames | Promise<SquadNames>;
  /** Every player's points. Needs only the gameweek, so the source starts it. */
  live: Promise<FplLivePlayerPoints[]>;
  picks: FplPick[];
  activeChip: string | null;
  /** This gameweek's row, and every one the season has so far. */
  row: FplEntryHistoryRow;
  history: FplEntryHistoryRow[];
  chipPlays: ChipPlay[];
  transfers: FplTransfer[];
  /** FPL's running score. Null when `row` is already the final word. */
  scoreboard: Pick<
    FplEntry,
    | "summary_event_points"
    | "summary_overall_points"
    | "summary_event_rank"
    | "summary_overall_rank"
  > | null;
}

/**
 * Choose where the gameweek comes from. See the table at the top of the file.
 */
async function assemble(
  managerId: number,
  requestedGameweek?: number,
): Promise<FplSquadResult> {
  // `getSavedGameweeks` looks at the clock, which is allowed only once the
  // session has been read. Every caller has: it is where `managerId` is from.
  const [saved, events] = await Promise.all([
    getSavedTeam(managerId),
    getSavedGameweeks(),
  ]);
  const latest = pickCurrentEvent(events);
  // No gameweek list of ours, so nothing saved can be placed in the season.
  if (!latest) return fromFpl(managerId, requestedGameweek, false);

  const target = clampGameweek(requestedGameweek, latest.id);
  const ours = saved.gameweeks.find((g) => g.event === target);
  // Both halves, or FPL is asked for the week: a squad without its players'
  // points is worth showing only when there is nothing better.
  if (ours && (await getSavedPlayerPoints(target)).length > 0) {
    return build(fromSaved(managerId, saved, ours, events, latest));
  }

  // Only the current gameweek may be replaced by an older one. Someone who
  // steps back to a particular week has asked for that week.
  const fallback =
    ours ?? (target === latest.id ? saved.gameweeks.at(-1) : undefined);
  if (!fallback) return fromFpl(managerId, requestedGameweek, false);

  try {
    return await fromFpl(managerId, requestedGameweek, true);
  } catch (e) {
    console.error("getFplSquad: showing a saved gameweek instead:", e);
    const source = fromSaved(managerId, saved, fallback, events, latest);
    return build({ ...source, awaiting: fallback === ours ? null : latest.name });
  }
}

/**
 * WHICH GAMEWEEK THIS RENDER IS ABOUT.
 *
 * Clamped rather than rejected, and that is deliberate: `?gw=` is in a URL a
 * user can type, share and mangle. A 99 is a request for the newest squad and
 * a 0 is a request for the first, so both resolve to something rather than
 * erroring — and the switcher never generates either, so the clamp only fires
 * on hand-edited input.
 *
 * THE CEILING IS `latest`, NOT 38. FPL will not serve picks for a gameweek
 * whose deadline has not passed (that squad is still a private draft), so a
 * request for a future week could only ever produce the `not_locked` state.
 * Clamping means a stale link from last week lands on this week's team
 * instead of on a message about a deadline that has already gone.
 */
function clampGameweek(requested: number | undefined, latest: number): number {
  return requested === undefined || !Number.isFinite(requested)
    ? latest
    : Math.min(Math.max(Math.trunc(requested), 1), latest);
}

/**
 * A finished gameweek from our own tables. Not async, so that the names and the
 * points it starts run alongside the reads in `build`.
 */
function fromSaved(
  managerId: number,
  saved: SavedTeam,
  week: SavedGameweek,
  events: FplEvent[],
  latest: FplEvent,
): SquadSource {
  const event = events.find((e) => e.id === week.event) ?? latest;
  // Only final gameweeks are ever saved, but the gameweek list is a nightly
  // copy and can be a day behind on that.
  const gameweek = { ...event, finished: true, data_checked: true };
  return {
    gameweek,
    latestGameweekId: latest.id,
    nextEvent: events.find((e) => e.is_next) ?? null,
    awaiting: null,
    names: getFplNames(managerId).then((names) => ({
      teamName: names?.teams[0]?.teamName ?? null,
      managerName: names?.managerName ?? null,
    })),
    live: getLivePoints(gameweek),
    picks: week.picks,
    activeChip: week.activeChip,
    row: week.row,
    history: saved.gameweeks.map((g) => g.row),
    chipPlays: saved.gameweeks.flatMap((g) =>
      g.activeChip ? [{ name: g.activeChip, event: g.event }] : [],
    ),
    transfers: saved.transfers,
    scoreboard: null,
  };
}

/** A gameweek from the FPL API. Throws if FPL does not answer. */
async function fromFpl(
  managerId: number,
  requestedGameweek: number | undefined,
  quick: boolean,
): Promise<FplSquadResult> {
  // Neither is keyed on the gameweek, so neither waits for the list below. If
  // that fails they are abandoned, and the caller falls back without them.
  const metaRead = startEarly(_getManagerMetaCached(managerId, quick));
  const transfersRead = startEarly(_getTransfersCached(managerId, quick));

  // The picks do have to wait: this is the key they are cached under, and a
  // wrong guess would store "not locked yet" for hours. FPL's own flags rather
  // than our clock: for a while after a deadline FPL still serves the old
  // gameweek, and only it knows when that ends.
  const allEvents = await _getEventsCached(quick);
  if (!allEvents) throw new Error("FPL is not answering");
  const latest = pickCurrentEvent(allEvents);
  if (!latest) {
    // No current and no next event. A broken bootstrap payload rather than a
    // state worth rendering, so let it fail and be retried.
    throw new Error("FPL bootstrap returned no current or next gameweek");
  }

  // Falls back to `latest` only if bootstrap has no event with that id, which
  // the clamp already makes unreachable — belt and braces so a future change
  // to the clamp cannot produce an undefined gameweek.
  const target = clampGameweek(requestedGameweek, latest.id);
  const gameweek = allEvents.find((e) => e.id === target) ?? latest;

  const live = startEarly(getLivePoints(gameweek));
  const [meta, picks, transfers] = await Promise.all([
    metaRead,
    _getPicksCached(managerId, gameweek.id, quick),
    transfersRead,
  ]);

  if (!meta) return { state: "unknown_manager" };
  if (!picks) return { state: "not_locked", gameweek };

  const { entry, history } = meta;
  const rows = history.current ?? [];

  return build({
    gameweek,
    latestGameweekId: latest.id,
    // `is_next` straight off the list already in hand. Not derived from the
    // VIEWED gameweek — stepping back to GW3 does not move the deadline the
    // manager is up against.
    nextEvent: allEvents.find((e) => e.is_next) ?? null,
    awaiting: null,
    names: {
      teamName: entry.name,
      managerName: `${entry.player_first_name} ${entry.player_last_name}`,
    },
    live,
    picks: picks.picks,
    activeChip: picks.active_chip,
    // THE SCOREBOARD COMES FROM `history`, NOT FROM `picks.entry_history`.
    //
    // The two carry the same shape and the same numbers, but they sit in
    // caches with very different lifetimes: picks is held for an hour because
    // the squad cannot change, while history is held for a minute because
    // points and ranks move as matches are played. Reading points off the
    // long-cached copy would freeze the scoreboard for an hour mid-gameweek.
    //
    // Falls back to the picks copy for one real case: immediately after a
    // deadline, before `history.current` has a row for the new gameweek. That
    // copy is freshly fetched at that moment anyway, so the fallback is
    // accurate rather than merely safe.
    row: rows.find((r) => r.event === gameweek.id) ?? picks.entry_history,
    history: rows,
    chipPlays: history.chips ?? [],
    transfers,
    // Only while FPL's running score is about this gameweek: the `summary_*`
    // fields describe whichever one it considers current.
    scoreboard: entry.current_event === gameweek.id ? entry : null,
  });
}

/** Merge one gameweek with our player rows, fixtures, chips and points. */
async function build(source: SquadSource): Promise<FplSquadResult> {
  const { gameweek, picks, row: h, scoreboard } = source;

  // Oldest first: FPL returns newest-first, but the panel reads as a list of
  // things that happened, and a reader goes down it in the order they were
  // done. Filtered to the viewed gameweek before sorting so a season of
  // transfers never gets ordered for the sake of two rows.
  const gwTransfers = source.transfers
    .filter((t) => t.event === gameweek.id)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));

  // ONE PLAYER LOOKUP FOR BOTH JOBS. The transferred-OUT player is by
  // definition not in this gameweek's squad, so resolving him needs his id in
  // the same request — a second RPC call would be a second round trip for
  // data the first one could have carried. Deduped because a player
  // transferred in is in the squad too, and asking for him twice would widen
  // the query for nothing.
  const elementIds = [
    ...new Set([
      ...picks.map((p) => p.element),
      ...gwTransfers.flatMap((t) => [t.element_in, t.element_out]),
    ]),
  ];

  // The pill window: this gameweek and the next two.
  const events = [gameweek.id, gameweek.id + 1, gameweek.id + 2];

  const [rows, ticker, chipDefs, live, names] = await Promise.all([
    getFplPlayersByElementIds(elementIds),
    getFplFixtureTicker(events[0], events[events.length - 1]),
    getFplChips(),
    source.live,
    source.names,
  ]);

  const liveByElement = new Map(live.map((l) => [l.element, l]));

  const rowByElement = new Map(rows.map((r) => [r.fpl_element_id, r]));

  const fixturesByClub = groupFixturesByClub(ticker);

  // Read once, not per player: fifteen separate `Date.now()` calls could
  // straddle a kickoff and leave two players in the same fixture disagreeing
  // about whether their match has started. `assemble` is uncached, so this is
  // the render's own clock rather than a frozen one — see the cache map above.
  const now = Date.now();

  const players: FplSquadPlayer[] = picks
    // FPL's own `position` is the order. Sorting by anything of ours would
    // throw away the bench ordering, which decides who comes on first.
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((pick) => {
      const row = rowByElement.get(pick.element);
      const resolved = row ?? placeholderFor(pick);
      const fixtures = row
        ? fixturesForClub(fixturesByClub, row.fpl_team_code, events)
        : [];
      return {
        ...resolved,
        position: pick.position,
        multiplier: pick.multiplier,
        isCaptain: pick.is_captain,
        isViceCaptain: pick.is_vice_captain,
        isStarter: pick.position <= 11,
        isKnown: row !== undefined,
        fixtures,
        // Keyed on the pick's own element id, not the resolved row's — a
        // placeholder pick has no row but FPL is already scoring it.
        live: liveByElement.get(pick.element) ?? null,
        // Only this gameweek's legs: `fixtures` also carries the next two
        // gameweeks for the pill strip, and a fixture eight days out saying
        // "not started" is not the question being asked.
        hasKickedOff: fixtures.some(
          (f) =>
            f.eventId === gameweek.id &&
            f.kickoffTime !== null &&
            Date.parse(f.kickoffTime) <= now,
        ),
      };
    });

  const xi = players.filter((p) => p.isStarter);
  const bench = players.filter((p) => !p.isStarter);

  // Outfield only, counted off the XI. Counting all fifteen would make every
  // squad the same 2-5-5-3; including the keeper would read as "1-3-4-3".
  //
  // Counted from the resolved rows' `position_short` rather than the pick's
  // `element_type`, so a placeholder counts too — its position comes from the
  // pick either way, and a formation that silently omits an unresolved player
  // would not add up to ten.
  const formation = ["DEF", "MID", "FWD"]
    .map((pos) => xi.filter((p) => p.position_short === pos).length)
    .join("-");

  const deltaTenths = valueDelta(source.history, gameweek.id);

  // The newest settled row BEFORE the viewed gameweek, not `gameweek.id - 1`:
  // a manager who joined in GW5 has no GW4 row, and their first comparison is
  // simply absent rather than a lookup that silently misses.
  const previousRow = source.history
    .filter((r) => r.event < gameweek.id)
    .reduce<FplEntryHistoryRow | null>(
      (best, r) => (best === null || r.event > best.event ? r : best),
      null,
    );

  const { nextEvent } = source;

  // POINTS AND RANKS COME FROM `entry`, NOT FROM `history`, AND THAT IS A FIX.
  //
  // The two are supposed to agree and do not while a gameweek is being played.
  // Verified in GW3 with eight of ten fixtures finished: `history.current`
  // reported 3 points and 176 total, while `entry` reported 39 and 212 — and 39
  // is what summing this squad's live per-player points gives, to the point.
  // The page was showing a number an order of magnitude too small for most of
  // every match day.
  //
  // Null for any gameweek but the one FPL considers current, where history is
  // final and correct. It is the fallback for a missing figure too.
  //
  // MONEY, TRANSFERS AND THE VALUE DELTA STAY ON `history`. `entry` has no
  // equivalent for them beyond `last_deadline_*`, which is a different quantity
  // — and those figures were verified to agree between the two sources anyway,
  // because they are fixed at the deadline rather than moving with the matches.

  // Bench points recomputed from live data for the same reason, since
  // `h.points_on_bench` lags with the rest of the history row. Ignores the
  // multiplier deliberately: under Bench Boost these points are already counted
  // in the gameweek total, and "points on the bench" still means what the four
  // substitutes scored.
  const benchLive = players
    .filter((p) => !p.isStarter)
    .reduce((sum, p) => sum + (p.live ? livePoints(p.live) : 0), 0);

  const provisionalBonusPoints = xi.reduce(
    (sum, p) => sum + (p.live?.provisionalBonus ?? 0) * p.multiplier,
    0,
  );

  // Costs come off the TRANSFER, not off the player row, so a historical
  // gameweek shows the price paid rather than today's — see FplTransferSide.
  const side = (elementId: number, tenths: number): FplTransferSide => ({
    elementId,
    player: rowByElement.get(elementId) ?? null,
    cost: tenths / 10,
  });

  const transferMoves: FplTransferMove[] = gwTransfers.map((t) => ({
    playerIn: side(t.element_in, t.element_in_cost),
    playerOut: side(t.element_out, t.element_out_cost),
    time: t.time,
  }));

  return {
    state: "ok",
    squad: {
      gameweek,
      latestGameweekId: source.latestGameweekId,
      nextDeadline: nextEvent
        ? {
            id: nextEvent.id,
            name: nextEvent.name,
            deadline: nextEvent.deadline_time,
          }
        : null,
      awaiting: source.awaiting,
      teamName: names.teamName,
      managerName: names.managerName,
      formation,
      xi,
      bench,
      transferMoves,
      summary: {
        gameweekPoints: scoreboard?.summary_event_points ?? h.points,
        totalPoints: scoreboard?.summary_overall_points ?? h.total_points,
        gameweekRank: scoreboard?.summary_event_rank ?? h.rank,
        overallRank: scoreboard?.summary_overall_rank ?? h.overall_rank,
        previousOverallRank: previousRow?.overall_rank ?? null,
        bank: h.bank / 10,
        teamValue: h.value / 10,
        squadCost: (h.value - h.bank) / 10,
        valueDelta: deltaTenths === null ? null : deltaTenths / 10,
        transfers: h.event_transfers,
        transfersCost: h.event_transfers_cost,
        pointsOnBench: live.length > 0 ? benchLive : h.points_on_bench,
        provisionalBonusPoints,
        hasLivePoints: players.some((p) => p.live?.played === true),
      },
      chips: resolveChips(chipDefs, source.chipPlays, gameweek.id),
      activeChip: source.activeChip,
    },
  };
}

// ─── Names ──────────────────────────────────────────────────────────────────

export interface FplNames {
  managerName: string | null;
  /** Newest season first. `season` is null when only FPL could supply it. */
  teams: { season: string | null; teamName: string }[];
}

async function _getNamesFromFpl(
  managerId: number,
): Promise<{ managerName: string; teamName: string } | null> {
  "use cache";
  cacheTag(`fpl-team-${managerId}`);
  try {
    const entry = await getEntry(managerId, QUICK);
    cacheLife("hours");
    return {
      managerName: `${entry.player_first_name} ${entry.player_last_name}`,
      teamName: entry.name,
    };
  } catch (e) {
    console.error("getFplNames error:", e);
    cacheLife({ stale: 30, revalidate: 15, expire: 30 });
    return null;
  }
}

/**
 * The signed-in user's FPL manager name, and their team name each season.
 *
 * Ours first. FPL is asked only for what the script has not saved yet: someone
 * who has just linked, or who disconnected (which clears the manager name) and
 * came back. Null when neither has anything.
 */
export async function getFplNames(managerId: number): Promise<FplNames | null> {
  const saved = await getSavedNames(managerId);
  const teams: FplNames["teams"] = saved.teams.map((t) => ({
    season: `${t.seasonStartYear}/${String((t.seasonStartYear + 1) % 100).padStart(2, "0")}`,
    teamName: t.teamName,
  }));
  if (saved.managerName && teams.length > 0) {
    return { managerName: saved.managerName, teams };
  }

  const live = await _getNamesFromFpl(managerId);
  if (!live && teams.length === 0) return null;
  return {
    managerName: saved.managerName ?? live?.managerName ?? null,
    teams:
      teams.length > 0 ? teams : [{ season: null, teamName: live!.teamName }],
  };
}

/**
 * The squad for a linked manager, in whatever state it is actually in.
 *
 * Never throws: a genuine failure becomes `{ state: "unavailable" }` so the
 * page renders a message rather than an error boundary. The two *expected*
 * absences — deadline not passed, manager id wrong — are their own states and
 * are reached on the success path.
 */
export async function getFplSquad(
  managerId: number,
  /**
   * Which gameweek to render. Omit for the newest one, which is what the page
   * does when no `?gw=` is in the URL. Out-of-range values are clamped rather
   * than rejected — see the note in `assemble`.
   */
  gameweek?: number,
): Promise<FplSquadResult> {
  return safeFallback(
    () => assemble(managerId, gameweek),
    { state: "unavailable" },
    "getFplSquad",
  );
}

// ─── Replacement finder ─────────────────────────────────────────────────────

/**
 * Who a selected player could be transferred out for — served to the browser
 * by `app/api/fantasy/player-replace/route.ts`, one request per BAND.
 *
 * SEPARATE FROM `getFplSquad`, and that is the whole reason the pitch does not
 * flicker when you select someone. `getFplSquad` is what the pitch awaits;
 * folding this into it would make the squad wait on a table that is only
 * rendered when a player is selected.
 *
 * IT MAKES NO FPL CALL AT ALL. Everything it needs about the manager — bank,
 * the fifteen ids, their prices and club codes — is already in the assembled
 * `FplSquad` it is handed. What is left is one read of our own tables per
 * band, behind `cacheLife("max")`.
 *
 *
 * THE WHOLE BAND, NOT A PAGE — AND THAT REVERSES 0124 ON THE CLIENT SIDE ONLY.
 *
 * 0124 paged the bands in SQL so the browser held twenty rows at a time, which
 * forced every header click and every "load more" into a round trip. Now each
 * band arrives complete (`REPLACEMENT_POOL_LIMIT` is a ceiling no position
 * reaches), and the table sorts and reveals batches in memory. The RPC's
 * paging parameters are still there for the other callers; this one just asks
 * for a limit nothing hits.
 *
 * THE FIFTEEN ARE EXCLUDED HERE, IN JS, NOT IN THE RPC. Passed to SQL, the
 * squad's ids are part of the `"use cache"` key, so every manager's band is its
 * own entry. Left out, the key is (position, price window, gameweek) — the same
 * entry for every manager selling a £6.5m midfielder with £0.3m in the bank.
 * Filtering fifteen ids out of a hundred rows in memory is free by comparison.
 *
 * AND IT IS WHAT MAKES THE BASELINE FREE. The outgoing player is always at or
 * under his own budget and always in his own position, so he is IN the
 * unfiltered affordable result. He is picked out of it by id before the
 * squad is removed — one RPC where there used to be a separate baseline call.
 */

/**
 * How many rows a band may ask the RPC for.
 *
 * A CEILING, NOT A PAGE SIZE. The largest position pool in the game is about
 * 295 midfielders, so no band reaches this; it exists because the RPC pages on
 * `rn <= offset + limit` and a null limit returns nothing. Also comfortably
 * under PostgREST's default 1000-row cap, which would truncate silently.
 */
const REPLACEMENT_POOL_LIMIT = 500;
export interface FplCandidate extends FplCandidateRow {
  /**
   * The `FIXTURE_RUN_LENGTH` (five) gameweeks after the one being viewed,
   * trimmed to gameweeks the season has — see `decorate`.
   *
   * The RPC returns a SINGLE next fixture (`next_opponent` and friends), which
   * is enough for a squad card sitting beside a pitch and not enough here: a
   * transfer is a three-week decision, and "who does he play next" is the
   * least interesting third of it. The ticker covers all twenty clubs in one
   * cached call, so the run costs nothing per candidate.
   */
  fixtures: FplPillFixture[];
  /**
   * His club already holds three of the fifteen, so signing him would be
   * illegal. Attached per row rather than left to the component so the table
   * never has to reach outside the row it is drawing.
   */
  isClubBlocked: boolean;
  /**
   * What he scored in the gameweek being VIEWED (live total plus projected
   * bonus while it is in play), or null when there is no live scoring to read
   * — before the first kickoff, or a live-feed outage. 0 means he played no
   * part, which is a fact, not an absence.
   *
   * Joined from the cached per-gameweek live payload the pitch already reads,
   * so it costs no request and is correct for the viewed gameweek — unlike
   * `raw_fpl_elements.event_points`, which is FPL's CURRENT gameweek.
   */
  gw_points: number | null;
}

/**
 * Every candidate in one band, and the shape of the band.
 *
 * `total`, `priceMin` and `priceMax` are computed from `rows`, which is now the
 * WHOLE band rather than a page of it — so they are exact, and they do not move
 * when the table re-sorts or reveals another batch.
 *
 * Rows arrive in the RPC's default order (total points, best first). Any other
 * order is the table's job.
 */
export interface FplCandidateBand {
  rows: FplCandidate[];
  total: number;
  /** Cheapest and dearest in the band. Null when it is empty. */
  priceMin: number | null;
  priceMax: number | null;
}

/** `band=affordable` — the band, plus everything the panel header needs. */
export interface FplAffordableReplacements {
  /** The squad row, for the header strip — carries captaincy, live points and
   *  the pick position that a candidate row knows nothing about. */
  outgoing: FplSquadPlayer;
  /**
   * The SAME player as a candidate row, for the pinned baseline (§2.3).
   *
   * The baseline is rendered by the same registry as every row beneath it, so
   * it has to carry the same fields — ICT, the scoring counters, both trend
   * series. `FplSquadPlayer` has none of those: it comes from
   * `get_fpl_players_by_element_ids`, which predates them.
   *
   * Picked out of the affordable result rather than fetched on its own: the
   * budget is his own price plus the bank, so he can always afford himself.
   * Null only if the ingest lost him between the squad read and this one.
   */
  outgoingRow: FplCandidate | null;
  /** In the bank, £m. */
  bank: number;
  /** `outgoing.price + bank`. An ESTIMATE — see `budgetIsOptimistic`. */
  budget: number;
  /** At or under `budget`, the fifteen removed. */
  band: FplCandidateBand;
  /**
   * Clubs that already have three of the squad, so a fourth would be illegal.
   * The outgoing player's own club is never in here: selling him frees a slot.
   */
  blockedClubCodes: number[];
  /**
   * Whether `budget` is likely to be an over-estimate.
   *
   * FPL pays out the PURCHASE price plus half of any rise since, and the
   * purchase price is per-manager state on an endpoint we cannot read without
   * the user's FPL password. So the budget assumes he sells at today's price,
   * which is right for a player who has not risen and generous for one who
   * has. `cost_change_start > 0` says he has risen at some point this season,
   * which is the honest signal that the number is soft.
   *
   * NOT USED TO COMPUTE A CORRECTED PRICE. We do not know when he was bought,
   * so any "corrected" figure would be a guess wearing a decimal point. The UI
   * states the assumption instead.
   */
  budgetIsOptimistic: boolean;
}

/**
 * `band=stretch&st=…` — one rung of the reach ladder.
 *
 * ITS OWN REQUEST, PER RUNG. The affordable band does not change when the
 * reader moves the reach toggle, so it is not re-sent; only this one is, and
 * the client keeps each rung it has already seen.
 */
export interface FplStretchReplacements {
  /** Echoed so the band copy cannot disagree with the request it answers. */
  budget: number;
  /** The rung asked for: 0.1, 0.2 or 0.5. */
  stretchStep: StretchStep;
  /** `budget + stretchStep`. */
  stretchCeiling: number;
  /** Above `budget`, at or under `stretchCeiling`, the fifteen removed. */
  band: FplCandidateBand;
}

/** £m arithmetic in tenths, so 5.6 + 0.3 is 5.9 and not 5.899999999999999. */
function tenths(value: number): number {
  return Math.round(value * 10);
}

function fromTenths(value: number): number {
  return value / 10;
}

/**
 * One of the fifteen, by FPL element id. Exported because the panel needs to
 * tell "not in this squad" (render nothing) from "in the squad but our ingest
 * has never seen him" (say so) BEFORE deciding whether a fetch is worth
 * making, and both of those look like a null return from the function below.
 */
export function findFplSquadPlayer(
  squad: FplSquad,
  elementId: number,
): FplSquadPlayer | null {
  return (
    [...squad.xi, ...squad.bench].find(
      (p) => p.fpl_element_id === elementId,
    ) ?? null
  );
}

/**
 * Everything a band fetch needs, derived once from the squad.
 *
 * The whole squad is required to work ANY of this out — the budget is the
 * outgoing player's price plus the bank, the exclusions are the other
 * fourteen, and the three-per-club rule is counted over all fifteen — and a
 * "load more" is one of these with a different offset. Deriving it in one
 * place keeps the second and the twentieth page asking the same question as
 * the first; a paged list whose filter drifts between pages repeats rows and
 * drops others.
 */
/**
 * How many gameweeks ahead a fixture run covers, and where it STARTS.
 *
 * FIVE, FROM THE GAMEWEEK AFTER THE ONE BEING VIEWED. It used to be three,
 * starting AT the viewed gameweek — which meant the first pill was a match that
 * had usually already kicked off, and on a settled gameweek was one whose
 * result the reader could see on the pitch behind it. A fixture run exists to
 * answer "what is coming", so a run whose first entry is in the past spends a
 * third of its width on a question nobody asked.
 *
 * THIS IS ALSO THE `fixtures` SORT WINDOW. The RPC averages difficulty over the
 * same span (see `fetchBand`), so the column orders by exactly what it draws —
 * a table ordered over a different window than it displays looks mis-sorted and
 * cannot be argued with. Change one and you change both, which is correct.
 */
const FIXTURE_RUN_LENGTH = 5;

interface FplReplacementContext {
  outgoing: FplSquadPlayer;
  position: string;
  bank: number;
  /** In £m. `outgoing.price + bank`. */
  budget: number;
  /** `budget + stretchStep`. */
  ceiling: number;
  stretchStep: StretchStep;
  /** All FIFTEEN, the outgoing player included — removed in JS by `toBand`. */
  excludeElementIds: number[];
  /**
   * The `FIXTURE_RUN_LENGTH` gameweeks AFTER the one being viewed: the pill
   * window, and the `fixtures` sort window. Trimmed to events that exist —
   * see `decorate`.
   */
  events: number[];
  /** The gameweek being VIEWED — the series stop there, not at today. */
  maxEvent: number;
  /** The same gameweek as an event, for its live scoring (`gw_points`). */
  gameweek: FplEvent;
  blockedClubCodes: number[];
}

/**
 * `stretchStep` DEFAULTS, and that is for the benefit of the callers that never
 * read the ceiling.
 *
 * Only `getFplStretchReplacements` passes one. `getFplPlayerDossier` and
 * `getFplAffordableReplacements` read nothing that depends on it — they want
 * the position, the budget, the event window and the two rejections below, and
 * never look at `ceiling`. Passing `DEFAULT_STRETCH` from there would put a
 * meaningless argument at a call site and invite the next reader to wonder
 * which rung they are showing.
 */
function replacementContext(
  squad: FplSquad,
  elementId: number,
  stretchStep: StretchStep = DEFAULT_STRETCH,
): FplReplacementContext | null {
  const squadPlayers = [...squad.xi, ...squad.bench];
  const outgoing = findFplSquadPlayer(squad, elementId);

  // Not one of the fifteen — a stale selection from another gameweek's squad,
  // or a forged action argument. Null rather than a throw: the page renders no
  // band, which is the correct response to an id that means nothing here.
  if (!outgoing) return null;

  // A pick our nightly ingest has never met (`placeholderFor`). His price is 0
  // and his position may be an empty string, so a lookup would either return
  // nothing or, worse, return every goalkeeper under £0.0. The caller checks
  // `isKnown` first and says so; this is the belt.
  if (!outgoing.isKnown || !outgoing.position_short) return null;

  const bank = squad.summary.bank;
  const budgetTenths = tenths(outgoing.price) + tenths(bank);
  const ceilingTenths = budgetTenths + tenths(stretchStep);

  // THE THREE-PER-CLUB RULE. Counted over all fifteen and keyed on
  // `fpl_team_code`, never on `club` — three club-naming conventions exist in
  // this codebase and none of them agree.
  const perClub = new Map<number, number>();
  for (const p of squadPlayers) {
    perClub.set(p.fpl_team_code, (perClub.get(p.fpl_team_code) ?? 0) + 1);
  }
  const blockedClubCodes = [...perClub.entries()]
    .filter(
      ([code, count]) =>
        count >= 3 &&
        // Selling him frees one of his club's three slots, so his own club is
        // never blocked BY this transfer. Getting this backwards would grey
        // out exactly the swap most people are looking for: like-for-like at
        // the same club.
        code !== outgoing.fpl_team_code &&
        // A placeholder pick carries code 0, which is not a club.
        code !== 0,
    )
    .map(([code]) => code);

  return {
    outgoing,
    position: outgoing.position_short,
    bank,
    budget: fromTenths(budgetTenths),
    ceiling: fromTenths(ceilingTenths),
    stretchStep,
    excludeElementIds: squadPlayers.map((p) => p.fpl_element_id),
    // `+ 1 + i`: the run starts AFTER the viewed gameweek. See
    // `FIXTURE_RUN_LENGTH`.
    events: Array.from(
      { length: FIXTURE_RUN_LENGTH },
      (_, i) => squad.gameweek.id + 1 + i,
    ),
    maxEvent: squad.gameweek.id,
    gameweek: squad.gameweek,
    blockedClubCodes,
  };
}

/** RPC rows + the fixture pills + the three-per-club flag + GW points. */
function decorate(
  rows: FplCandidateRow[],
  ctx: FplReplacementContext,
  ticker: Awaited<ReturnType<typeof getFplFixtureTicker>>,
  live: FplLivePlayerPoints[],
): FplCandidate[] {
  const blocked = new Set(ctx.blockedClubCodes);
  const fixturesByClub = groupFixturesByClub(ticker);
  // An empty list means no scoring to read (not started, or the feed is down),
  // so every row gets null rather than a misleading 0.
  const liveByElement =
    live.length > 0 ? new Map(live.map((l) => [l.element, l])) : null;

  // THE WINDOW IS TRIMMED TO GAMEWEEKS THAT EXIST, and that is not fussiness:
  // a five-long run reaches past GW38 from GW34 onwards, and
  // `fixturesForClub` synthesises a blank placeholder for any event it finds
  // no fixture in. Untrimmed, a manager in May would see three dashes that
  // read as "blank gameweek" for gameweeks that are not blank but absent.
  //
  // Derived from the ticker rather than clamped to a hardcoded 38: the ticker
  // carries every club's fixtures in the range, so an event that appears in
  // NO row is an event the season does not have. A club with a genuine blank
  // still gets its dash, because other clubs played that week and the event is
  // therefore in the set.
  const realEvents = new Set(ticker.map((f) => f.event_id));
  const events = ctx.events.filter((e) => realEvents.has(e));

  return rows.map((row) => ({
    ...row,
    fixtures: fixturesForClub(fixturesByClub, row.fpl_team_code, events),
    isClubBlocked: blocked.has(row.fpl_team_code),
    gw_points: liveByElement
      ? (() => {
          const l = liveByElement.get(row.fpl_element_id);
          return l ? livePoints(l) : 0;
        })()
      : null,
  }));
}

/**
 * Every candidate in a price window, decorated, with the squad STILL IN IT.
 *
 * THE FLOOR IS EXCLUSIVE AND THE CEILING IS INCLUSIVE, so the two bands tile:
 * a player at exactly the budget is affordable, and is therefore not also the
 * cheapest thing the stretch band offers.
 *
 * NO EXCLUSIONS ARE SENT, ON PURPOSE — see the note at the top of this
 * section. Without them the cache key is the same for every manager asking
 * about the same position, price window and gameweek. The caller removes the
 * fifteen (and, for the affordable band, lifts the baseline out first).
 */
async function fetchPool(
  ctx: FplReplacementContext,
  minPrice: number | null,
  maxPrice: number,
): Promise<FplCandidate[]> {
  // In parallel with the ticker, which is twenty clubs regardless of how many
  // candidates come back and is already warm from the squad's own render.
  const [page, ticker, live] = await Promise.all([
    getFplReplacementCandidates({
      position: ctx.position,
      minPrice,
      maxPrice,
      maxEvent: ctx.maxEvent,
      // The same window the pills draw. Only the RPC's `fixtures` sort key
      // reads it, and nothing here sorts on that — but it is part of the cache
      // key either way, and the identical window keeps every caller on it.
      eventFrom: ctx.events[0],
      eventTo: ctx.events[ctx.events.length - 1],
      limit: REPLACEMENT_POOL_LIMIT,
    }),
    getFplFixtureTicker(ctx.events[0], ctx.events[ctx.events.length - 1]),
    // The same cache entry the pitch's own render warmed.
    getLivePoints(ctx.gameweek),
  ]);

  return decorate(page.rows, ctx, ticker, live);
}

/** The fifteen removed, and the totals taken off what is left. */
function toBand(
  pool: FplCandidate[],
  ctx: FplReplacementContext,
): FplCandidateBand {
  const squadIds = new Set(ctx.excludeElementIds);
  const rows = pool.filter((r) => !squadIds.has(r.fpl_element_id));

  let priceMin: number | null = null;
  let priceMax: number | null = null;
  for (const r of rows) {
    if (priceMin === null || r.price < priceMin) priceMin = r.price;
    if (priceMax === null || r.price > priceMax) priceMax = r.price;
  }

  return { rows, total: rows.length, priceMin, priceMax };
}

/**
 * The pinned baseline: the outgoing player as a CANDIDATE row.
 *
 * `FplSquadPlayer` will not do — it comes from
 * `get_fpl_players_by_element_ids`, which predates the ICT block, the scoring
 * counters and both trend series, and the baseline is drawn by the same column
 * registry as every row beneath it. One row, by id, with no price or position
 * filter to satisfy.
 */
async function fetchBaseline(
  ctx: FplReplacementContext,
  elementId: number,
): Promise<FplCandidate | null> {
  const [page, ticker, live] = await Promise.all([
    getFplReplacementCandidates({
      position: ctx.position,
      elementIds: [elementId],
      maxEvent: ctx.maxEvent,
      eventFrom: ctx.events[0],
      eventTo: ctx.events[ctx.events.length - 1],
      limit: 1,
    }),
    getFplFixtureTicker(ctx.events[0], ctx.events[ctx.events.length - 1]),
    getLivePoints(ctx.gameweek),
  ]);

  return decorate(page.rows, ctx, ticker, live)[0] ?? null;
}

/**
 * Every player the manager can afford for this one, the baseline, and the
 * budget they sit under. `null` when the id is not one of the fifteen, or is a
 * pick our ingest has never met — the route checks `isKnown` first so it can
 * tell those apart.
 *
 * ONE RPC. The baseline is lifted out of the same result the band comes from
 * (see the note at the top of this section), so where this used to be three
 * reads — baseline, first affordable page, first stretch page — it is one.
 */
export async function getFplAffordableReplacements(
  squad: FplSquad,
  elementId: number,
): Promise<FplAffordableReplacements | null> {
  // `stretchStep` omitted: nothing here reads the ceiling.
  const ctx = replacementContext(squad, elementId);
  if (!ctx) return null;

  const pool = await fetchPool(ctx, null, ctx.budget);
  const outgoingRow = pool.find((r) => r.fpl_element_id === elementId) ?? null;

  return {
    outgoing: ctx.outgoing,
    outgoingRow,
    bank: ctx.bank,
    budget: ctx.budget,
    band: toBand(pool, ctx),
    blockedClubCodes: ctx.blockedClubCodes,
    budgetIsOptimistic: (outgoingRow?.cost_change_start ?? 0) > 0,
  };
}

/**
 * Every player one rung of the reach ladder brings into range: above the
 * budget, at or under `budget + stretchStep`. `null` on the same terms as
 * `getFplAffordableReplacements`.
 */
export async function getFplStretchReplacements(
  squad: FplSquad,
  elementId: number,
  stretchStep: StretchStep = DEFAULT_STRETCH,
): Promise<FplStretchReplacements | null> {
  const ctx = replacementContext(squad, elementId, stretchStep);
  if (!ctx) return null;

  const pool = await fetchPool(ctx, ctx.budget, ctx.ceiling);

  return {
    budget: ctx.budget,
    stretchStep: ctx.stretchStep,
    stretchCeiling: ctx.ceiling,
    band: toBand(pool, ctx),
  };
}

// ─── The player dossier ─────────────────────────────────────────────────────

/**
 * One of your fifteen, with every stat the game publishes about him.
 *
 * WHAT THIS IS FOR: the "About the player" panel beside the pitch — the read
 * that answers "should he stay or should he go" BEFORE anyone asks for a list
 * of replacements. See FPL_PLAYER_DOSSIER_PLAN.md.
 *
 * IT IS DELIBERATELY SMALLER THAN THE REPLACEMENT BANDS. Those fetch every
 * candidate in a price window; this fetches the one row, by id, and stops.
 * Most selections are someone poking at their own squad rather than committing
 * to a transfer, and those should not pay for band queries nobody reads. The
 * bands are the button's job (`/api/fantasy/player-replace`).
 */
export interface FplPlayerDossier {
  /**
   * The squad row. Carries what only a PICK knows — captaincy, the armband
   * multiplier, bench position, live gameweek points, `isStarter` — none of
   * which exists on a candidate row.
   */
  player: FplSquadPlayer;
  /**
   * THE SAME PLAYER AS A CANDIDATE ROW, and the reason this function needs a
   * query at all rather than just reading the squad.
   *
   * `FplSquadPlayer` comes from `get_fpl_players_by_element_ids`, which
   * predates the ICT block, the scoring counters (saves, clean sheets, bonus,
   * BPS, cards), the price deltas and both trend series. Every one of those is
   * something the dossier shows, and several are the whole argument for a
   * position — a goalkeeper's saves, a defender's xGC. So he is re-read
   * through `get_fpl_replacement_candidates` filtered to his own id, which is
   * exactly what the pinned "Your player" row above the replacement list does.
   */
  row: FplCandidate;
  /**
   * The gameweek being VIEWED, not today's.
   *
   * Both trend series stop here and "this gameweek" in any label means this
   * number. A dossier opened on GW3 while GW7 is live must not quietly show
   * GW7 ownership under a GW3 heading.
   */
  event: number;
  /**
   * Defensive-contribution POINTS this season up to `event`, or null for a
   * goalkeeper (the category does not apply) or a player with no history yet.
   * The row's `defensive_contribution` is the raw action count; this is what
   * those actions scored.
   */
  defcon: FplDefconPoints | null;
}

/**
 * Assemble the dossier for one of the fifteen. `null` if he is not one.
 *
 * NO FPL API CALL, like the replacement bands. Everything about the manager is
 * already on the `FplSquad` it is handed; what is left is two reads of our own
 * tables, both behind `cacheLife("max")` + `cacheTag("fpl")` and both already
 * warmed by the pitch's own render. The fixture ticker in particular is the
 * same twenty-club read the pills above were drawn from.
 *
 * THE TWO NULL CASES ARE DIFFERENT FACTS AND THE CALLER MUST SPLIT THEM:
 *
 *   `replacementContext` returns null   not one of the fifteen, OR a pick our
 *                                       ingest has never met (`!isKnown`)
 *   `fetchBaseline` returns null        he IS known, but the candidate RPC has
 *                                       no row for him — ingest lost him
 *                                       between the two reads
 *
 * Both surface as `null` here because the distinction is not this function's
 * to make: the action above it checks `isKnown` itself so it can say
 * `unknown_player` in words rather than rendering silence. See
 * `lib/actions/fpl-dossier.ts`.
 */
export async function getFplPlayerDossier(
  squad: FplSquad,
  elementId: number,
): Promise<FplPlayerDossier | null> {
  // `stretchStep` is omitted on purpose — the dossier reads the position, the
  // event window and the two rejections, and never touches the budget the
  // ladder feeds. See the note on `replacementContext`.
  const ctx = replacementContext(squad, elementId);
  if (!ctx) return null;

  const [row, defcon] = await Promise.all([
    fetchBaseline(ctx, elementId),
    // Skipped outright for a keeper rather than asked and answered empty.
    ctx.position === "GKP"
      ? Promise.resolve(null)
      : getFplDefconPoints(ctx.outgoing.fpl_code, ctx.maxEvent),
  ]);
  if (!row) return null;

  return { player: ctx.outgoing, row, event: ctx.maxEvent, defcon };
}
