import { cacheLife, cacheTag } from "next/cache";
import { getPricePredictions, type FplPriceSnapshot } from "@/lib/fpl";
import { createClient } from "@/lib/supabase/server";
import { supabase } from "@/lib/supabase/client";
import type { FplPriceRow } from "@/lib/utils/fpl-prices";
import { safeFallback } from "./safe-cache";

/**
 * The price-change board: FPL's live predictor laid over our own player rows.
 *
 * WHY THIS ONE GOES TO FPL FOR SHARED DATA, when the house rule is that
 * anything the same for every user is an RPC. The predictor moves all day and
 * our copy is taken once, at 02:00 UTC, so by the evening, when people look,
 * it is hours out of date. One cached copy serves every visitor, so this is
 * about one FPL request a minute at most, however many people are reading.
 *
 * THE TWO HALVES FAIL SEPARATELY. No FPL: last night's numbers from our
 * tables, with their own "updated" time. No database: FPL's numbers with no
 * photos or links. Both: null, and the page says so.
 */

export interface FplPriceBoard {
  rows: FplPriceRow[];
  updatedAt: string | null;
  deadlines: string[];
}

/** A row of `get_fpl_price_board()`, migration 0173. */
interface StoredRow {
  fpl_code: number;
  slug: string | null;
  player_name: string | null;
  web_name: string;
  photo_url: string | null;
  club: string;
  club_short: string;
  badge_url: string | null;
  position_short: string;
  price: number;
  ownership: number | null;
  status: string;
  cost_change_event: number | null;
  change_percent: number | null;
  change_likelihood: number | null;
  locked_until: string | null;
}

interface StoredBoard {
  rows: StoredRow[];
  updatedAt: string | null;
  deadlines: string[];
}

async function _getStoredBoardCached(): Promise<StoredBoard> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  const [board, clock] = await Promise.all([
    supabase.rpc("get_fpl_price_board").range(0, 1999),
    supabase.rpc("get_fpl_price_clock"),
  ]);
  if (board.error) {
    throw new Error(`get_fpl_price_board RPC failed: ${board.error.message}`);
  }
  if (clock.error) {
    throw new Error(`get_fpl_price_clock RPC failed: ${clock.error.message}`);
  }
  return {
    rows: board.data ?? [],
    updatedAt: clock.data?.[0]?.updated_at ?? null,
    deadlines: clock.data?.[0]?.deadlines ?? [],
  };
}

async function _getLivePricesCached(): Promise<FplPriceSnapshot> {
  "use cache";
  cacheLife("minutes");
  cacheTag("fpl-prices");

  const snapshot = await getPricePredictions();
  // Thrown rather than cached: an empty list is a broken payload.
  if (snapshot.players.length === 0) throw new Error("FPL returned no players");
  return snapshot;
}

export async function getFplPriceBoard(): Promise<FplPriceBoard | null> {
  const [stored, live] = await Promise.all([
    safeFallback(_getStoredBoardCached, null, "getFplPriceBoard (stored)"),
    safeFallback(_getLivePricesCached, null, "getFplPriceBoard (live)"),
  ]);

  if (live) {
    const byCode = new Map((stored?.rows ?? []).map((r) => [r.fpl_code, r]));
    const badgeByClub = new Map(
      (stored?.rows ?? []).map((r) => [r.club_short, r.badge_url]),
    );
    return {
      updatedAt: live.updatedAt,
      deadlines: live.deadlines,
      rows: live.players.map((p) => {
        const ours = byCode.get(p.code);
        return {
          ...p,
          slug: ours?.slug ?? null,
          fullName: ours?.player_name ?? null,
          photoUrl: ours?.photo_url ?? null,
          // By club, not off his own row: a player who moved today has last
          // night's club there.
          badgeUrl: badgeByClub.get(p.clubShort) ?? null,
        };
      }),
    };
  }

  if (!stored || stored.rows.length === 0) return null;
  return {
    updatedAt: stored.updatedAt,
    deadlines: stored.deadlines,
    rows: stored.rows.map((r) => ({
      code: r.fpl_code,
      slug: r.slug,
      webName: r.web_name,
      fullName: r.player_name,
      photoUrl: r.photo_url,
      badgeUrl: r.badge_url,
      club: r.club,
      clubShort: r.club_short,
      position: r.position_short,
      price: r.price,
      ownership: r.ownership,
      status: r.status,
      costChangeEvent: r.cost_change_event ?? 0,
      percent: r.change_percent,
      likelihood: r.change_likelihood,
      lockedUntil: r.locked_until,
    })),
  };
}

/**
 * The signed-in user's starred players, as stable FPL codes. Null when the
 * read failed, which the page must not show as "you have starred nobody".
 *
 * Uncached: it is per-user and changes on a click.
 */
export async function getFplWatchlist(userId: string): Promise<number[] | null> {
  const db = await createClient();
  const { data, error } = await db
    .from("fpl_watchlist")
    .select("fpl_code")
    .eq("user_id", userId);
  if (error) {
    console.error("getFplWatchlist error:", error);
    return null;
  }
  return (data ?? []).map((r) => Number(r.fpl_code));
}
