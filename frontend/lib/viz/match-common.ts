import "server-only";

import { clubsFor, type ClubNames } from "./team-aliases";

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
  const sides = await matchSides(q);
  if (!sides) return [];
  const list = (c: ClubNames[]) => `(${[...new Set(c.flatMap((x) => x.raw))].map((n) => `"${n.replace(/["\\]/g, "")}"`).join(",")})`;
  const [a, b] = sides;
  const filter = b
    ? `and(home_team.in.${list(a)},away_team.in.${list(b)}),and(home_team.in.${list(b)},away_team.in.${list(a)})`
    : `home_team.in.${list(a)},away_team.in.${list(a)}`;
  // Played matches first, newest first, then fixtures still to come, soonest
  // first: "Barcelona v Real Madrid" means the one that has data to draw.
  // Two queries, or a club's next forty fixtures crowd out every result.
  const cols = "home_team, away_team, match_date, home_score, away_score, competition";
  const db = createAdminClient();
  const [pastQ, nextQ] = await Promise.all([
    db.from("matches").select(cols).or(filter).not("home_score", "is", null).order("match_date", { ascending: false }).limit(10),
    db.from("matches").select(cols).or(filter).is("home_score", null).order("match_date", { ascending: true }).limit(10),
  ]);
  const played = pastQ.data ?? [];
  const upcoming = nextQ.data ?? [];
  return [...played, ...upcoming].slice(0, 10).map((m) => ({
    slug: matchSlug(m.home_team, m.away_team, m.match_date),
    match: `${m.home_team}${m.home_score != null ? ` ${m.home_score}-${m.away_score} ` : " v "}${m.away_team}`,
    date: m.match_date,
    competition: m.competition,
    played: m.home_score != null,
  }));
}

/** One or two clubs from what was typed. "Man City v Chelsea" splits on the
 *  v; "barcelona atletico" has no separator, so every split point between
 *  its words is tried until both halves name a club. One club alone lists
 *  its matches. Null when nothing matches. */
async function matchSides(q: string): Promise<[ClubNames[], ClubNames[] | null] | null> {
  const clean = q.toLowerCase().replace(/[^\p{L}\p{N}' &-]+/gu, " ").trim();
  const parts = clean.split(/\s+(?:v|vs|versus|and|against)\s+|\s+-\s+/).map((t) => t.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const [a, b] = await Promise.all([clubsFor(parts[0]), clubsFor(parts[1])]);
    return a.length && b.length ? [a, b] : null;
  }
  const whole = await clubsFor(clean);
  const words = clean.split(/\s+/);
  for (let i = 1; i < words.length; i++) {
    const [a, b] = await Promise.all([clubsFor(words.slice(0, i).join(" ")), clubsFor(words.slice(i).join(" "))]);
    if (a.length && b.length) return [a, b];
  }
  return whole.length ? [whole, null] : null;
}
