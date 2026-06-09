import { createClient } from "@/lib/supabase/server";
import type {
  MatchWindow,
  PredictionEntry,
  PredictionItem,
} from "@/types/prediction";

/** Read the timing window for a match (anon-readable). */
export async function getMatchWindow(
  matchNo: number,
): Promise<MatchWindow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pg_match_windows")
    .select(
      "match_no, wc_match_id, kickoff_at, lineups_released_at, predictions_open",
    )
    .eq("match_no", matchNo)
    .maybeSingle<MatchWindow>();
  return data;
}

/** Read the signed-in user's entry + items for a match (RLS: own rows). */
export async function getMyEntry(
  matchNo: number,
): Promise<{ entry: PredictionEntry; items: PredictionItem[] } | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: entry } = await supabase
    .from("pg_entries")
    .select(
      "id, user_id, match_no, banker_dimension, status, total_score, submitted_at",
    )
    .eq("user_id", user.id)
    .eq("match_no", matchNo)
    .maybeSingle<PredictionEntry>();
  if (!entry) return null;

  const { data: items } = await supabase
    .from("pg_items")
    .select("id, entry_id, dimension, payload, score, max_score")
    .eq("entry_id", entry.id);

  return { entry, items: (items ?? []) as PredictionItem[] };
}
