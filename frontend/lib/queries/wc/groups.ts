import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type {
  WcGroupDetail,
  WcGroupFixture,
  WcGroupWithTeams,
  WcMatchTeam,
  WcStandingRow,
} from "@/types/wc";

/**
 * World Cup 2026 — groups + standings for the tournament hub.
 *
 * Prototype phase: reads the `wc_` tables directly via the anon key
 * (every wc_ table is anon-read). Three tiny parallel selects
 * (12 groups + 48 teams + 48 standings) joined in JS — robust and
 * independent of PostgREST FK-embed quirks, and a clean shape to turn
 * into a single `get_wc_hub` RPC later.
 *
 * Standings are all zero pre-tournament (correct). Cache tagged "wc"
 * so a single revalidateTag("wc-standings") refreshes the hub once
 * results start landing post-kickoff.
 */
async function _getWcGroupsWithStandingsCached(): Promise<WcGroupWithTeams[]> {
  // REMOTE, not in-memory: this runs on nearly every page, and plain "use
  // cache" lives in each server instance's memory, so every new instance
  // refetched it. Supabase logs on 2026-10-17 showed queries like this one
  // running thousands of times a day behind a "max" cache. The remote cache
  // is shared by every instance.
  "use cache: remote";
  cacheLife("max");
  cacheTag("wc", "wc-standings");

  const [groupsRes, teamsRes, standingsRes] = await Promise.all([
    supabase.from("wc_groups").select("wc_group_id, group_label"),
    supabase
      .from("wc_teams")
      .select(
        "lens_wc_team_id, country_name, normalized_name, fifa_code, badge_url, colour_primary, colour_secondary, wc_group_id",
      ),
    supabase
      .from("wc_group_standings")
      .select(
        "wc_group_id, lens_wc_team_id, played, won, drawn, lost, gf, ga, gd, points, rank_in_group",
      ),
  ]);

  if (groupsRes.error)
    throw new Error(`getWcGroups groups select failed: ${groupsRes.error.message}`);
  if (teamsRes.error)
    throw new Error(`getWcGroups teams select failed: ${teamsRes.error.message}`);
  if (standingsRes.error)
    throw new Error(
      `getWcGroups standings select failed: ${standingsRes.error.message}`,
    );

  const groups = groupsRes.data ?? [];
  const teams = teamsRes.data ?? [];
  const standings = standingsRes.data ?? [];

  const teamById = new Map(teams.map((t) => [t.lens_wc_team_id, t]));

  // Build standing rows keyed by group.
  const rowsByGroup = new Map<string, WcStandingRow[]>();
  for (const s of standings) {
    const t = teamById.get(s.lens_wc_team_id);
    if (!t) continue; // orphan standing — skip rather than render a blank row
    const row: WcStandingRow = {
      lens_wc_team_id: s.lens_wc_team_id,
      country_name: t.country_name,
      normalized_name: t.normalized_name,
      fifa_code: t.fifa_code,
      badge_url: t.badge_url,
      colour_primary: t.colour_primary,
      colour_secondary: t.colour_secondary,
      played: s.played ?? 0,
      won: s.won ?? 0,
      drawn: s.drawn ?? 0,
      lost: s.lost ?? 0,
      gf: s.gf ?? 0,
      ga: s.ga ?? 0,
      gd: s.gd ?? 0,
      points: s.points ?? 0,
      rank_in_group: s.rank_in_group ?? 99,
    };
    const arr = rowsByGroup.get(s.wc_group_id) ?? [];
    arr.push(row);
    rowsByGroup.set(s.wc_group_id, arr);
  }

  return groups
    .map((g) => ({
      wc_group_id: g.wc_group_id,
      group_label: g.group_label,
      teams: (rowsByGroup.get(g.wc_group_id) ?? []).sort(
        (a, b) =>
          a.rank_in_group - b.rank_in_group ||
          a.country_name.localeCompare(b.country_name),
      ),
    }))
    .sort((a, b) => a.group_label.localeCompare(b.group_label));
}

export async function getWcGroupsWithStandings(): Promise<WcGroupWithTeams[]> {
  return safeFallback(
    _getWcGroupsWithStandingsCached,
    [],
    "getWcGroupsWithStandings",
  );
}

/**
 * One group's detail page data: full standings (P/W/D/L/GF/GA/GD/Pts) + the
 * six group-stage fixtures with both teams resolved. `letter` is the URL
 * slug ('a'–'l'); returns null for an unknown group so the page can 404.
 */
async function _getWcGroupDetailCached(
  letter: string,
): Promise<WcGroupDetail | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-group-${letter}`);

  const label = letter.toUpperCase();

  const { data: groupRows, error: groupErr } = await supabase
    .from("wc_groups")
    .select("wc_group_id, group_label")
    .eq("group_label", label)
    .limit(1);
  if (groupErr)
    throw new Error(`getWcGroupDetail group select failed: ${groupErr.message}`);
  const group = groupRows?.[0];
  if (!group) return null;
  const gid = group.wc_group_id;

  const [teamsRes, standingsRes, matchesRes] = await Promise.all([
    supabase
      .from("wc_teams")
      .select(
        "lens_wc_team_id, country_name, normalized_name, fifa_code, badge_url, colour_primary, colour_secondary",
      )
      .eq("wc_group_id", gid),
    supabase
      .from("wc_group_standings")
      .select(
        "lens_wc_team_id, played, won, drawn, lost, gf, ga, gd, points, rank_in_group",
      )
      .eq("wc_group_id", gid),
    supabase
      .from("wc_matches")
      .select(
        "lens_wc_match_id, match_no, kickoff_utc, status, stadium, home_score, away_score, home_team_id, away_team_id",
      )
      .eq("wc_group_id", gid)
      .eq("stage", "Group stage")
      .order("match_no", { ascending: true }),
  ]);

  if (teamsRes.error)
    throw new Error(`getWcGroupDetail teams select failed: ${teamsRes.error.message}`);
  if (standingsRes.error)
    throw new Error(
      `getWcGroupDetail standings select failed: ${standingsRes.error.message}`,
    );
  if (matchesRes.error)
    throw new Error(
      `getWcGroupDetail matches select failed: ${matchesRes.error.message}`,
    );

  const teams = teamsRes.data ?? [];
  const teamById = new Map(teams.map((t) => [t.lens_wc_team_id, t]));

  const standings: WcStandingRow[] = (standingsRes.data ?? [])
    .map((s) => {
      const t = teamById.get(s.lens_wc_team_id);
      if (!t) return null;
      return {
        lens_wc_team_id: s.lens_wc_team_id,
        country_name: t.country_name,
        normalized_name: t.normalized_name,
        fifa_code: t.fifa_code,
        badge_url: t.badge_url,
        colour_primary: t.colour_primary,
        colour_secondary: t.colour_secondary,
        played: s.played ?? 0,
        won: s.won ?? 0,
        drawn: s.drawn ?? 0,
        lost: s.lost ?? 0,
        gf: s.gf ?? 0,
        ga: s.ga ?? 0,
        gd: s.gd ?? 0,
        points: s.points ?? 0,
        rank_in_group: s.rank_in_group ?? 99,
      } satisfies WcStandingRow;
    })
    .filter((r): r is WcStandingRow => r !== null)
    .sort(
      (a, b) =>
        a.rank_in_group - b.rank_in_group ||
        a.country_name.localeCompare(b.country_name),
    );

  const toMatchTeam = (id: string | null): WcMatchTeam | null => {
    if (!id) return null;
    const t = teamById.get(id);
    if (!t) return null;
    return {
      lens_wc_team_id: t.lens_wc_team_id,
      country_name: t.country_name,
      normalized_name: t.normalized_name,
      fifa_code: t.fifa_code,
      badge_url: t.badge_url,
      colour_primary: t.colour_primary,
    };
  };

  const fixtures: WcGroupFixture[] = (matchesRes.data ?? []).map((m) => ({
    lens_wc_match_id: m.lens_wc_match_id,
    match_no: m.match_no,
    kickoff_utc: m.kickoff_utc,
    status: m.status,
    stadium: m.stadium,
    home_score: m.home_score,
    away_score: m.away_score,
    home: toMatchTeam(m.home_team_id),
    away: toMatchTeam(m.away_team_id),
  }));

  return {
    wc_group_id: gid,
    group_label: group.group_label,
    standings,
    fixtures,
  };
}

export async function getWcGroupDetail(
  letter: string,
): Promise<WcGroupDetail | null> {
  return safeFallback(
    () => _getWcGroupDetailCached(letter),
    null,
    "getWcGroupDetail",
  );
}

export interface WcGroupLineupPlayer {
  lens_wc_player_id: string;
  full_name: string;
  normalized_name: string;
  player_position: string;
  country_name: string;
  badge_url: string | null;
  colour_primary: string | null;
  rating: number | null;
  matches_played: number;
  pos_category: "GK" | "DEF" | "MID" | "FWD";
}

async function _getWcGroupTopLineupCached(
  letter: string,
): Promise<WcGroupLineupPlayer[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-group-${letter}`);

  const label = letter.toUpperCase();

  const { data, error } = await supabase.rpc("get_wc_group_top_lineup", {
    p_group_label: label,
  });

  if (error) {
    throw new Error(`getWcGroupTopLineup failed: ${error.message}`);
  }

  return (data ?? []) as WcGroupLineupPlayer[];
}

export async function getWcGroupTopLineup(
  letter: string,
): Promise<WcGroupLineupPlayer[]> {
  return safeFallback(
    () => _getWcGroupTopLineupCached(letter),
    [],
    "getWcGroupTopLineup",
  );
}

