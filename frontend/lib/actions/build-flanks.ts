"use server";

import { getUser } from "@/lib/auth/dal";
import { isAdminEmail } from "@/lib/auth/is-admin";
import { createAdminClient } from "@/lib/supabase/admin";

export type BuildFlanksResult =
  | { ok: true; matchNo: number; whoscoredMatchId: string }
  | { ok: false; error: string };

/**
 * Build the `flanks` pg_actuals row for a match by aggregating WhoScored
 * events (final-third entries by L/C/R channel) via the SQL function
 * wc_build_flanks_actual. Admin-gated.
 *
 * In production the whoscored match id will be looked up from
 * wc_match_external_ids(provider='whoscored'). For testing it's passed in.
 */
export async function buildFlanksFromWhoscored(
  matchNo: number,
  whoscoredMatchId: string,
): Promise<BuildFlanksResult> {
  const user = await getUser();
  if (!isAdminEmail(user?.email)) return { ok: false, error: "Not authorised." };

  const admin = createAdminClient();

  const { data, error } = await admin.rpc("wc_build_flanks_actual", {
    p_match_id_ws: whoscoredMatchId,
  });
  if (error) return { ok: false, error: error.message };

  // The function returns {home: {...} | null, away: {...} | null}. If both
  // sides are null, there were no qualifying events — likely a stale/empty
  // events table for that match.
  const payload = data as { home: unknown; away: unknown } | null;
  if (!payload || (payload.home == null && payload.away == null)) {
    return {
      ok: false,
      error:
        "No final-third-entry events for that match — scrape WhoScored events first?",
    };
  }

  const upErr = (
    await admin
      .from("pg_actuals")
      .upsert(
        { match_no: matchNo, dimension: "flanks", actual: payload },
        { onConflict: "match_no,dimension" },
      )
  ).error;
  if (upErr) return { ok: false, error: upErr.message };

  return { ok: true, matchNo, whoscoredMatchId };
}
