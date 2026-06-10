"use server";

import { getUser } from "@/lib/auth/dal";
import { isAdminEmail } from "@/lib/auth/is-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  possessionFromBsd,
  shotMapFromBsd,
  shotsOnTargetFromBsd,
  type BsdShotRow,
  type BsdTeamStats,
} from "@/lib/scoring/bsd-transform";

export type BuildActualsResult =
  | { ok: true; matchNo: number; bsdEventId: number; written: string[] }
  | { ok: false; error: string };

/**
 * Build pg_actuals for a match from the scraped wc_raw_bsd_* rows for the
 * given bsd_event_id. Writes the dimensions whose source data is present;
 * the rest stay unfilled until WhoScored is scraped. Admin-gated.
 *
 * Test path: bsdEventId is passed directly so we can verify against any
 * finished BSD match (e.g. Morocco–Norway 206693) without mutating
 * wc_matches.bsd_event_id. In production this will read bsd_event_id from
 * wc_matches.
 */
export async function buildActualsFromBsd(
  matchNo: number,
  bsdEventId: number,
): Promise<BuildActualsResult> {
  const user = await getUser();
  if (!isAdminEmail(user?.email)) return { ok: false, error: "Not authorised." };

  const admin = createAdminClient();

  const [matchRes, shotsRes] = await Promise.all([
    admin
      .from("wc_raw_bsd_matches")
      .select("team_stats_home, team_stats_away")
      .eq("bsd_event_id", bsdEventId)
      .maybeSingle(),
    admin
      .from("wc_raw_bsd_shots")
      .select("is_home, pos_x, pos_y, goal_type, shot_type")
      .eq("bsd_event_id", bsdEventId),
  ]);

  if (!matchRes.data) {
    return { ok: false, error: `No wc_raw_bsd_matches row for event ${bsdEventId}.` };
  }

  const home = matchRes.data.team_stats_home as BsdTeamStats | null;
  const away = matchRes.data.team_stats_away as BsdTeamStats | null;

  const rows: { dimension: string; actual: unknown }[] = [];

  const poss = possessionFromBsd(home);
  if (poss) rows.push({ dimension: "possession", actual: poss });

  const sot = shotsOnTargetFromBsd(home, away);
  if (sot) rows.push({ dimension: "shots_on_target", actual: sot });

  const shots = (shotsRes.data ?? []) as BsdShotRow[];
  if (shots.length > 0) {
    rows.push({ dimension: "shot_map", actual: shotMapFromBsd(shots) });
  }

  if (rows.length === 0) {
    return { ok: false, error: "No actuals derivable — team_stats + shots both empty." };
  }

  const { error } = await admin
    .from("pg_actuals")
    .upsert(
      rows.map((r) => ({ match_no: matchNo, dimension: r.dimension, actual: r.actual })),
      { onConflict: "match_no,dimension" },
    );
  if (error) return { ok: false, error: error.message };

  return {
    ok: true,
    matchNo,
    bsdEventId,
    written: rows.map((r) => r.dimension),
  };
}
