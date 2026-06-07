import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import { getWcPlayerSlugMap } from "./players";
import type {
  WcPositionGroup,
  WcSquadPlayer,
  WcTeamHistoryRow,
  WcTeamHistorySummary,
  WcTeamProfile,
  WcTeamStandingMini,
} from "@/types/wc";

/**
 * World Cup 2026 — nation page data. Header + 26-man squad (position-grouped)
 * + all-time WC record (with summary) + compact group standings. Anon
 * table-reads joined in JS; folds into a get_wc_team RPC later.
 */

/** Group a Transfermarkt position string into GK/DEF/MID/FWD. Order matters:
 *  check forward/midfield before defender so "Defensive Midfield" → MID. */
function positionGroup(pos: string | null): WcPositionGroup {
  const p = (pos ?? "").toLowerCase();
  if (p.includes("keeper") || p === "gk") return "GK";
  if (p.includes("wing") || p.includes("forward") || p.includes("strik"))
    return "FWD";
  if (p.includes("midfield") || p.includes("playmaker")) return "MID";
  if (p.includes("back") || p.includes("defen")) return "DEF";
  return "MID";
}

/** Finish enum best→worst, for ranking the best-ever finish. */
const FINISH_RANK = [
  "Winner",
  "Runner-up",
  "Third",
  "Fourth",
  "Quarter-final",
  "Round of 16",
  "Round of 32",
  "Group stage",
];

function summariseHistory(
  rows: WcTeamHistoryRow[],
): WcTeamHistorySummary | null {
  if (rows.length === 0) return null;
  const titles = rows.filter((r) => r.finish === "Winner").length;
  let bestRank = Infinity;
  let bestFinish: string | null = null;
  for (const r of rows) {
    const rank = r.finish ? FINISH_RANK.indexOf(r.finish) : -1;
    if (rank >= 0 && rank < bestRank) {
      bestRank = rank;
      bestFinish = r.finish;
    }
  }
  const bestFinishYears = bestFinish
    ? rows.filter((r) => r.finish === bestFinish).map((r) => r.tournament_year)
    : [];
  return { appearances: rows.length, titles, bestFinish, bestFinishYears };
}

export async function getAllWcTeamSlugs(): Promise<string[]> {
  const fn = async () => {
    "use cache";
    cacheLife("max");
    cacheTag("wc", "wc-team-slugs");
    const { data, error } = await supabase
      .from("wc_teams")
      .select("normalized_name");
    if (error) throw new Error(`getAllWcTeamSlugs failed: ${error.message}`);
    return (data ?? []).map((t) => t.normalized_name.replace(/ /g, "-"));
  };
  return safeFallback(fn, [], "getAllWcTeamSlugs");
}

async function _getWcTeamProfileCached(
  slug: string,
): Promise<WcTeamProfile | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-team-${slug}`);

  const normalized = slug.replace(/-/g, " ");
  const { data: teamRows, error: teamErr } = await supabase
    .from("wc_teams")
    .select(
      "lens_wc_team_id, country_name, normalized_name, fifa_code, badge_url, logo_url, colour_primary, colour_secondary, wc_group_id",
    )
    .eq("normalized_name", normalized)
    .limit(1);
  if (teamErr)
    throw new Error(`getWcTeamProfile team failed: ${teamErr.message}`);
  const team = teamRows?.[0];
  if (!team) return null;

  const [groupRes, squadRes, historyRes, standingsRes, slugMap] =
    await Promise.all([
      team.wc_group_id
        ? supabase
            .from("wc_groups")
            .select("group_label")
            .eq("wc_group_id", team.wc_group_id)
            .limit(1)
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from("wc_players")
        .select(
          "lens_wc_player_id, full_name, position, photo_url, cutout_url, shirt_number, club_team, is_legend, international_caps",
        )
        .eq("lens_wc_team_id", team.lens_wc_team_id)
        .is("deleted_at", null),
      supabase
        .from("wc_team_history")
        .select(
          "tournament_year, finish, played, won, drawn, lost, goals_for, goals_against, notable_note",
        )
        .eq("lens_wc_team_id", team.lens_wc_team_id)
        .order("tournament_year", { ascending: false }),
      team.wc_group_id
        ? supabase
            .from("wc_group_standings")
            .select(
              "lens_wc_team_id, played, won, drawn, lost, gd, points, rank_in_group",
            )
            .eq("wc_group_id", team.wc_group_id)
        : Promise.resolve({ data: [], error: null }),
      getWcPlayerSlugMap(),
    ]);

  if (squadRes.error)
    throw new Error(`getWcTeamProfile squad failed: ${squadRes.error.message}`);
  if (historyRes.error)
    throw new Error(`getWcTeamProfile history failed: ${historyRes.error.message}`);

  // Squad
  const squad: WcSquadPlayer[] = (squadRes.data ?? []).map((p) => ({
    lens_wc_player_id: p.lens_wc_player_id,
    slug: slugMap[p.lens_wc_player_id] ?? p.full_name.replace(/ /g, "-"),
    full_name: p.full_name,
    position: p.position,
    positionGroup: positionGroup(p.position),
    photo_url: p.photo_url,
    cutout_url: p.cutout_url,
    shirt_number: p.shirt_number,
    club_team: p.club_team,
    is_legend: p.is_legend ?? false,
    international_caps: p.international_caps,
  }));

  const history = (historyRes.data ?? []) as WcTeamHistoryRow[];

  // Group standings — need team names/badges; resolve via a teams lookup.
  const standingRows = standingsRes.data ?? [];
  let groupStandings: WcTeamStandingMini[] = [];
  if (standingRows.length > 0) {
    const ids = standingRows.map((s) => s.lens_wc_team_id);
    const { data: gTeams } = await supabase
      .from("wc_teams")
      .select("lens_wc_team_id, country_name, normalized_name, fifa_code, badge_url, colour_primary")
      .in("lens_wc_team_id", ids);
    const tById = new Map((gTeams ?? []).map((t) => [t.lens_wc_team_id, t]));
    groupStandings = standingRows
      .map((s) => {
        const t = tById.get(s.lens_wc_team_id);
        if (!t) return null;
        return {
          lens_wc_team_id: s.lens_wc_team_id,
          country_name: t.country_name,
          normalized_name: t.normalized_name,
          fifa_code: t.fifa_code,
          badge_url: t.badge_url,
          colour_primary: t.colour_primary,
          played: s.played ?? 0,
          won: s.won ?? 0,
          drawn: s.drawn ?? 0,
          lost: s.lost ?? 0,
          gd: s.gd ?? 0,
          points: s.points ?? 0,
          rank_in_group: s.rank_in_group ?? 99,
          isThis: s.lens_wc_team_id === team.lens_wc_team_id,
        } satisfies WcTeamStandingMini;
      })
      .filter((r): r is WcTeamStandingMini => r !== null)
      .sort(
        (a, b) =>
          a.rank_in_group - b.rank_in_group ||
          a.country_name.localeCompare(b.country_name),
      );
  }

  return {
    lens_wc_team_id: team.lens_wc_team_id,
    country_name: team.country_name,
    normalized_name: team.normalized_name,
    fifa_code: team.fifa_code,
    badge_url: team.badge_url,
    logo_url: team.logo_url,
    colour_primary: team.colour_primary,
    colour_secondary: team.colour_secondary,
    group_label: groupRes.data?.[0]?.group_label ?? null,
    squad,
    history,
    historySummary: summariseHistory(history),
    groupStandings,
  };
}

export async function getWcTeamProfile(
  slug: string,
): Promise<WcTeamProfile | null> {
  return safeFallback(
    () => _getWcTeamProfileCached(slug),
    null,
    "getWcTeamProfile",
  );
}
