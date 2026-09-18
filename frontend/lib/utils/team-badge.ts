/**
 * Resolve a club name from event data to a canonical club (and its badge).
 *
 * Event rows carry WhoScored / Understat names ("Malaga", "Athletic Club",
 * "Barcelona"); `teams.name` is the Transfermarkt form ("Málaga CF",
 * "Athletic Bilbao", "FC Barcelona"). `aliases` holds every provider name for
 * the club (get_team_badges RPC), so resolution is an exact lookup on a
 * normalised key, never a substring guess. Substring matching is what once
 * resolved "Barcelona" to "RCD Espanyol Barcelona".
 *
 * Plain module (no "use client") so server components can call it too.
 */

export interface TeamBadge {
  name: string;
  normalized_name: string;
  badge_url: string | null;
  /** Provider names for this club (WhoScored, Understat, FPL, ...). */
  aliases?: string[];
}

/** Lowercase, accents stripped, letters and digits only. */
export function normTeam(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * The club `name` refers to, or null. A key shared by two clubs is treated as
 * ambiguous and resolves to nothing -- a missing badge beats a wrong one.
 */
export function findTeam(name: string | null | undefined, teams: TeamBadge[]): TeamBadge | null {
  if (!name) return null;
  const key = normTeam(name);
  if (!key) return null;

  let hit: TeamBadge | null = null;
  for (const t of teams) {
    const keys = [t.name, t.normalized_name, ...(t.aliases ?? [])].map(normTeam);
    if (!keys.includes(key)) continue;
    if (hit && hit.name !== t.name) return null;
    hit = t;
  }
  return hit;
}

/**
 * Whether two club names mean the same club. Resolves both through `teams`
 * when possible; otherwise falls back to comparing the normalised names.
 */
export function isSameTeam(
  a: string | null | undefined,
  b: string | null | undefined,
  teams: TeamBadge[],
): boolean {
  if (!a || !b) return false;
  const ta = findTeam(a, teams);
  const tb = findTeam(b, teams);
  if (ta && tb) return ta.name === tb.name;
  return normTeam(a) === normTeam(b);
}
