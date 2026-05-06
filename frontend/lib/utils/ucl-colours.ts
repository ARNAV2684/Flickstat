/**
 * UCL — colour-clash resolver.
 *
 * Several of our 4 clubs share red as their primary (Arsenal,
 * Atlético, Bayern). When two such teams play each other, using
 * both primaries on the same chart makes the home and away series
 * indistinguishable. This helper detects clashes via RGB distance
 * and falls back the away team to its secondary colour.
 *
 * Threshold of 80 was chosen so #cb3524 (Atléti) and #d20003
 * (Arsenal) collide, while #cb3524 (Atléti) and #1e3a8a (PSG navy)
 * stay distinct.
 */

function hexToRgb(hex: string | null | undefined): [number, number, number] | null {
  if (!hex) return null;
  const h = hex.replace("#", "");
  // Accept 3-char or 6-char hex
  const full = h.length === 3
    ? h.split("").map((c) => c + c).join("")
    : h;
  if (full.length !== 6) return null;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((n) => isNaN(n))) return null;
  return [r, g, b];
}

function rgbDistance(a: string, b: string): number {
  const ra = hexToRgb(a);
  const rb = hexToRgb(b);
  if (!ra || !rb) return Infinity;
  const dr = ra[0] - rb[0];
  const dg = ra[1] - rb[1];
  const db = ra[2] - rb[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

const CLASH_THRESHOLD = 80;

interface TeamColours {
  colour_primary?: string | null;
  colour_secondary?: string | null;
}

/**
 * Returns the two display colours to use for a head-to-head viz.
 * Falls back the away team to its secondary if its primary clashes
 * with the home primary, then to the supplied fallbacks if both
 * are missing or also clash.
 */
export function pickTeamColours(
  home: TeamColours,
  away: TeamColours,
  fallback: { home: string; away: string } = { home: "#3b82f6", away: "#ef4444" },
): { home: string; away: string } {
  const homeColour = home.colour_primary ?? fallback.home;
  let awayColour = away.colour_primary ?? fallback.away;

  if (rgbDistance(homeColour, awayColour) < CLASH_THRESHOLD) {
    awayColour = away.colour_secondary ?? fallback.away;
    // If even the secondary clashes (or is missing), use the fallback
    // — this only fires for the rare case of two reds with no secondary.
    if (rgbDistance(homeColour, awayColour) < CLASH_THRESHOLD) {
      awayColour = fallback.away;
    }
  }
  return { home: homeColour, away: awayColour };
}
