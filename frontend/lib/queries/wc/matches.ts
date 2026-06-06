import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type { WcBracketMatch, WcBracketNode, WcMatchTeam } from "@/types/wc";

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

/**
 * All 32 knockout matches (R32 → Final + third place) for the full bracket
 * page, with teams resolved where known (null → render the slot label).
 * Anon reads joined in JS; teams map is tiny (48). Folds into get_wc_bracket
 * RPC later.
 */
async function _getWcBracketCached(): Promise<WcBracketNode[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-bracket");

  const [matchesRes, teamsRes] = await Promise.all([
    supabase
      .from("wc_matches")
      .select(
        "lens_wc_match_id, match_no, stage, home_team_id, away_team_id, home_slot_label, away_slot_label, kickoff_utc, status, home_score, away_score, stadium, feeds_into_match_id",
      )
      .neq("stage", "Group stage")
      .order("match_no", { ascending: true }),
    supabase
      .from("wc_teams")
      .select(
        "lens_wc_team_id, country_name, normalized_name, fifa_code, badge_url, colour_primary",
      ),
  ]);

  if (matchesRes.error)
    throw new Error(`getWcBracket matches select failed: ${matchesRes.error.message}`);
  if (teamsRes.error)
    throw new Error(`getWcBracket teams select failed: ${teamsRes.error.message}`);

  const teamById = new Map(
    (teamsRes.data ?? []).map((t) => [t.lens_wc_team_id, t]),
  );
  const toTeam = (id: string | null): WcMatchTeam | null => {
    if (!id) return null;
    const t = teamById.get(id);
    return t
      ? {
          lens_wc_team_id: t.lens_wc_team_id,
          country_name: t.country_name,
          normalized_name: t.normalized_name,
          fifa_code: t.fifa_code,
          badge_url: t.badge_url,
          colour_primary: t.colour_primary,
        }
      : null;
  };

  return (matchesRes.data ?? []).map((m) => ({
    lens_wc_match_id: m.lens_wc_match_id,
    match_no: m.match_no,
    stage: m.stage,
    home: toTeam(m.home_team_id),
    away: toTeam(m.away_team_id),
    home_slot_label: m.home_slot_label,
    away_slot_label: m.away_slot_label,
    kickoff_utc: m.kickoff_utc,
    status: m.status,
    home_score: m.home_score,
    away_score: m.away_score,
    stadium: m.stadium,
    feeds_into_match_id: m.feeds_into_match_id,
  }));
}

export async function getWcBracket(): Promise<WcBracketNode[]> {
  return safeFallback(_getWcBracketCached, [], "getWcBracket");
}
