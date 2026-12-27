import { cacheLife, cacheTag } from "next/cache";
import type { OnboardingTeam } from "@/components/auth/favourites-form";
import { supabase } from "@/lib/supabase/client";
import type { MatchWithTeams } from "@/types/team";
import type { Competition } from "./competitions";
import { safeFallback } from "./safe-cache";
import { getLeagueStandings, getTeamFormTable, getTeamMatches } from "./team";

/**
 * The user's favourite league and club: what they can pick from (/welcome and
 * /account), and what the account page shows about the club they picked.
 *
 * Nothing here is private. Which club is whose lives on `profiles`; these are
 * the same rows for everyone, so they are cached like any other club read.
 */

// ─── What can be picked ─────────────────────────────────────────────────────

/**
 * Clubs for every live competition, fetched once and filtered in the form.
 * One request for ~40 rows beats a round trip per league.
 */
async function _getPickableTeamsCached(): Promise<OnboardingTeam[]> {
  "use cache";
  cacheLife("max");
  cacheTag("landing", "competitions");

  const { data, error } = await supabase
    .from("team_competition_seasons")
    .select(
      "lens_team_id, teams!inner(name, badge_url), seasons!inner(start_year, competition_id)",
    )
    .eq("seasons.start_year", 2026);
  if (error) throw new Error(`getPickableTeams failed: ${error.message}`);

  return (data ?? []).flatMap((row) => {
    const team = row.teams as unknown as {
      name: string;
      badge_url: string | null;
    } | null;
    const season = row.seasons as unknown as { competition_id: string } | null;
    if (!team || !season) return [];
    return [
      {
        lens_team_id: row.lens_team_id as string,
        name: team.name,
        badge_url: team.badge_url,
        competition_id: season.competition_id,
      },
    ];
  });
}

export async function getPickableTeams(): Promise<OnboardingTeam[]> {
  return safeFallback(() => _getPickableTeamsCached(), [], "getPickableTeams");
}

// ─── The club that was picked ───────────────────────────────────────────────

export type FormResult = "W" | "D" | "L";

export interface ClubFixture {
  matchDate: string;
  kickoffUtc: string | null;
  isHome: boolean;
  opponent: string;
  opponentBadge: string | null;
}

export interface FavouriteClub {
  name: string;
  /** For /team/[slug]. */
  slug: string;
  badgeUrl: string | null;
  /** Null when the club is not in this league's table, e.g. after relegation. */
  standing: {
    position: number;
    points: number;
    played: number;
    goalDifference: number;
  } | null;
  /** Up to five, oldest first. */
  form: FormResult[];
  next: ClubFixture | null;
}

async function _getClubIdentityCached(
  teamId: string,
): Promise<{ name: string; slug: string; badgeUrl: string | null } | null> {
  "use cache";
  cacheLife("max");
  cacheTag("team");

  const { data, error } = await supabase
    .from("teams")
    .select("name, normalized_name, badge_url")
    .eq("lens_team_id", teamId)
    .maybeSingle();
  if (error) throw new Error(`getClubIdentity failed: ${error.message}`);
  return data
    ? { name: data.name, slug: data.normalized_name, badgeUrl: data.badge_url }
    : null;
}

/**
 * The first fixture that has not kicked off.
 *
 * Not simply "the first without a score": scores arrive with the nightly
 * scrape, so for hours after full time that would still be the match they have
 * just watched. A fixture with no kickoff time counts until its day is over.
 */
function nextFixture(
  matches: MatchWithTeams[],
  teamId: string,
  now: number,
): ClubFixture | null {
  const upcoming = matches
    .map((m) => ({
      m,
      at: Date.parse(m.kickoff_utc ?? `${m.match_date}T23:59:59Z`),
    }))
    .filter(({ m, at }) => m.home_score === null && at > now)
    .sort((a, b) => a.at - b.at)[0]?.m;
  if (!upcoming) return null;

  const isHome = upcoming.home_lens_team_id === teamId;
  return {
    matchDate: upcoming.match_date,
    kickoffUtc: upcoming.kickoff_utc,
    isHome,
    opponent: isHome ? upcoming.away_team : upcoming.home_team,
    opponentBadge: isHome ? upcoming.away_badge : upcoming.home_badge,
  };
}

/**
 * Everything the account page says about a club. Null when it no longer exists.
 *
 * Call it only once the session has been read: it uses the clock.
 */
export async function getFavouriteClub(
  teamId: string,
  competition: Competition | null,
): Promise<FavouriteClub | null> {
  const [identity, standings, formTable, matches] = await Promise.all([
    safeFallback(() => _getClubIdentityCached(teamId), null, "getClubIdentity"),
    competition ? getLeagueStandings(competition.code) : [],
    competition ? getTeamFormTable(competition.code) : [],
    competition?.current_season_year
      ? getTeamMatches(teamId, {
          competitionCode: competition.code,
          seasonStartYear: competition.current_season_year,
        })
      : [],
  ]);
  if (!identity) return null;

  const row = standings.find((r) => r.lens_team_id === teamId);
  const form = formTable.find((r) => r.lens_team_id === teamId)?.form ?? "";

  return {
    ...identity,
    standing: row
      ? {
          position: row.position,
          points: row.points,
          played: row.played,
          goalDifference: row.gd,
        }
      : null,
    // Stored most recent first.
    form: [...form].reverse() as FormResult[],
    next: nextFixture(matches, teamId, Date.now()),
  };
}
