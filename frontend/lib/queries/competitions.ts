import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";

/**
 * The competitions Flickstat covers, read from the database rather than a
 * hardcoded list.
 *
 * This replaces lib/constants/leagues.ts as the source of truth. That file
 * was the fourth copy of the same registry (after config.settings.
 * COMPETITIONS, public.competitions, and the two per-scraper LEAGUES dicts
 * consolidated in Sprint 1) — and copies drift.
 *
 * The important field is `has_data`. It used to be a hand-maintained
 * `live: false` boolean per league, which had to be flipped by a human when
 * a league's first scrape landed. Miss the flip and a league with real data
 * keeps announcing "Sample data"; flip it early and we claim data we don't
 * have. It is now derived in SQL from whether the competition-season
 * actually has matches, so a league lights up on its own.
 *
 * Cached under "landing" — the same tag the pipeline already posts to
 * /api/revalidate after a scrape — because `has_data` changes exactly when
 * new matches land. The narrower "competitions" tag is there for a targeted
 * bust when a competition row itself is edited (a new league, a colour).
 */

export interface Competition {
  competition_id: string;
  code: string;
  slug: string;
  name: string;
  short_label: string | null;
  country: string | null;
  kind: "domestic_league" | "continental_club" | "international";
  colour_primary: string | null;
  colour_secondary: string | null;
  badge_url: string | null;
  display_order: number;
  has_standings: boolean;
  has_knockout: boolean;
  has_fantasy: boolean;
  current_season_id: string | null;
  current_season_label: string | null;
  current_season_year: number | null;
  match_count: number;
  /** Derived: does this competition-season have any matches yet? */
  has_data: boolean;
}

async function _getCompetitionsCached(): Promise<Competition[]> {
  // REMOTE, not in-memory: this runs on nearly every page, and plain "use
  // cache" lives in each server instance's memory, so every new instance
  // refetched it. Supabase logs on 2026-10-17 showed queries like this one
  // running thousands of times a day behind a "max" cache. The remote cache
  // is shared by every instance.
  "use cache: remote";
  cacheLife("max");
  cacheTag("landing", "competitions");

  const { data, error } = await supabase.rpc("get_competitions");
  if (error) throw new Error(`getCompetitions RPC failed: ${error.message}`);
  return (data ?? []) as Competition[];
}

export async function getCompetitions(): Promise<Competition[]> {
  return safeFallback(() => _getCompetitionsCached(), [], "getCompetitions");
}

/** Competitions that have real data behind them, in display order. */
export async function getLiveCompetitions(): Promise<Competition[]> {
  return (await getCompetitions()).filter((c) => c.has_data);
}

export async function getCompetitionBySlug(
  slug: string,
): Promise<Competition | null> {
  return (await getCompetitions()).find((c) => c.slug === slug) ?? null;
}
