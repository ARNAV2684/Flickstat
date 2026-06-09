"use server";

import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/auth/dal";
import type { PredictionDimension } from "@/types/prediction";

export type SaveResult = { ok: true } | { ok: false; error: string };

/**
 * Upsert the user's prediction for a match (entry + the filled dimension items).
 * Login-gated. The DB (RLS + lock trigger) rejects writes after kickoff, so a
 * post-kickoff attempt surfaces here as an error rather than silently saving.
 */
export async function savePrediction(input: {
  matchNo: number;
  banker: PredictionDimension | null;
  items: { dimension: PredictionDimension; payload: unknown }[];
}): Promise<SaveResult> {
  const user = await getUser();
  if (!user) return { ok: false, error: "Please sign in to submit." };

  const supabase = await createClient();

  const { data: entry, error: entryErr } = await supabase
    .from("pg_entries")
    .upsert(
      {
        user_id: user.id,
        match_no: input.matchNo,
        banker_dimension: input.banker,
        submitted_at: new Date().toISOString(),
      },
      { onConflict: "user_id,match_no" },
    )
    .select("id")
    .single();

  if (entryErr || !entry) {
    return { ok: false, error: entryErr?.message ?? "Could not save entry." };
  }

  if (input.items.length > 0) {
    const rows = input.items.map((it) => ({
      entry_id: entry.id as string,
      dimension: it.dimension,
      payload: it.payload,
    }));
    const { error: itemsErr } = await supabase
      .from("pg_items")
      .upsert(rows, { onConflict: "entry_id,dimension" });
    if (itemsErr) return { ok: false, error: itemsErr.message };
  }

  return { ok: true };
}
