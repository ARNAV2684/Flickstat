import "server-only";

import { getPlayerMatchClubs } from "@/lib/queries/player";
import type { VizResult } from "./common";

/* ═══════════════════════════════════════════════════════════
   ONE CLUB PER PLAYER CARD. A player who changed club mid-season must not
   have two clubs' numbers on one card. The rules, for every player card:

   - club given        it must be a club he played for in that season (the
                       error lists them). Only those matches are drawn.
   - current season    his current club. If he has not played for it yet
                       (a January signing), say so and point at club=...:
                       never fall back to the old club silently.
   - past season       the club he finished that season with; the card says
                       so when he had two.

   His club per match comes from get_player_match_clubs (0181). Matches are
   keyed home|away|date, as every player card keys them.
   ═══════════════════════════════════════════════════════════ */

export interface ClubOption { value: string; label: string; matches: number }

export interface ClubChoice {
  slug: string;
  name: string;
  colour: string | null;
  /** The matches he played for this club; null when the club split is
   *  unknown (no WhoScored events), so nothing is filtered. */
  keys: Set<string> | null;
  options: ClubOption[];
  /** Set when a default was chosen for a player with two clubs. */
  note: string | null;
}

/** 2026 from August 2026 to July 2027: the season under way. */
export function currentSeasonStartYear(now = new Date()): number {
  return now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

export interface ClubGroup { slug: string; name: string; colour: string | null; keys: Set<string>; last: string }

/** His clubs in one competition-season, the most recent first, each with
 *  the matches he played for it. Shared by the viz API and the player page. */
export async function loadClubGroups(lensPlayerId: string, scope: { competitionCode: string; seasonStartYear: number }): Promise<ClubGroup[]> {
  const rows = await getPlayerMatchClubs(lensPlayerId, scope);
  const groups = new Map<string, ClubGroup>();
  for (const r of rows) {
    if (!r.club_slug || !r.club_name) continue;
    const g = groups.get(r.club_slug) ?? { slug: r.club_slug, name: r.club_name, colour: r.club_colour, keys: new Set<string>(), last: "" };
    g.keys.add(`${r.home_team}|${r.away_team}|${r.match_date}`);
    if (r.match_date > g.last) g.last = r.match_date;
    groups.set(r.club_slug, g);
  }
  return [...groups.values()].sort((a, b) => b.last.localeCompare(a.last));
}

export async function choosePlayerClub(
  identity: { lens_player_id: string; name: string; team_name?: string | null; team_slug?: string | null; colour_primary?: string | null },
  scope: { competitionCode: string; seasonStartYear: number },
  seasonLabel: string,
  clubParam: string | undefined,
): Promise<VizResult<ClubChoice>> {
  const ordered = await loadClubGroups(identity.lens_player_id, scope);
  const groups = new Map(ordered.map((g) => [g.slug, g]));
  const options = ordered.map((g) => ({ value: g.slug, label: g.name, matches: g.keys.size }));

  if (ordered.length === 0) {
    if (clubParam) return { ok: false, status: 400, param: "club", error: `No club split is known for ${identity.name} in ${seasonLabel}; drop club.` };
    return { ok: true, data: { slug: identity.team_slug ?? "", name: identity.team_name ?? "", colour: identity.colour_primary ?? null, keys: null, options, note: null } };
  }

  const pick = (g: (typeof ordered)[number], note: string | null): VizResult<ClubChoice> => ({
    ok: true,
    data: { slug: g.slug, name: g.name, colour: g.colour ?? identity.colour_primary ?? null, keys: g.keys, options, note },
  });

  if (clubParam) {
    const g = groups.get(clubParam);
    if (!g) {
      return {
        ok: false, status: 400, param: "club", allowed: options.map((o) => o.value),
        error: `${identity.name} did not play for "${clubParam}" in ${seasonLabel}. He played for: ${options.map((o) => `${o.value} (${o.matches} matches)`).join(", ")}.`,
      };
    }
    return pick(g, null);
  }

  const others = (slug: string) => ordered.filter((g) => g.slug !== slug).map((g) => `${g.name} (club=${g.slug}, ${g.keys.size} matches)`).join(", ");
  const current = identity.team_slug ? groups.get(identity.team_slug) : undefined;
  if (current) return pick(current, ordered.length > 1 ? `His ${current.name} matches only. Also this season: ${others(current.slug)}.` : null);

  if (scope.seasonStartYear >= currentSeasonStartYear() && identity.team_slug) {
    return {
      ok: false, status: 404, param: "club", allowed: options.map((o) => o.value),
      error: `${identity.name} has no ${seasonLabel} matches for ${identity.team_name ?? identity.team_slug} yet in this competition. His matches this season were for: ${options.map((o) => `${o.label} (club=${o.value}, ${o.matches} matches)`).join(", ")}. Ask with club=... for those.`,
    };
  }
  const last = ordered[0];
  return pick(last, ordered.length > 1 ? `His ${last.name} matches, the club he finished ${seasonLabel} with. Also that season: ${others(last.slug)}.` : null);
}

/** The rows of one club's matches; all rows when the split is unknown. */
export function onlyClub<T extends { home_team?: string | null; away_team?: string | null; match_date?: string | null }>(rows: T[], club: ClubChoice): T[] {
  const keys = club.keys;
  if (!keys) return rows;
  return rows.filter((r) => keys.has(`${r.home_team}|${r.away_team}|${r.match_date}`));
}
