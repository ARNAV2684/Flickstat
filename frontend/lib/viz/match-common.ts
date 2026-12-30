import "server-only";

import { getMatchBySlug } from "@/lib/queries/match";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MatchProfile } from "@/types/match";
import { matchSlug, type VizResult } from "./common";

/* Shared by every match card the viz API serves. */

export interface LoadedMatch {
  match: MatchProfile;
  /** The match's current slug: an old address (a rescheduled date) resolves
   *  to the same match, and links are built on the current one. */
  slug: string;
  /** "Manchester City 2-1 Chelsea · Premier League · 12 Dec 2026" */
  context: string[];
}

export async function loadMatch(slug: string): Promise<VizResult<LoadedMatch>> {
  const match = await getMatchBySlug(slug);
  if (!match) return { ok: false, status: 404, error: `No match with slug "${slug}". Use find_match / /v1/resolve?type=match to look one up.` };
  const score = match.home_score != null && match.away_score != null ? ` ${match.home_score}-${match.away_score} ` : " v ";
  const date = new Date(`${match.match_date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return {
    ok: true,
    data: {
      match,
      slug: matchSlug(match.home_team, match.away_team, match.match_date),
      context: [`${match.home_team}${score}${match.away_team}`, match.competition ?? "", date].filter(Boolean),
    },
  };
}

/** A player's name as a URL-safe handle: accents folded, lower case,
 *  hyphens. Used to name players inside a match card ("rodri",
 *  "erling-haaland"), where the card itself keys them by provider id. */
export function nameSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Club matches by team names: "barcelona atletico", "man city v chelsea".
 *  Newest first; played and upcoming. */
export async function resolveMatches(q: string) {
  const terms = q
    .toLowerCase()
    .split(/\s+(?:v|vs|versus|and|against)\s+|,|\s+-\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3)
    .slice(0, 2);
  if (!terms.length) return [];
  // Escaped for PostgREST's or() filter: commas, parentheses and % are syntax.
  const like = (t: string) => `%${t.replace(/[%,()*\\]/g, " ").trim()}%`;
  let query = createAdminClient()
    .from("matches")
    .select("home_team, away_team, match_date, home_score, away_score, competition")
    .or(`home_team.ilike.${like(terms[0])},away_team.ilike.${like(terms[0])}`)
    .order("match_date", { ascending: false })
    .limit(terms.length > 1 ? 200 : 10);
  if (terms[1]) query = query.or(`home_team.ilike.${like(terms[1])},away_team.ilike.${like(terms[1])}`);
  const { data } = await query;
  return (data ?? [])
    .slice(0, 10)
    .map((m) => ({
      slug: matchSlug(m.home_team, m.away_team, m.match_date),
      match: `${m.home_team}${m.home_score != null ? ` ${m.home_score}-${m.away_score} ` : " v "}${m.away_team}`,
      date: m.match_date,
      competition: m.competition,
      played: m.home_score != null,
    }));
}
