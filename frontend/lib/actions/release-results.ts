"use server";

import { getUser } from "@/lib/auth/dal";
import { isAdminEmail } from "@/lib/auth/is-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { scoreEntry } from "@/lib/scoring";
import type { PredictionDimension } from "@/types/prediction";

export type ReleaseResult =
  | { ok: true; scoredEntries: number }
  | { ok: false; error: string };

/**
 * Manual results release for a match (admin only). Reads the released actuals,
 * scores every entry, and writes per-item scores + entry totals + status.
 * Idempotent: re-running re-scores from current actuals.
 */
export async function releaseResults(matchNo: number): Promise<ReleaseResult> {
  const user = await getUser();
  if (!isAdminEmail(user?.email)) return { ok: false, error: "Not authorised." };

  const admin = createAdminClient();

  const { data: actualRows, error: aErr } = await admin
    .from("pg_actuals")
    .select("dimension, actual")
    .eq("match_no", matchNo);
  if (aErr) return { ok: false, error: aErr.message };
  if (!actualRows || actualRows.length === 0) {
    return { ok: false, error: "No actuals released for this match yet." };
  }

  const actuals: Partial<Record<PredictionDimension, unknown>> = {};
  for (const r of actualRows) {
    actuals[r.dimension as PredictionDimension] = r.actual;
  }

  const { data: entries, error: eErr } = await admin
    .from("pg_entries")
    .select("id, banker_dimension")
    .eq("match_no", matchNo);
  if (eErr) return { ok: false, error: eErr.message };
  if (!entries || entries.length === 0) return { ok: true, scoredEntries: 0 };

  let scoredEntries = 0;
  for (const entry of entries) {
    const { data: items } = await admin
      .from("pg_items")
      .select("id, dimension, payload")
      .eq("entry_id", entry.id);
    if (!items) continue;

    const result = scoreEntry(
      items.map((i) => ({
        dimension: i.dimension as PredictionDimension,
        payload: i.payload,
      })),
      actuals,
      (entry.banker_dimension as PredictionDimension | null) ?? null,
    );

    for (const si of result.items) {
      const item = items.find((i) => i.dimension === si.dimension);
      if (!item) continue;
      await admin
        .from("pg_items")
        .update({ score: si.score, max_score: si.maxScore })
        .eq("id", item.id);
    }
    await admin
      .from("pg_entries")
      .update({ total_score: result.total, status: "scored" })
      .eq("id", entry.id);
    scoredEntries++;
  }

  return { ok: true, scoredEntries };
}
