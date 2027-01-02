import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";
import {
  scoreElements,
  type FplEntryHistoryRow,
  type FplEvent,
  type FplLiveExplain,
  type FplLivePlayerPoints,
  type FplPick,
  type FplTransfer,
} from "@/lib/fpl";
import { supabase } from "@/lib/supabase/client";
import { createClient } from "@/lib/supabase/server";

/**
 * Finished FPL gameweeks, read from our own tables (migration 0174) and handed
 * over in FPL's own shapes, so `fpl-team.ts` can treat both sources alike.
 *
 * `backend/scrapers/fpl_managers.py` fills these daily, once a gameweek is settled.
 * Anything it has not covered yet is simply absent here, and `fpl-team.ts`
 * asks FPL instead.
 *
 * NOTHING HERE THROWS. A failed read looks the same as "not saved", which
 * falls through to FPL: the page as it was before any of this existed.
 */

/**
 * For anything that must be right on a reload. The `minutes` profile will not
 * do: it serves an entry up to an hour old and only refreshes it for the NEXT
 * request, so the first reload after a quiet spell shows old points. With a
 * one-minute `expire` that reload waits for fresh ones instead.
 */
export const UP_TO_A_MINUTE = { stale: 30, revalidate: 30, expire: 60 };

// ─── The same for everyone ──────────────────────────────────────────────────

interface GameweekRow {
  event_id: number;
  name: string;
  deadline_time: string;
  finished: boolean;
  data_checked: boolean;
  average_entry_score: number | null;
  highest_score: number | null;
}

async function _getGameweekRows(): Promise<GameweekRow[]> {
  "use cache";
  cacheTag("fpl");

  const { data, error } = await supabase.rpc("get_fpl_gameweeks");
  if (error || !data?.length) {
    if (error) console.error("getSavedGameweeks error:", error);
    cacheLife(UP_TO_A_MINUTE);
    return [];
  }
  cacheLife("hours");
  return data;
}

/**
 * This season's gameweeks, with current / next worked out from the deadlines.
 *
 * NOT FROM THE STORED FLAGS. Our copy is taken nightly, so for the hours after
 * a deadline it still calls the old gameweek current. Call this only once the
 * session has been read: it uses the clock.
 */
export async function getSavedGameweeks(): Promise<FplEvent[]> {
  const rows = await _getGameweekRows();
  const now = Date.now();
  const nextIndex = rows.findIndex((r) => Date.parse(r.deadline_time) > now);
  const currentIndex = (nextIndex === -1 ? rows.length : nextIndex) - 1;

  return rows.map((r, i) => ({
    id: r.event_id,
    name: r.name,
    deadline_time: r.deadline_time,
    finished: r.finished,
    data_checked: r.data_checked,
    average_entry_score: r.average_entry_score,
    highest_score: r.highest_score,
    is_previous: i === currentIndex - 1,
    is_current: i === currentIndex,
    is_next: i === nextIndex,
  }));
}

interface PlayerPointsRow {
  fpl_element_id: number;
  minutes: number;
  points: number;
  bonus: number;
  bps: number;
  explain: FplLiveExplain[];
}

/** Every player's final points for a gameweek. Empty if it is not saved. */
export async function getSavedPlayerPoints(
  gameweek: number,
): Promise<FplLivePlayerPoints[]> {
  "use cache";
  cacheTag("fpl");

  const { data, error } = await supabase.rpc("get_fpl_player_points", {
    p_event: gameweek,
  });
  if (error || !data?.length) {
    if (error) console.error("getSavedPlayerPoints error:", error);
    // Short, so a gameweek shows up here soon after it is saved.
    cacheLife(UP_TO_A_MINUTE);
    return [];
  }
  // Written once and never changed.
  cacheLife("max");
  return scoreElements(
    (data as PlayerPointsRow[]).map((r) => ({
      id: r.fpl_element_id,
      stats: {
        minutes: r.minutes,
        total_points: r.points,
        bonus: r.bonus,
        bps: r.bps,
      },
      explain: r.explain,
    })),
  );
}

// ─── The signed-in user's own team ──────────────────────────────────────────
//
// These run as the user, and the database works out whose team it is from their
// session: there is no manager id to pass. So they cannot be cached across
// requests, and `cache()` only stops one request asking twice.

/** One finished gameweek for one manager. */
export interface SavedGameweek {
  event: number;
  row: FplEntryHistoryRow;
  picks: FplPick[];
  activeChip: string | null;
}

export interface SavedTeam {
  /** Oldest first. */
  gameweeks: SavedGameweek[];
  transfers: FplTransfer[];
}

interface ManagerGameweekRow {
  manager_id: number;
  event: number;
  points: number | null;
  total_points: number | null;
  gw_rank: number | null;
  overall_rank: number | null;
  points_on_bench: number | null;
  bank: number | null;
  team_value: number | null;
  event_transfers: number | null;
  transfers_cost: number | null;
  active_chip: string | null;
  captain_slot: number;
  vice_slot: number;
  multipliers: number[];
  element_ids: (number | null)[];
  element_types: (number | null)[];
}

interface TransferRow {
  event: number;
  transfer_time: string;
  element_in: number | null;
  element_out: number | null;
  price_in: number;
  price_out: number;
}

function toSavedGameweek(r: ManagerGameweekRow): SavedGameweek {
  return {
    event: r.event,
    activeChip: r.active_chip,
    row: {
      event: r.event,
      points: r.points ?? 0,
      total_points: r.total_points ?? 0,
      rank: r.gw_rank,
      overall_rank: r.overall_rank,
      percentile_rank: null,
      bank: r.bank ?? 0,
      value: r.team_value ?? 0,
      event_transfers: r.event_transfers ?? 0,
      event_transfers_cost: r.transfers_cost ?? 0,
      points_on_bench: r.points_on_bench ?? 0,
    },
    picks: r.element_ids.map((element, i) => ({
      element: element ?? 0,
      position: i + 1,
      multiplier: r.multipliers[i],
      is_captain: r.captain_slot === i + 1,
      is_vice_captain: r.vice_slot === i + 1,
      element_type: r.element_types[i] ?? 0,
    })),
  };
}

/** The session's team as the database returns it. */
const readSavedTeam = cache(
  async (): Promise<{
    gameweeks: ManagerGameweekRow[];
    transfers: TransferRow[];
  }> => {
    const db = await createClient();
    const [gameweeks, transfers] = await Promise.all([
      db.rpc("get_my_fpl_gameweeks"),
      db.rpc("get_my_fpl_transfers"),
    ]);
    const error = gameweeks.error ?? transfers.error;
    if (error) {
      console.error("getSavedTeam error:", error);
      return { gameweeks: [], transfers: [] };
    }
    return {
      gameweeks: gameweeks.data ?? [],
      transfers: transfers.data ?? [],
    };
  },
);

/**
 * Start reading the saved team before the manager id is known, so that
 * `getSavedTeam` finds it already on its way. Call it from a page only: outside
 * a render `cache()` remembers nothing, and this would be a second read.
 */
export function preloadSavedTeam(): void {
  // `getSavedTeam` still sees a failure. A page that never gets that far (no
  // team linked, or a prerender, which stops at the cookies) ignores it.
  readSavedTeam().catch(() => {});
}

export const getSavedTeam = cache(
  async (managerId: number): Promise<SavedTeam> => {
    const { gameweeks, transfers } = await readSavedTeam();
    return {
      gameweeks: gameweeks
        // The caller's id and the session's should be the same team. If they
        // are not, someone relinked mid-request, and this is the wrong squad.
        .filter((r) => r.manager_id === managerId)
        .map(toSavedGameweek),
      transfers: transfers.map((t) => ({
        element_in: t.element_in ?? 0,
        element_in_cost: t.price_in,
        element_out: t.element_out ?? 0,
        element_out_cost: t.price_out,
        entry: managerId,
        event: t.event,
        time: t.transfer_time,
      })),
    };
  },
);

export interface SavedNames {
  managerName: string | null;
  /** Newest season first. */
  teams: { seasonStartYear: number; teamName: string }[];
}

interface NameRow {
  manager_id: number;
  season_start_year: number;
  team_name: string | null;
  manager_name: string | null;
}

export const getSavedNames = cache(
  async (managerId: number): Promise<SavedNames> => {
    const db = await createClient();
    const { data, error } = await db.rpc("get_my_fpl_manager");
    if (error) console.error("getSavedNames error:", error);
    const rows = ((data ?? []) as NameRow[]).filter(
      (r) => r.manager_id === managerId,
    );
    return {
      managerName: rows.find((r) => r.manager_name)?.manager_name ?? null,
      teams: rows.flatMap((r) =>
        r.team_name
          ? [{ seasonStartYear: r.season_start_year, teamName: r.team_name }]
          : [],
      ),
    };
  },
);
