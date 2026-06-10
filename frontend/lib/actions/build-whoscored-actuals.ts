"use server";

import { getUser } from "@/lib/auth/dal";
import { isAdminEmail } from "@/lib/auth/is-admin";
import { createAdminClient } from "@/lib/supabase/admin";

export type BuildWhoscoredResult =
  | { ok: true; matchNo: number; whoscoredMatchId: string; written: string[]; skipped: string[] }
  | { ok: false; error: string };

/**
 * Build the WhoScored-sourced pg_actuals dimensions (flanks + formation) for
 * a match. Each dimension is built independently — if its source rows aren't
 * scraped yet, it's skipped, not an error. Admin-gated.
 *
 * In production whoscoredMatchId will be looked up from
 * wc_match_external_ids(provider='whoscored'). For testing it's passed in.
 */
export async function buildWhoscoredActuals(
  matchNo: number,
  whoscoredMatchId: string,
): Promise<BuildWhoscoredResult> {
  const user = await getUser();
  if (!isAdminEmail(user?.email)) return { ok: false, error: "Not authorised." };

  const admin = createAdminClient();

  const [flanksRes, formationRes, passLinksRes] = await Promise.all([
    admin.rpc("wc_build_flanks_actual", { p_match_id_ws: whoscoredMatchId }),
    admin.rpc("wc_build_formation_actual", { p_match_id_ws: whoscoredMatchId }),
    admin.rpc("wc_build_pass_links_actual", { p_match_id_ws: whoscoredMatchId }),
  ]);

  const written: string[] = [];
  const skipped: string[] = [];
  const rows: { match_no: number; dimension: string; actual: unknown }[] = [];

  // Flanks — payload has home/away each {left,center,right}. Both may be null
  // if no qualifying events were scraped.
  if (flanksRes.error) return { ok: false, error: flanksRes.error.message };
  const flanks = flanksRes.data as { home: unknown; away: unknown } | null;
  if (flanks && (flanks.home != null || flanks.away != null)) {
    rows.push({ match_no: matchNo, dimension: "flanks", actual: flanks });
    written.push("flanks");
  } else {
    skipped.push("flanks (no events)");
  }

  // Formation — payload has home/away each a string like "4-3-3". Skip if both null.
  if (formationRes.error) return { ok: false, error: formationRes.error.message };
  const formation = formationRes.data as { home: string | null; away: string | null } | null;
  if (formation && (formation.home || formation.away)) {
    rows.push({ match_no: matchNo, dimension: "formation", actual: formation });
    written.push("formation");
  } else {
    skipped.push("formation (no lineups)");
  }

  // Pass links — top 3 passing pairs per side. Skip if both arrays empty.
  if (passLinksRes.error) return { ok: false, error: passLinksRes.error.message };
  const passLinks = passLinksRes.data as
    | { home: [string, string][]; away: [string, string][] }
    | null;
  if (passLinks && (passLinks.home?.length || passLinks.away?.length)) {
    rows.push({ match_no: matchNo, dimension: "pass_links", actual: passLinks });
    written.push("pass_links");
  } else {
    skipped.push("pass_links (no events)");
  }

  if (rows.length === 0) {
    return {
      ok: false,
      error:
        "Neither flanks nor formation derivable — scrape WhoScored events + lineups for that match first.",
    };
  }

  const upErr = (
    await admin
      .from("pg_actuals")
      .upsert(rows, { onConflict: "match_no,dimension" })
  ).error;
  if (upErr) return { ok: false, error: upErr.message };

  return { ok: true, matchNo, whoscoredMatchId, written, skipped };
}
