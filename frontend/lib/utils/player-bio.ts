/**
 * Age and height for display, falling back from WhoScored to canonical.
 *
 * WHY A FALLBACK IS NEEDED AT ALL. Age and height were read straight off
 * `age_ws` / `height_ws`, which come from a per-player WhoScored profile
 * visit. That visit is the fragile part of the scrape — a Cloudflare streak
 * aborts it while the stats gathered from the team feed still get written —
 * so a squad can end up with complete stats and no bio at all. Four clubs
 * were in exactly that state: Chelsea, Fulham, Barcelona and Osasuna, every
 * player, age and height rendering as an em dash.
 *
 * The information was never missing. Transfermarkt is our master identity
 * source and `players.date_of_birth` / `players.height` had it the whole
 * time — Lamine Yamal was 2007-07-13 and 1,83 m in the database while his
 * page showed nothing. get_player_by_slug already returns both columns, so
 * this is only a matter of reading them.
 *
 * The scraper-side cause is fixed separately (see _get_already_scraped in
 * scrapers/whoscored_profiles.py). This is the belt to that braces: a
 * supplementary provider failing should degrade a page, not blank a field we
 * hold ourselves.
 */

interface BioSource {
  age_ws?: number | null;
  height_ws?: string | null;
  date_of_birth?: string | null;
  height?: string | null;
}

/** Whole years between a date of birth and today. */
function yearsSince(iso: string): number | null {
  const dob = new Date(iso);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDelta = now.getUTCMonth() - dob.getUTCMonth();
  // Birthday not reached yet this year.
  if (monthDelta < 0 || (monthDelta === 0 && now.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 && age < 120 ? age : null;
}

/**
 * Age in years, preferring WhoScored's own figure and falling back to one
 * derived from the canonical date of birth.
 *
 * WhoScored first because it is what the rest of the page's stats come from,
 * so the two agree; the derived value only appears where WhoScored has none.
 */
export function displayAge(p: BioSource): number | null {
  if (p.age_ws != null) return p.age_ws;
  return p.date_of_birth ? yearsSince(p.date_of_birth) : null;
}

/**
 * Height as centimetres.
 *
 * The two sources disagree on format — WhoScored sends "190cm", Transfermarkt
 * "1,83 m" with a comma decimal — and putting those side by side in a compare
 * table looks like a rendering fault. Both are parsed to a single "183cm"
 * form. Anything unparseable is passed through rather than dropped, so an
 * unexpected format still shows the reader something.
 */
export function displayHeight(p: BioSource): string | null {
  const raw = p.height_ws ?? p.height;
  if (!raw) return null;

  const cm = raw.match(/(\d+)\s*cm/i);
  if (cm) return `${cm[1]}cm`;

  // "1,83 m" / "1.83 m" / "1,83"
  const m = raw.match(/(\d)[.,](\d{1,2})\s*m?/);
  if (m) return `${Math.round(parseFloat(`${m[1]}.${m[2].padEnd(2, "0")}`) * 100)}cm`;

  return raw;
}
