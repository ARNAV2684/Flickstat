import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type {
  WcPlayerHonour,
  WcPlayerJourney,
  WcPlayerProfile,
  WcSeasonForm,
  WcSeasonTotals,
  WcTmTrophy,
} from "@/types/wc";

export interface WcPlayerExtras {
  /**
   * The player's authoritative WC squad nation (single, clean value from
   * `wc_players.nationality`). Unlike the EPL `players.nationality` — which
   * lists every Transfermarkt citizenship (~41% have 2+, e.g. "Brazil\n
   * Spain") and breaks single-country badge/colour lookups — this is always
   * one country and always matches a `wc_teams` / wc-groups.json key. Null
   * when the EPL player has no WC squad row.
   */
  nationality: string | null;
  /** Legend trophy cabinet (empty for non-legends). */
  honours: WcPlayerHonour[];
}

/**
 * World Cup 2026 — WC-specific extras for a player rendered on the
 * `/worldcup/player/[slug]` page: their authoritative WC nation and their
 * legend trophy cabinet (`wc_player_honours`).
 *
 * That page resolves players through the EPL `get_player_by_slug` RPC, so all
 * it holds is an EPL `lens_player_id`. The WC data lives in the isolated `wc_`
 * pipeline keyed by `lens_wc_player_id` — a different id space. We bridge the
 * two via the **shared Transfermarkt id** (both pipelines store the player's
 * `player_id_tm`), which is the stable, name-independent join:
 *
 *   players ──player_external_ids(tm)──▶ player_id_tm
 *           ──wc_player_external_ids(tm)──▶ lens_wc_player_id
 *           ──wc_players / wc_player_honours──▶ nation + trophy rows
 *
 * Honours are legend-only (48 players); a non-legend — or any EPL player
 * without a WC squad row — returns `{ nationality: null, honours: [] }`.
 * Reads `wc_` tables directly via the anon key; folds cleanly into a
 * `get_wc_player_extras` RPC later. Static pre-tournament → cacheLife("max").
 */
async function _getWcPlayerExtrasCached(
  lensPlayerId: string,
): Promise<WcPlayerExtras> {
  "use cache";
  cacheLife("max");
  // "wc-player" = shared umbrella so a single revalidate busts BOTH this (extras,
  // keyed by EPL lens id) and the native profile (keyed by slug) for any player.
  cacheTag("wc", "wc-player", `wc-player-${lensPlayerId}`);

  const empty: WcPlayerExtras = { nationality: null, honours: [] };

  // 1. EPL player → Transfermarkt id.
  const { data: tmRows, error: tmErr } = await supabase
    .from("player_external_ids")
    .select("external_id")
    .eq("lens_player_id", lensPlayerId)
    .eq("provider", "transfermarkt")
    .limit(1);
  if (tmErr)
    throw new Error(`getWcPlayerExtras tm-id select failed: ${tmErr.message}`);
  const tmId = tmRows?.[0]?.external_id;
  if (!tmId) return empty;

  // 2. Transfermarkt id → WC player id.
  const { data: wcRows, error: wcErr } = await supabase
    .from("wc_player_external_ids")
    .select("lens_wc_player_id")
    .eq("provider", "transfermarkt")
    .eq("external_id", tmId)
    .limit(1);
  if (wcErr)
    throw new Error(`getWcPlayerExtras wc-id select failed: ${wcErr.message}`);
  const lensWcPlayerId = wcRows?.[0]?.lens_wc_player_id;
  if (!lensWcPlayerId) return empty;

  // 3. WC player id → WC nation + trophy cabinet (parallel).
  const [playerRes, honoursRes] = await Promise.all([
    supabase
      .from("wc_players")
      .select("nationality")
      .eq("lens_wc_player_id", lensWcPlayerId)
      .is("deleted_at", null)
      .limit(1),
    supabase
      .from("wc_player_honours")
      .select("honour, category, times_won, teams, seasons, trophy_url")
      .eq("lens_wc_player_id", lensWcPlayerId)
      .order("times_won", { ascending: false }),
  ]);

  if (playerRes.error)
    throw new Error(
      `getWcPlayerExtras nation select failed: ${playerRes.error.message}`,
    );
  if (honoursRes.error)
    throw new Error(
      `getWcPlayerExtras honours select failed: ${honoursRes.error.message}`,
    );

  return {
    nationality: playerRes.data?.[0]?.nationality ?? null,
    honours: (honoursRes.data ?? []) as WcPlayerHonour[],
  };
}

export async function getWcPlayerExtras(
  lensPlayerId: string,
): Promise<WcPlayerExtras> {
  return safeFallback(
    () => _getWcPlayerExtrasCached(lensPlayerId),
    { nationality: null, honours: [] },
    "getWcPlayerExtras",
  );
}

/* ───────────────────────── WC-native player profile ─────────────────────────
   The WC player page resolves from the WC pipeline (works for ALL 1,246 squad
   members), not the EPL `players` table. Slugs come from `normalized_name`
   (hyphenated); the 2 colliding names (Emi Martínez ×2, Danilo ×2) get a
   FIFA-code (+ birth-year for the same-nation Danilos) suffix so every player
   has a unique, stable URL. Table-reads via the anon key for now; folds into a
   `get_wc_player_profile` RPC later. */

interface WcSlugEntry {
  slug: string;
  lens_wc_player_id: string;
}

/** Build the global slug↔id index once (cached). Collision-aware. */
async function _wcPlayerSlugIndexCached(): Promise<WcSlugEntry[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player-slugs");

  const [playersRes, teamsRes] = await Promise.all([
    supabase
      .from("wc_players")
      .select("lens_wc_player_id, normalized_name, lens_wc_team_id, date_of_birth")
      .is("deleted_at", null),
    supabase.from("wc_teams").select("lens_wc_team_id, fifa_code"),
  ]);
  if (playersRes.error)
    throw new Error(`wcPlayerSlugIndex players failed: ${playersRes.error.message}`);
  if (teamsRes.error)
    throw new Error(`wcPlayerSlugIndex teams failed: ${teamsRes.error.message}`);

  const players = playersRes.data ?? [];
  const fifaByTeam = new Map(
    (teamsRes.data ?? []).map((t) => [t.lens_wc_team_id, t.fifa_code]),
  );
  const base = (n: string) => n.replace(/ /g, "-");

  // Count base slugs, then (for colliders) per-nation, to choose the suffix.
  const baseCounts = new Map<string, number>();
  for (const p of players) {
    const b = base(p.normalized_name);
    baseCounts.set(b, (baseCounts.get(b) ?? 0) + 1);
  }
  const nationCounts = new Map<string, number>();
  for (const p of players) {
    const b = base(p.normalized_name);
    if ((baseCounts.get(b) ?? 0) > 1) {
      const fifa = (fifaByTeam.get(p.lens_wc_team_id) ?? "xx").toLowerCase();
      const k = `${b}|${fifa}`;
      nationCounts.set(k, (nationCounts.get(k) ?? 0) + 1);
    }
  }

  return players.map((p) => {
    const b = base(p.normalized_name);
    let slug = b;
    if ((baseCounts.get(b) ?? 0) > 1) {
      const fifa = (fifaByTeam.get(p.lens_wc_team_id) ?? "xx").toLowerCase();
      slug = `${b}-${fifa}`;
      if ((nationCounts.get(`${b}|${fifa}`) ?? 0) > 1) {
        const yr = p.date_of_birth ? p.date_of_birth.slice(0, 4) : "x";
        slug = `${b}-${fifa}-${yr}`;
      }
    }
    return { slug, lens_wc_player_id: p.lens_wc_player_id };
  });
}

export async function getAllWcPlayerSlugs(): Promise<string[]> {
  const index = await safeFallback(
    _wcPlayerSlugIndexCached,
    [] as WcSlugEntry[],
    "getAllWcPlayerSlugs",
  );
  return index.map((e) => e.slug);
}

/**
 * Map of lens_wc_player_id → canonical (collision-aware) slug. Used by search
 * so its links resolve to exactly the slugs the player page is built on.
 */
export async function getWcPlayerSlugMap(): Promise<Record<string, string>> {
  const index = await safeFallback(
    _wcPlayerSlugIndexCached,
    [] as WcSlugEntry[],
    "getWcPlayerSlugMap",
  );
  const map: Record<string, string> = {};
  for (const e of index) map[e.lens_wc_player_id] = e.slug;
  return map;
}

/** Parse the raw WhoScored `season_stats_ws` (PascalCase) into clean rows,
 *  de-duped by competition (keep the entry with the most appearances). */
function parseSeasonForm(raw: unknown): WcSeasonForm[] {
  if (!Array.isArray(raw)) return [];
  const byComp = new Map<string, WcSeasonForm>();
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const o = e as Record<string, unknown>;
    const comp = typeof o.TournamentName === "string" ? o.TournamentName : null;
    if (!comp) continue;
    const num = (k: string) => (typeof o[k] === "number" ? (o[k] as number) : 0);
    const totalPasses = num("TotalPasses");
    const accPasses = num("AccuratePasses");
    const form: WcSeasonForm = {
      competition: comp,
      appsStarted: num("GameStarted"),
      appsSub: num("SubOn"),
      goals: num("Goals"),
      assists: num("Assists"),
      rating: typeof o.Rating === "number" && o.Rating > 0 ? o.Rating : null,
      manOfTheMatch: num("ManOfTheMatch"),
      shots: num("TotalShots"),
      shotsOnTarget: num("ShotsOnTarget"),
      keyPasses: num("KeyPasses"),
      totalPasses,
      accuratePasses: accPasses,
      passAccuracyPct:
        totalPasses > 0 ? Math.round((accPasses / totalPasses) * 100) : null,
      totalLongBalls: num("TotalLongBalls"),
      accurateLongBalls: num("AccurateLongBalls"),
      totalCrosses: num("TotalCrosses"),
      accurateCrosses: num("AccurateCrosses"),
      throughBalls: num("TotalThroughBalls"),
      totalTackles: num("TotalTackles"),
      interceptions: num("Interceptions"),
      clearances: num("TotalClearances"),
      aerialWon: num("AerialWon"),
      aerialLost: num("AerialLost"),
      dribbles: num("Dribbles"),
      dispossessed: num("Dispossesed"),
      fouls: num("Fouls"),
      wasFouled: num("WasFouled"),
      offsides: num("Offsides"),
      yellow: num("Yellow"),
      red: num("Red"),
    };
    const prev = byComp.get(comp);
    if (!prev || form.appsStarted + form.appsSub > prev.appsStarted + prev.appsSub)
      byComp.set(comp, form);
  }
  return [...byComp.values()].sort(
    (a, b) => b.appsStarted + b.appsSub - (a.appsStarted + a.appsSub),
  );
}

/** Aggregate the per-competition rows into season totals. Counting stats are
 *  summed; rating is appearance-weighted; pass% is recomputed from totals. */
function computeSeasonTotals(form: WcSeasonForm[]): WcSeasonTotals | null {
  if (form.length === 0) return null;
  const sum = (pick: (f: WcSeasonForm) => number) =>
    form.reduce((acc, f) => acc + pick(f), 0);

  const apps = sum((f) => f.appsStarted + f.appsSub);
  let ratingWeight = 0;
  let ratingAcc = 0;
  for (const f of form) {
    const a = f.appsStarted + f.appsSub;
    if (f.rating != null && a > 0) {
      ratingAcc += f.rating * a;
      ratingWeight += a;
    }
  }
  const totalPasses = sum((f) => f.totalPasses);
  const accuratePasses = sum((f) => f.accuratePasses);

  return {
    apps,
    goals: sum((f) => f.goals),
    assists: sum((f) => f.assists),
    rating: ratingWeight > 0 ? Number((ratingAcc / ratingWeight).toFixed(2)) : null,
    manOfTheMatch: sum((f) => f.manOfTheMatch),
    shots: sum((f) => f.shots),
    shotsOnTarget: sum((f) => f.shotsOnTarget),
    keyPasses: sum((f) => f.keyPasses),
    passAccuracyPct:
      totalPasses > 0 ? Math.round((accuratePasses / totalPasses) * 100) : null,
    totalLongBalls: sum((f) => f.totalLongBalls),
    accurateLongBalls: sum((f) => f.accurateLongBalls),
    totalCrosses: sum((f) => f.totalCrosses),
    accurateCrosses: sum((f) => f.accurateCrosses),
    throughBalls: sum((f) => f.throughBalls),
    totalTackles: sum((f) => f.totalTackles),
    interceptions: sum((f) => f.interceptions),
    clearances: sum((f) => f.clearances),
    aerialWon: sum((f) => f.aerialWon),
    aerialLost: sum((f) => f.aerialLost),
    dribbles: sum((f) => f.dribbles),
    dispossessed: sum((f) => f.dispossessed),
    fouls: sum((f) => f.fouls),
    wasFouled: sum((f) => f.wasFouled),
    offsides: sum((f) => f.offsides),
    yellow: sum((f) => f.yellow),
    red: sum((f) => f.red),
    dribblesAttempted: null,
    xG: null,
    xA: null,
  };
}

/** Parse the raw TM `trophies_tm` ([{title,count,badge_url}]) into clean rows. */
function parseTmTrophies(raw: unknown): WcTmTrophy[] {
  if (!Array.isArray(raw)) return [];
  const out: WcTmTrophy[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") continue;
    const o = e as Record<string, unknown>;
    const title = typeof o.title === "string" ? o.title.trim() : null;
    if (!title) continue;
    out.push({
      title,
      count: typeof o.count === "number" ? o.count : 1,
      badge_url: typeof o.badge_url === "string" ? o.badge_url : null,
    });
  }
  return out;
}

/** Resolve the EPL profile slug for a dual player (via shared TM id), else null. */
async function resolveEplSlug(tmId: string | null): Promise<string | null> {
  if (!tmId) return null;
  const { data: eplRows } = await supabase
    .from("player_external_ids")
    .select("lens_player_id")
    .eq("provider", "transfermarkt")
    .eq("external_id", tmId)
    .limit(1);
  const eplId = eplRows?.[0]?.lens_player_id;
  if (!eplId) return null;
  const { data: pRows } = await supabase
    .from("players")
    .select("normalized_name")
    .eq("lens_player_id", eplId)
    .is("deleted_at", null)
    .limit(1);
  const norm = pRows?.[0]?.normalized_name;
  return norm ? norm.replace(/ /g, "-") : null;
}

async function _getWcPlayerProfileCached(
  slug: string,
): Promise<WcPlayerProfile | null> {
  "use cache";
  cacheLife("max");
  // "wc-player" umbrella (see _getWcPlayerExtrasCached) so one bust covers both tag keys.
  cacheTag("wc", "wc-player", `wc-player-profile-${slug}`);

  const index = await _wcPlayerSlugIndexCached();
  const entry = index.find((e) => e.slug === slug);
  if (!entry) return null;
  const id = entry.lens_wc_player_id;

  const { data: prows, error: pErr } = await supabase
    .from("wc_players")
    .select(
      "lens_wc_player_id, full_name, normalized_name, first_name, last_name, position, date_of_birth, nationality, photo_url, cutout_url, market_value_eur, club_team, lens_wc_team_id, shirt_number, is_legend, international_caps, international_goals",
    )
    .eq("lens_wc_player_id", id)
    .is("deleted_at", null)
    .limit(1);
  if (pErr)
    throw new Error(`getWcPlayerProfile player failed: ${pErr.message ?? JSON.stringify(pErr)}`);
  const p = prows?.[0];
  if (!p) return null;

  // Provider id bridges (WhoScored for form, Transfermarkt for EPL cross-link).
  const { data: extIds, error: extErr } = await supabase
    .from("wc_player_external_ids")
    .select("provider, external_id")
    .eq("lens_wc_player_id", id)
    .in("provider", ["whoscored", "transfermarkt"]);
  if (extErr)
    throw new Error(`getWcPlayerProfile ext-ids failed: ${extErr.message ?? JSON.stringify(extErr)}`);
  const wsId = extIds?.find((e) => e.provider === "whoscored")?.external_id ?? null;
  const tmId =
    extIds?.find((e) => e.provider === "transfermarkt")?.external_id ?? null;

  const [nationRes, wsRes, historyRes, honoursRes, eplSlug, tmTrophiesRes] =
    await Promise.all([
    p.lens_wc_team_id
      ? supabase
          .from("wc_teams")
          .select(
            "lens_wc_team_id, country_name, normalized_name, fifa_code, badge_url, colour_primary, colour_secondary",
          )
          .eq("lens_wc_team_id", p.lens_wc_team_id)
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
    wsId
      ? supabase
          .from("wc_raw_whoscored_player_profiles")
          .select("season_stats_ws, overall_rating_ws, positions_ws, height_ws")
          .eq("player_id_ws", wsId)
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("wc_player_history")
      .select(
        "tournament_year, appearances, goals, assists, finish_with_team, notable_note",
      )
      .eq("lens_wc_player_id", id)
      .order("tournament_year", { ascending: false }),
    supabase
      .from("wc_player_honours")
      .select("honour, category, times_won, teams, seasons, trophy_url")
      .eq("lens_wc_player_id", id)
      .order("times_won", { ascending: false }),
    resolveEplSlug(tmId),
    tmId
      ? supabase
          .from("wc_raw_transfermarkt_players")
          .select("trophies_tm, height_tm")
          .eq("player_id_tm", tmId)
          .limit(1)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const nation = nationRes.data?.[0] ?? null;
  const ws = wsRes.data?.[0] ?? null;
  const tmRow = tmTrophiesRes.data?.[0] ?? null;
  const seasonForm = parseSeasonForm(ws?.season_stats_ws);
  const tmTrophies = parseTmTrophies(tmRow?.trophies_tm);

  return {
    lens_wc_player_id: p.lens_wc_player_id,
    slug,
    full_name: p.full_name,
    first_name: p.first_name,
    last_name: p.last_name,
    position: p.position,
    date_of_birth: p.date_of_birth,
    nationality: p.nationality,
    photo_url: p.photo_url,
    cutout_url: p.cutout_url,
    market_value_eur: p.market_value_eur,
    club_team: p.club_team,
    shirt_number: p.shirt_number,
    is_legend: p.is_legend ?? false,
    international_caps: p.international_caps,
    international_goals: p.international_goals,
    nation: nation
      ? {
          lens_wc_team_id: nation.lens_wc_team_id,
          country_name: nation.country_name,
          normalized_name: nation.normalized_name,
          fifa_code: nation.fifa_code,
          badge_url: nation.badge_url,
          colour_primary: nation.colour_primary,
          colour_secondary: nation.colour_secondary,
        }
      : null,
    overall_rating_ws: ws?.overall_rating_ws ?? null,
    positions_ws: ws?.positions_ws ?? null,
    height_ws: ws?.height_ws ?? null,
    height_tm: tmRow?.height_tm ?? null,
    seasonForm,
    seasonTotals: computeSeasonTotals(seasonForm),
    journey: (historyRes.data ?? []) as WcPlayerJourney[],
    honours: (honoursRes.data ?? []) as WcPlayerHonour[],
    tmTrophies,
    eplSlug,
  };
}

export async function getWcPlayerProfile(
  slug: string,
): Promise<WcPlayerProfile | null> {
  return safeFallback(
    () => _getWcPlayerProfileCached(slug),
    null,
    "getWcPlayerProfile",
  );
}
