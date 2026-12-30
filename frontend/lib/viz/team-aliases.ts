import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/* ═══════════════════════════════════════════════════════════
   Every name a club goes by, for the lookups (find_team, find_match,
   /v1/resolve). Our own name and slug, plus every provider's name from
   team_external_ids: "Man City", "Spurs", "Wolves", "Atletico", and the
   short names the matches table itself uses ("Tottenham", "Barcelona"),
   which are not our display names. Held per server instance for an hour:
   a few thousand short rows that change when a club is added.
   ═══════════════════════════════════════════════════════════ */

export interface ClubNames {
  id: string;
  /** Every spelling, as stored, for querying tables by name. */
  raw: string[];
  /** The same, folded (see fold), for matching what a user typed. */
  folded: string[];
}

/** Lower case, accents off, letters and digits only: "Atlético" = "atletico". */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

let cache: { at: number; clubs: Promise<ClubNames[]> } | null = null;

async function load(): Promise<ClubNames[]> {
  const db = createAdminClient();
  const [teams, ext] = await Promise.all([
    db.from("teams").select("lens_team_id, name, normalized_name"),
    db.from("team_external_ids").select("lens_team_id, provider_name, external_id"),
  ]);
  if (teams.error || ext.error) throw new Error("team names failed to load");
  const byId = new Map<string, Set<string>>();
  const add = (id: string, n: string | null) => {
    // Numeric external ids (BSD, FPL, Transfermarkt) are not names.
    if (!n || /^\d+$/.test(n) || n.endsWith("-alias")) return;
    (byId.get(id) ?? byId.set(id, new Set()).get(id)!).add(n);
  };
  for (const t of teams.data) {
    add(t.lens_team_id, t.name);
    add(t.lens_team_id, t.normalized_name);
  }
  for (const e of ext.data) {
    add(e.lens_team_id, e.provider_name);
    add(e.lens_team_id, e.external_id);
  }
  return [...byId].map(([id, names]) => {
    const raw = [...names];
    return { id, raw, folded: [...new Set(raw.map(fold))].filter(Boolean) };
  });
}

export async function allClubs(): Promise<ClubNames[]> {
  if (!cache || Date.now() - cache.at > 3600_000) {
    const clubs = load();
    cache = { at: Date.now(), clubs };
    clubs.catch(() => { cache = null; });
  }
  return cache.clubs;
}

/** The clubs a typed name means. A name a club is known by exactly wins;
 *  otherwise every club with a name containing it ("man" is too short to
 *  reach here: callers need 3+ characters). */
export async function clubsFor(term: string): Promise<ClubNames[]> {
  const t = fold(term);
  if (t.length < 3) return [];
  const clubs = await allClubs();
  const exact = clubs.filter((c) => c.folded.includes(t));
  if (exact.length) return exact;
  const wordStart = new RegExp(`(^| )${t.replace(/[^a-z0-9 ]/g, "")}`);
  return clubs.filter((c) => c.folded.some((n) => wordStart.test(n)));
}
