"use server";

import { getUser } from "@/lib/auth/dal";
import { isAdminEmail } from "@/lib/auth/is-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildActualsFromBsd } from "./build-actuals";
import { buildWhoscoredActuals } from "./build-whoscored-actuals";
import { releaseResults } from "./release-results";

export type ScoreMatchResult =
  | {
      ok: true;
      matchNo: number;
      written: string[];      // dimensions written to pg_actuals
      scoredEntries: number;
      warnings: string[];     // non-fatal (e.g. a provider's data not scraped yet)
    }
  | { ok: false; error: string; written?: string[]; warnings?: string[] };

/**
 * One-tap "score this match" for admins. Takes ONLY the canonical match number,
 * resolves the BSD + WhoScored ids from the canonical match layer
 * (wc_match_external_ids), then runs the full chain end-to-end:
 *   build BSD actuals → build WhoScored actuals → release (score every entry).
 *
 * Purely composes the existing, tested actions — no new scoring logic. Each
 * provider build is best-effort: if one provider's raw data isn't scraped yet,
 * it's recorded as a warning and the rest still proceed (release scores whatever
 * actuals exist). Idempotent: re-running re-resolves from current data.
 */
export async function scoreMatch(matchNo: number): Promise<ScoreMatchResult> {
  const user = await getUser();
  if (!isAdminEmail(user?.email)) return { ok: false, error: "Not authorised." };

  const admin = createAdminClient();

  // Resolve provider ids from the canonical match layer (no typing ids by hand).
  const { data: match } = await admin
    .from("wc_matches")
    .select("lens_wc_match_id")
    .eq("match_no", matchNo)
    .maybeSingle();
  if (!match) return { ok: false, error: `No match #${matchNo}.` };

  const { data: bridges } = await admin
    .from("wc_match_external_ids")
    .select("provider, external_id")
    .eq("lens_wc_match_id", match.lens_wc_match_id);

  const byProvider = new Map(
    (bridges ?? []).map((b) => [b.provider as string, b.external_id as string]),
  );
  const bsdId = byProvider.get("bsd");
  const wsId = byProvider.get("whoscored");

  if (!bsdId && !wsId) {
    return {
      ok: false,
      error: `No provider ids mapped for match #${matchNo} — run the BSD/WhoScored match sync first.`,
    };
  }

  const written: string[] = [];
  const warnings: string[] = [];

  // 1) BSD actuals (possession, shots_on_target, shot_map)
  if (bsdId) {
    const r = await buildActualsFromBsd(matchNo, Number(bsdId));
    if (r.ok) written.push(...r.written);
    else warnings.push(`BSD actuals skipped: ${r.error}`);
  } else {
    warnings.push("BSD: no event id mapped");
  }

  // 2) WhoScored actuals (flanks, formation, pass_links — whichever were predicted)
  if (wsId) {
    const r = await buildWhoscoredActuals(matchNo, wsId);
    if (r.ok) written.push(...r.written);
    else warnings.push(`WhoScored actuals skipped: ${r.error}`);
  } else {
    warnings.push("WhoScored: no match id mapped");
  }

  // 3) Release — scores every entry against whatever actuals now exist.
  const rel = await releaseResults(matchNo);
  if (!rel.ok) {
    return { ok: false, error: rel.error, written, warnings };
  }

  return { ok: true, matchNo, written, scoredEntries: rel.scoredEntries, warnings };
}
