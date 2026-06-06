import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type { WcBracketMatch } from "@/types/wc";

/**
 * World Cup 2026 — knockout matches for the hub's bracket teaser.
 *
 * The teaser shows the business end: both semi-finals, the third-place
 * match, and the final (match_no 101–104). Team ids are null until the
 * groups resolve, so the UI renders home_slot_label/away_slot_label
 * ("Winner Match 101"). Direct anon-key read for now; folds into a
 * get_wc_bracket RPC later.
 */
const TEASER_STAGES = ["Semi-final", "Third place", "Final"];

async function _getWcBracketPreviewCached(): Promise<WcBracketMatch[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-bracket");

  const { data, error } = await supabase
    .from("wc_matches")
    .select(
      "lens_wc_match_id, match_no, stage, home_team_id, away_team_id, home_slot_label, away_slot_label, kickoff_utc, status, home_score, away_score, stadium, feeds_into_match_id",
    )
    .in("stage", TEASER_STAGES)
    .order("match_no", { ascending: true });

  if (error)
    throw new Error(`getWcBracketPreview select failed: ${error.message}`);
  return (data ?? []) as WcBracketMatch[];
}

export async function getWcBracketPreview(): Promise<WcBracketMatch[]> {
  return safeFallback(_getWcBracketPreviewCached, [], "getWcBracketPreview");
}
