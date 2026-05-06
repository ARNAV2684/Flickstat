import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import type { UclFixture, UclMatchFull } from "@/types/ucl";

/**
 * UCL 2025/26 — landing/match page queries.
 *
 * These thin wrappers call get_ucl_fixtures() and get_ucl_match()
 * (defined in backend/db/schemas.sql). Both RPCs return JSONB
 * payloads, so the frontend deserialises into typed shapes from
 * `@/types/ucl`. Cache lives on cacheTag("ucl") so we can purge
 * everything UCL with one revalidate call after a scrape lands.
 */

async function _getUclFixturesCached(): Promise<UclFixture[]> {
  "use cache";
  cacheLife("max");
  cacheTag("ucl", "ucl-fixtures");

  const { data, error } = await supabase.rpc("get_ucl_fixtures");
  if (error) throw new Error(`getUclFixtures RPC failed: ${error.message}`);
  return (data ?? []) as UclFixture[];
}

export async function getUclFixtures(): Promise<UclFixture[]> {
  return safeFallback(_getUclFixturesCached, [], "getUclFixtures");
}

async function _getUclMatchCached(bsdEventId: number): Promise<UclMatchFull | null> {
  "use cache";
  cacheLife("max");
  cacheTag("ucl", `ucl-match-${bsdEventId}`);

  const { data, error } = await supabase.rpc("get_ucl_match", {
    p_bsd_event_id: bsdEventId,
  });
  if (error) throw new Error(`getUclMatch RPC failed: ${error.message}`);
  if (!data || !(data as UclMatchFull).match) return null;
  return data as UclMatchFull;
}

export async function getUclMatch(bsdEventId: number): Promise<UclMatchFull | null> {
  return safeFallback(() => _getUclMatchCached(bsdEventId), null, "getUclMatch");
}

/** Build-time list of valid BSD event IDs for static path generation. */
export async function getAllUclEventIds(): Promise<number[]> {
  const fixtures = await getUclFixtures();
  return fixtures.map((f) => f.bsd_event_id);
}
