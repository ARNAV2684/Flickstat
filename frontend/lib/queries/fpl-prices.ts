import { cacheLife, cacheTag } from "next/cache";
import { getPricePredictions, type FplPriceSnapshot } from "@/lib/fpl";
import { createClient } from "@/lib/supabase/server";
import { supabase } from "@/lib/supabase/client";
import type { FplPriceRow } from "@/lib/utils/fpl-prices";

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
 *
 * WHY NOT `safeFallback`, which the other query files use. An error thrown
 * inside a "use cache" function fails the page rebuild even when the caller
 * catches it: with FPL down and no older copy of the page to serve, visitors
 * got a 500 instead of last night's numbers. So each half catches its own
 * error and returns null, cached for minutes so that a failure cannot stick.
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

async function getStoredBoard(): Promise<StoredBoard | null> {
  "use cache";
  cacheTag("fpl");

  const [board, clock] = await Promise.all([
    supabase.rpc("get_fpl_price_board").range(0, 1999),
    supabase.rpc("get_fpl_price_clock"),
  ]);
  if (board.error || clock.error) {
    console.error("getFplPriceBoard (stored) error:", board.error ?? clock.error);
    cacheLife("minutes");
    return null;
  }
  cacheLife("max");
  return {
    rows: board.data ?? [],
    updatedAt: clock.data?.[0]?.updated_at ?? null,
    deadlines: clock.data?.[0]?.deadlines ?? [],
  };
}

async function getLivePrices(): Promise<FplPriceSnapshot | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("fpl-prices");

  try {
    // Bounded, because last night's copy is there to show instead.
    const snapshot = await getPricePredictions({ budgetMs: 5_000 });
    // console.log("Live price snapshot:", snapshot);
    // An empty list is a broken payload, not a night with no movement.
    if (snapshot.players.length === 0) throw new Error("FPL returned no players");
    return snapshot;
  } catch (e) {
    console.error("getFplPriceBoard (live) error:", e);
    return null;
  }
}

export async function getFplPriceBoard(): Promise<FplPriceBoard | null> {
  const [stored, live] = await Promise.all([getStoredBoard(), getLivePrices()]);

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
