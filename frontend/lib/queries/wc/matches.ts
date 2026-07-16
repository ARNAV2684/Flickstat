import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type {
  WcBracketMatch,
  WcBracketNode,
  WcMatchDetail,
  WcMatchTeam,
} from "@/types/wc";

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
        "lens_wc_match_id, match_no, stage, home_team_id, away_team_id, home_slot_label, away_slot_label, kickoff_utc, status, home_score, away_score, stadium, feeds_into_match_id, bsd_event_id",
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

  // Extra-time / penalty sub-scores for the bracket's W-badge — live in the raw
  // BSD layer, not wc_matches itself (see lib/utils/match-result.ts).
  const bsdEventIds = (matchesRes.data ?? [])
    .map((m) => m.bsd_event_id)
    .filter((id): id is number => id != null);
  const rawByEvent = new Map<
    number,
    { extra_time_score: { home: number; away: number } | null; penalty_shootout: { home: number; away: number } | null }
  >();
  if (bsdEventIds.length > 0) {
    const { data: rawRows, error: rawErr } = await supabase
      .from("wc_raw_bsd_matches")
      .select("bsd_event_id, extra_time_score, penalty_shootout")
      .in("bsd_event_id", bsdEventIds);
    if (rawErr) throw new Error(`getWcBracket raw BSD select failed: ${rawErr.message}`);
    for (const r of rawRows ?? []) rawByEvent.set(r.bsd_event_id, r);
  }

  return (matchesRes.data ?? []).map((m) => {
    const raw = m.bsd_event_id != null ? rawByEvent.get(m.bsd_event_id) : undefined;
    return {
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
      extra_time_score: raw?.extra_time_score ?? null,
      penalty_shootout: raw?.penalty_shootout ?? null,
    };
  });
}

export async function getWcBracket(): Promise<WcBracketNode[]> {
  return safeFallback(_getWcBracketCached, [], "getWcBracket");
}

/**
 * One match's detail for the match page — teams resolved when known (group
 * matches always; knockouts once the bracket fills in), otherwise the slot
 * labels are rendered. Anon reads; folds into get_wc_match_full later (which
 * will also carry the post-kickoff lineups/shots/stats).
 */
async function _getWcMatchCached(matchNo: number): Promise<WcMatchDetail | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);

  const { data: rows, error } = await supabase
    .from("wc_matches")
    .select(
      "lens_wc_match_id, match_no, stage, wc_group_id, home_team_id, away_team_id, home_slot_label, away_slot_label, kickoff_utc, status, home_score, away_score, stadium, recap",
    )
    .eq("match_no", matchNo)
    .limit(1);
  if (error) throw new Error(`getWcMatch select failed: ${error.message}`);
  const m = rows?.[0];
  if (!m) return null;

  const teamIds = [m.home_team_id, m.away_team_id].filter(Boolean) as string[];
  const [teamsRes, groupRes] = await Promise.all([
    teamIds.length
      ? supabase
          .from("wc_teams")
          .select(
            "lens_wc_team_id, country_name, normalized_name, fifa_code, badge_url, colour_primary",
          )
          .in("lens_wc_team_id", teamIds)
      : Promise.resolve({ data: [], error: null }),
    m.wc_group_id
      ? supabase
          .from("wc_groups")
          .select("group_label")
          .eq("wc_group_id", m.wc_group_id)
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
  ]);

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

  return {
    lens_wc_match_id: m.lens_wc_match_id,
    match_no: m.match_no,
    stage: m.stage,
    group_label: groupRes.data?.[0]?.group_label ?? null,
    kickoff_utc: m.kickoff_utc,
    status: m.status,
    stadium: m.stadium,
    home_score: m.home_score,
    away_score: m.away_score,
    home: toTeam(m.home_team_id),
    away: toTeam(m.away_team_id),
    home_slot_label: m.home_slot_label,
    away_slot_label: m.away_slot_label,
    recap: m.recap,
  };
}

export async function getWcMatch(matchNo: number): Promise<WcMatchDetail | null> {
  return safeFallback(() => _getWcMatchCached(matchNo), null, "getWcMatch");
}
