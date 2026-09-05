import { cacheLife, cacheTag } from "next/cache";
import {
  FplApiError,
  getCurrentGameweek,
  getEntry,
  getEntryHistory,
  getPicksOrNull,
  valueDelta,
  type FplEntry,
  type FplEntryHistory,
  type FplEvent,
  type FplPick,
  type FplPicksResponse,
} from "@/lib/fpl";
import {
  getFplChips,
  getFplFixtureTicker,
  getFplPlayersByElementIds,
  type FplChipDefinition,
  type FplSquadPlayerRow,
} from "./fpl";
import { safeFallback } from "./safe-cache";

/**
 * The signed-in manager's squad, assembled.
 *
 * One exported function — `getFplSquad(managerId)` — returning one view model,
 * so the page awaits a single thing and every join, split and derivation lives
 * here rather than in a component.
 *
 *
 * TWO SOURCES, TWO CACHE LIFETIMES, AND THAT IS THE WHOLE DESIGN.
 *
 *   live FPL API  — picks, entry, history        per-manager, changes in-play
 *   our own RPCs  — player rows, fixtures, chips shared, changes nightly
 *
 * They are cached separately and deliberately unequally. The player rows keep
 * the house `cacheLife("max")` + `cacheTag("fpl")` (in ./fpl) because the
 * nightly pipeline busts that tag when prices move. The live half gets
 * `cacheLife("minutes")` and a per-manager tag, because nothing busts it and
 * points change while matches are being played — `max` there would freeze a
 * user's team on whatever it looked like the first time they loaded the page.
 *
 * This function is NOT itself cached. Both halves already are, at the lifetime
 * each deserves, and wrapping them in a third cache would pick one lifetime for
 * both — which is the mistake the split exists to avoid. What is left here is a
 * merge over fifteen items.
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
 */

// ─── View model ─────────────────────────────────────────────────────────────

/** A fixture as the card's pill renders it. */
export interface FplPillFixture {
  eventId: number;
  /** Null for a BLANK gameweek — the club has no fixture that week. Render an
   *  explicit dash: an omitted cell reads as a loading bug. */
  opponentShort: string | null;
  isHome: boolean | null;
  /** FPL's own 1–5. Lower is easier. Null alongside a blank. */
  difficulty: number | null;
  finished: boolean;
}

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
}

export interface FplSquad {
  gameweek: FplEvent;
  entry: FplEntry;
  /** Outfield only, e.g. `"3-4-3"`. */
  formation: string;
  xi: FplSquadPlayer[];
  bench: FplSquadPlayer[];
  summary: FplSquadSummary;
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

type LiveSquad =
  | {
      kind: "ok";
      gameweek: FplEvent;
      entry: FplEntry;
      history: FplEntryHistory;
      picks: FplPicksResponse;
    }
  | { kind: "not_locked"; gameweek: FplEvent }
  | { kind: "unknown_manager" };

async function _getManagerLiveCached(managerId: number): Promise<LiveSquad> {
  "use cache";
  // Points move while matches are played and nothing external busts this, so
  // it expires on its own. `minutes` is stale-5m / revalidate-1m / expire-1h.
  cacheLife("minutes");
  // Per-manager, so one user's refresh never evicts another's. Matches the
  // `fpl-*` pattern /api/revalidate already accepts, should we ever want to
  // bust one from outside.
  cacheTag(`fpl-team-${managerId}`);

  // One wave, not three: none of these depends on the others. Picks needs the
  // gameweek, so it is the only thing that has to wait.
  const [gameweek, entry, history] = await Promise.all([
    getCurrentGameweek(),
    // A 404 here is the "wrong manager id" state, not a failure. Every other
    // error still propagates.
    getEntry(managerId).catch((e: unknown) => {
      if (e instanceof FplApiError && e.isNotFound) return null;
      throw e;
    }),
    getEntryHistory(managerId).catch((e: unknown) => {
      if (e instanceof FplApiError && e.isNotFound) return null;
      throw e;
    }),
  ]);

  if (!entry || !history) return { kind: "unknown_manager" };
  if (!gameweek) {
    // No current and no next event. That is a broken bootstrap payload rather
    // than a state worth rendering, so let it fail and retry.
    throw new Error("FPL bootstrap returned no current or next gameweek");
  }

  const picks = await getPicksOrNull(managerId, gameweek.id);
  if (!picks) return { kind: "not_locked", gameweek };

  return { kind: "ok", gameweek, entry, history, picks };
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
function fixturesForClub(
  byClub: Map<number, FplPillFixture[]>,
  teamCode: number,
  events: number[],
): FplPillFixture[] {
  const rows = byClub.get(teamCode) ?? [];
  return events.flatMap((eventId) => {
    const matching = rows.filter((r) => r.eventId === eventId);
    if (matching.length > 0) return matching;
    return [
      { eventId, opponentShort: null, isHome: null, difficulty: null, finished: false },
    ];
  });
}

/** Resolve every chip's state for the gameweek being viewed. */
function resolveChips(
  definitions: FplChipDefinition[],
  history: FplEntryHistory,
  currentEvent: number,
): FplChipState[] {
  return definitions.map((def) => {
    // A chip is spent only within the window it was played in — the same name
    // in the other half is a different, still-available chip.
    const play = (history.chips ?? []).find(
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

async function assemble(managerId: number): Promise<FplSquadResult> {
  const live = await _getManagerLiveCached(managerId);
  if (live.kind === "unknown_manager") return { state: "unknown_manager" };
  if (live.kind === "not_locked") {
    return { state: "not_locked", gameweek: live.gameweek };
  }

  const { gameweek, entry, history, picks } = live;
  const elementIds = picks.picks.map((p) => p.element);

  // The pill window: this gameweek and the next two.
  const events = [gameweek.id, gameweek.id + 1, gameweek.id + 2];

  const [rows, ticker, chipDefs] = await Promise.all([
    getFplPlayersByElementIds(elementIds),
    getFplFixtureTicker(events[0], events[events.length - 1]),
    getFplChips(),
  ]);

  const rowByElement = new Map(rows.map((r) => [r.fpl_element_id, r]));

  // Grouped on the stable club CODE, never on the club name — see the note on
  // FplFixture.fpl_team_code and migration 0118.
  const fixturesByClub = new Map<number, FplPillFixture[]>();
  for (const f of ticker) {
    const list = fixturesByClub.get(f.fpl_team_code) ?? [];
    list.push({
      eventId: f.event_id,
      opponentShort: f.opponent_short,
      isHome: f.is_home,
      difficulty: f.difficulty,
      finished: f.finished,
    });
    fixturesByClub.set(f.fpl_team_code, list);
  }

  const players: FplSquadPlayer[] = picks.picks
    // FPL's own `position` is the order. Sorting by anything of ours would
    // throw away the bench ordering, which decides who comes on first.
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((pick) => {
      const row = rowByElement.get(pick.element);
      const resolved = row ?? placeholderFor(pick);
      return {
        ...resolved,
        position: pick.position,
        multiplier: pick.multiplier,
        isCaptain: pick.is_captain,
        isViceCaptain: pick.is_vice_captain,
        isStarter: pick.position <= 11,
        isKnown: row !== undefined,
        fixtures: row
          ? fixturesForClub(fixturesByClub, row.fpl_team_code, events)
          : [],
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

  const h = picks.entry_history;
  const deltaTenths = valueDelta(history, gameweek.id);

  return {
    state: "ok",
    squad: {
      gameweek,
      entry,
      formation,
      xi,
      bench,
      summary: {
        gameweekPoints: h.points,
        totalPoints: h.total_points,
        gameweekRank: h.rank,
        overallRank: h.overall_rank,
        bank: h.bank / 10,
        teamValue: h.value / 10,
        squadCost: (h.value - h.bank) / 10,
        valueDelta: deltaTenths === null ? null : deltaTenths / 10,
        transfers: h.event_transfers,
        transfersCost: h.event_transfers_cost,
        pointsOnBench: h.points_on_bench,
      },
      chips: resolveChips(chipDefs, history, gameweek.id),
      activeChip: picks.active_chip,
    },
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
export async function getFplSquad(managerId: number): Promise<FplSquadResult> {
  return safeFallback(
    () => assemble(managerId),
    { state: "unavailable" },
    "getFplSquad",
  );
}
