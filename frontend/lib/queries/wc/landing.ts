import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import { getWcPlayerSlugMap } from "@/lib/queries/wc/players";
import { matchResult } from "@/lib/utils/match-result";
import type {
  WcFixtureRow,
  WcHeroCard,
  WcLegendCard,
  WcScorerRow,
} from "@/types/wc";

/**
 * World Cup 2026 — hub "living dashboard" reads, backed by the get_wc_*
 * homepage RPCs (migration 0016). Same house pattern as the rest of the WC
 * layer: an inner `"use cache"` fn that throws on error + cacheLife("max") +
 * cacheTag("wc", "wc-landing"), behind safeFallback (a cached null poisons
 * forever otherwise — see lib/queries/safe-cache.ts).
 *
 * The coarse "wc" tag is busted by the post-scrape revalidate
 * (`POST /api/revalidate {tags:["wc"]}`), so once the live pipeline lands
 * finished matches + wc_raw_bsd_player_stats, the empty sections (results,
 * top scorers, heroes) fill in automatically without a redeploy.
 */

async function _getWcUpcomingFixturesCached(lim: number): Promise<WcFixtureRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_upcoming_fixtures", { lim });
  if (error) throw new Error(`getWcUpcomingFixtures RPC failed: ${error.message}`);
  return (data ?? []) as WcFixtureRow[];
}

export async function getWcUpcomingFixtures(lim = 5): Promise<WcFixtureRow[]> {
  return safeFallback(
    () => _getWcUpcomingFixturesCached(lim),
    [],
    "getWcUpcomingFixtures",
  );
}

async function _getWcRecentResultsCached(lim: number): Promise<WcFixtureRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_recent_results", { lim });
  if (error) throw new Error(`getWcRecentResults RPC failed: ${error.message}`);
  return (data ?? []) as WcFixtureRow[];
}

export async function getWcRecentResults(lim = 6): Promise<WcFixtureRow[]> {
  return safeFallback(
    () => _getWcRecentResultsCached(lim),
    [],
    "getWcRecentResults",
  );
}

async function _getWcTopScorersCached(lim: number): Promise<WcScorerRow[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_top_scorers", { lim });
  if (error) throw new Error(`getWcTopScorers RPC failed: ${error.message}`);
  return (data ?? []) as WcScorerRow[];
}

export async function getWcTopScorers(lim = 10): Promise<WcScorerRow[]> {
  return safeFallback(() => _getWcTopScorersCached(lim), [], "getWcTopScorers");
}

// ─── "The Last Dance" legends rail ───────────────────────────────────────────
// (Replaced the Young Guns / Star Power rails — unfamiliar names + a money
// stat made a weak hub lead. The get_wc_young_players / get_wc_star_players
// RPCs still exist in the DB, just unused.)

/** Fixed reference date (tournament kickoff) for age — the hub is statically
 *  prerendered, so we must never read the current clock at render. */
const WC_KICKOFF = { y: 2026, m: 6, d: 11 };

function ageAtKickoff(dob: string | null): number | null {
  if (!dob) return null;
  const [y, m, d] = dob.split("-").map(Number);
  if (!y || !m || !d) return null;
  let age = WC_KICKOFF.y - y;
  if (m > WC_KICKOFF.m || (m === WC_KICKOFF.m && d > WC_KICKOFF.d)) age -= 1;
  return age;
}

/** Higher = deeper run. Matches the wc_finish_enum labels. */
const FINISH_RANK: Record<string, number> = {
  Winner: 7,
  "Runner-up": 6,
  Third: 5,
  Fourth: 4,
  "Quarter-final": 3,
  "Round of 16": 2,
  "Group stage": 1,
};

const FINISH_LABEL: Record<string, string> = {
  Winner: "Champion",
  "Runner-up": "Finalist",
  Third: "Semi-finalist",
  Fourth: "Semi-finalist",
  "Quarter-final": "Quarter-finalist",
  "Round of 16": "Last 16",
  "Group stage": "Group stage",
};

type HistoryRow = {
  lens_wc_player_id: string;
  tournament_year: number;
  finish_with_team: string | null;
  notable_note: string | null;
};

/** "Champion 2022 · Golden Ball ×2" — best finish, then the marquee honour. */
function buildHook(rows: HistoryRow[]): string {
  let best: HistoryRow | null = null;
  for (const r of rows) {
    const rank = r.finish_with_team ? (FINISH_RANK[r.finish_with_team] ?? 0) : 0;
    const bestRank = best?.finish_with_team
      ? (FINISH_RANK[best.finish_with_team] ?? 0)
      : 0;
    if (!best || rank > bestRank || (rank === bestRank && r.tournament_year > best.tournament_year)) {
      best = r;
    }
  }
  const parts: string[] = [];
  if (best?.finish_with_team) {
    parts.push(`${FINISH_LABEL[best.finish_with_team] ?? best.finish_with_team} ${best.tournament_year}`);
  }

  const goldenBalls = rows.filter((r) => /golden ball/i.test(r.notable_note ?? ""));
  if (goldenBalls.length > 1) {
    parts.push(`Golden Ball ×${goldenBalls.length}`);
  } else if (goldenBalls.length === 1) {
    parts.push(`Golden Ball ${goldenBalls[0].tournament_year}`);
  } else {
    // No Golden Ball — fall back to the most recent curated note, if any.
    const noted = rows
      .filter((r) => r.notable_note)
      .sort((a, b) => b.tournament_year - a.tournament_year)[0];
    if (noted?.notable_note) parts.push(noted.notable_note);
  }
  return parts.join(" · ");
}

/**
 * The 48 curated legends (current squad members with `wc_player_history`
 * rows), ranked by international goals then caps — surfacing the household
 * names (Ronaldo, Messi, Lewandowski, Kane, Neymar…) first. Keyed off the
 * history table, NOT `wc_players.is_legend` (that flag was found wiped by a
 * resolver re-run; the history rows are the durable source).
 */
async function _getWcLegendsCached(lim: number): Promise<WcLegendCard[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data: hist, error: hErr } = await supabase
    .from("wc_player_history")
    .select("lens_wc_player_id, tournament_year, finish_with_team, notable_note");
  if (hErr) throw new Error(`getWcLegends history select failed: ${hErr.message}`);
  const rows = (hist ?? []) as HistoryRow[];
  if (rows.length === 0) return [];

  const byPlayer = new Map<string, HistoryRow[]>();
  for (const r of rows) {
    const list = byPlayer.get(r.lens_wc_player_id);
    if (list) list.push(r);
    else byPlayer.set(r.lens_wc_player_id, [r]);
  }
  const ids = [...byPlayer.keys()];

  const [playersRes, slugMap] = await Promise.all([
    supabase
      .from("wc_players")
      .select(
        "lens_wc_player_id, full_name, date_of_birth, photo_url, cutout_url, international_caps, international_goals, lens_wc_team_id",
      )
      .in("lens_wc_player_id", ids)
      .is("deleted_at", null),
    getWcPlayerSlugMap(),
  ]);
  if (playersRes.error)
    throw new Error(`getWcLegends players select failed: ${playersRes.error.message}`);
  const players = playersRes.data ?? [];

  const teamIds = [...new Set(players.map((p) => p.lens_wc_team_id).filter(Boolean))];
  const { data: teams, error: tErr } = teamIds.length
    ? await supabase
        .from("wc_teams")
        .select("lens_wc_team_id, country_name, badge_url, colour_primary")
        .in("lens_wc_team_id", teamIds)
    : { data: [], error: null };
  if (tErr) throw new Error(`getWcLegends teams select failed: ${tErr.message}`);
  const teamById = new Map((teams ?? []).map((t) => [t.lens_wc_team_id, t]));

  const cards: WcLegendCard[] = players.map((p) => {
    const history = byPlayer.get(p.lens_wc_player_id) ?? [];
    const team = p.lens_wc_team_id ? teamById.get(p.lens_wc_team_id) : null;
    return {
      lens_wc_player_id: p.lens_wc_player_id,
      slug: slugMap[p.lens_wc_player_id] ?? null,
      full_name: p.full_name,
      photo_url: p.photo_url ?? p.cutout_url ?? null,
      country_name: team?.country_name ?? null,
      nation_badge: team?.badge_url ?? null,
      nation_colour: team?.colour_primary ?? null,
      age: ageAtKickoff(p.date_of_birth),
      caps: p.international_caps,
      goals: p.international_goals,
      tournament_no: history.length + 1,
      hook: buildHook(history),
    };
  });

  // Household names first: goalscoring legends, then by caps.
  cards.sort(
    (a, b) => (b.goals ?? 0) - (a.goals ?? 0) || (b.caps ?? 0) - (a.caps ?? 0),
  );
  return cards.slice(0, lim);
}

export async function getWcLegends(lim = 8): Promise<WcLegendCard[]> {
  return safeFallback(() => _getWcLegendsCached(lim), [], "getWcLegends");
}

async function _getWcMatchdayHeroesCached(): Promise<WcHeroCard[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data, error } = await supabase.rpc("get_wc_matchday_heroes");
  if (error) throw new Error(`getWcMatchdayHeroes RPC failed: ${error.message}`);
  return (data ?? []) as WcHeroCard[];
}

export async function getWcMatchdayHeroes(): Promise<WcHeroCard[]> {
  return safeFallback(_getWcMatchdayHeroesCached, [], "getWcMatchdayHeroes");
}

/**
 * The single match to feature at the very top of the hub. Priority:
 *   live → most recent finished result → next upcoming fixture.
 *
 * Liveness is owned by `wc_live_snapshots` (status='live') — the SAME source
 * the match page's WcLiveRegion subscribes to over Realtime — NOT
 * `wc_matches.status` (which only ever holds notstarted/scheduled/finished).
 * We return the match's `lens_wc_match_id` so the (client) featured card can
 * subscribe to the live snapshot and tick the score in real time over the
 * websocket. This cached read just picks WHICH match leads; the live score
 * itself comes from the client subscription.
 */
export type WcFeaturedKind = "live" | "result" | "upcoming";
export type WcFeaturedLive = {
  homeScore: number | null;
  awayScore: number | null;
  minute: number | null;
  period: string | null;
};
/** A fixture the predict bar can point at; lensMatchId lets the client
 *  subscribe to its live snapshot so the bar rolls forward at kickoff. */
export type WcPredictTarget = { match: WcFixtureRow; lensMatchId: string };

export type WcFeatured = {
  match: WcFixtureRow;
  lensMatchId: string;
  kind: WcFeaturedKind;
  /** Initial live score from the server snapshot when kind='live'. */
  live: WcFeaturedLive | null;
  /**
   * The next matches a user can actually PREDICT (≤2), in kickoff order —
   * earliest not-yet-started fixtures excluding every currently-live match
   * (live matches still carry status 'notstarted' in wc_matches; predictions
   * lock at kickoff) and excluding the featured match itself.
   *
   * Two entries so the rolling works client-side between cache revalidations:
   * the card subscribes to queue[0]'s snapshot, and the moment it kicks off it
   * is promoted to the featured slot while the predict bar rolls to queue[1]
   * (e.g. Canada–Bosnia live → predict USA–Paraguay; USA–Paraguay kicks off →
   * featured slot shows it live, predict rolls to Qatar–Switzerland).
   */
  predictQueue: WcPredictTarget[];
} | null;

/** Map a raw wc_matches row + its two teams into the WcFixtureRow shape. */
async function _resolveFixture(row: {
  match_no: number;
  kickoff_utc: string | null;
  status: string | null;
  stage: string | null;
  stadium: string | null;
  home_score: number | null;
  away_score: number | null;
  home_team_id: string | null;
  away_team_id: string | null;
  home_slot_label: string | null;
  away_slot_label: string | null;
}): Promise<WcFixtureRow> {
  const ids = [row.home_team_id, row.away_team_id].filter(Boolean) as string[];
  const { data: teams } = ids.length
    ? await supabase
        .from("wc_teams")
        .select(
          "lens_wc_team_id, country_name, normalized_name, badge_url, colour_primary, fifa_code",
        )
        .in("lens_wc_team_id", ids)
    : { data: [] };
  const byId = new Map((teams ?? []).map((t) => [t.lens_wc_team_id, t]));
  const h = row.home_team_id ? byId.get(row.home_team_id) : null;
  const a = row.away_team_id ? byId.get(row.away_team_id) : null;
  return {
    match_no: row.match_no,
    kickoff_utc: row.kickoff_utc,
    status: row.status,
    stage: row.stage,
    stadium: row.stadium,
    home_score: row.home_score,
    away_score: row.away_score,
    home_team_id: row.home_team_id,
    home_country: h?.country_name ?? null,
    home_normalized: h?.normalized_name ?? null,
    home_badge: h?.badge_url ?? null,
    home_colour: h?.colour_primary ?? null,
    home_fifa: h?.fifa_code ?? null,
    away_team_id: row.away_team_id,
    away_country: a?.country_name ?? null,
    away_normalized: a?.normalized_name ?? null,
    away_badge: a?.badge_url ?? null,
    away_colour: a?.colour_primary ?? null,
    away_fifa: a?.fifa_code ?? null,
    home_slot_label: row.home_slot_label,
    away_slot_label: row.away_slot_label,
  };
}

const _FIXTURE_COLS =
  "lens_wc_match_id, match_no, kickoff_utc, status, stage, stadium, home_score, away_score, home_team_id, away_team_id, home_slot_label, away_slot_label, bsd_event_id";

/**
 * Attach extra-time / penalty-shootout sub-scores to a finished featured
 * match, from the raw BSD layer (same source getWcBracket uses — see
 * lib/utils/match-result.ts for why BOTH must be checked, in that order,
 * by anything deciding "who won" from a level score). Without this the
 * featured card can't show the shootout tally (e.g. Switzerland 0-0
 * Colombia, 4-3 on pens) the way Recent Results already does.
 */
async function _attachEtPens(
  match: WcFixtureRow,
  bsdEventId: number | null,
): Promise<void> {
  if (bsdEventId == null) return;
  const { data } = await supabase
    .from("wc_raw_bsd_matches")
    .select("extra_time_score, penalty_shootout")
    .eq("bsd_event_id", bsdEventId)
    .maybeSingle();
  match.extra_time_score = (data?.extra_time_score as { home: number; away: number } | null) ?? null;
  match.penalty_shootout = (data?.penalty_shootout as { home: number; away: number } | null) ?? null;
}

/** Load one wc_matches row → {fixture row, lens id} (teams resolved). */
async function _featuredFromRow(
  row: { lens_wc_match_id: string } & Parameters<typeof _resolveFixture>[0],
): Promise<{ match: WcFixtureRow; lensMatchId: string }> {
  return { match: await _resolveFixture(row), lensMatchId: row.lens_wc_match_id };
}

/**
 * The next ≤2 not-yet-started fixtures in kickoff order, excluding
 * `excludeIds` (live matches + the featured match). Live matches must be
 * excluded by id — their wc_matches.status still says 'notstarted', so a
 * status filter alone would offer an ongoing match for prediction.
 */
async function _predictQueue(excludeIds: string[]): Promise<WcPredictTarget[]> {
  let q = supabase
    .from("wc_matches")
    .select(_FIXTURE_COLS)
    .in("status", ["scheduled", "notstarted"])
    .order("kickoff_utc", { ascending: true })
    .limit(2);
  if (excludeIds.length) {
    q = q.not("lens_wc_match_id", "in", `(${excludeIds.join(",")})`);
  }
  const { data } = await q;
  return Promise.all((data ?? []).map((row) => _featuredFromRow(row)));
}

async function _getWcFeaturedMatchCached(): Promise<WcFeatured> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  // ALL currently-live matches (group stage has simultaneous kickoffs) —
  // source of truth is wc_live_snapshots.status='live' (wc_matches.status
  // never holds 'live'). Most recently updated leads the featured slot.
  const { data: liveSnaps } = await supabase
    .from("wc_live_snapshots")
    .select("lens_wc_match_id, home_score, away_score, minute, period")
    .eq("status", "live")
    .order("updated_at", { ascending: false });
  const liveIds = (liveSnaps ?? []).map((s) => s.lens_wc_match_id);

  // 1. A live match wins the top slot.
  const snap = liveSnaps?.[0];
  if (snap) {
    const { data: row } = await supabase
      .from("wc_matches")
      .select(_FIXTURE_COLS)
      .eq("lens_wc_match_id", snap.lens_wc_match_id)
      .maybeSingle();
    if (row) {
      const { match, lensMatchId } = await _featuredFromRow(row);
      // Snapshot score is more current than wc_matches.
      match.home_score = snap.home_score;
      match.away_score = snap.away_score;
      return {
        match,
        lensMatchId,
        kind: "live",
        live: {
          homeScore: snap.home_score,
          awayScore: snap.away_score,
          minute: snap.minute,
          period: snap.period,
        },
        predictQueue: await _predictQueue(liveIds),
      };
    }
  }

  // 2. Most recent finished result.
  const { data: finishedRows } = await supabase
    .from("wc_matches")
    .select(_FIXTURE_COLS)
    .eq("status", "finished")
    .order("kickoff_utc", { ascending: false })
    .limit(1);
  if (finishedRows && finishedRows.length) {
    const { match, lensMatchId } = await _featuredFromRow(finishedRows[0]);
    // ET/pens sub-scores so the card can show a shootout tally + the right
    // winner — a pens-decided knockout stays level in home/away_score by design.
    await _attachEtPens(match, finishedRows[0].bsd_event_id ?? null);
    return {
      match,
      lensMatchId,
      kind: "result",
      live: null,
      predictQueue: await _predictQueue(liveIds),
    };
  }

  // 3. Next upcoming fixture (not yet started, not live).
  let upQ = supabase
    .from("wc_matches")
    .select(_FIXTURE_COLS)
    .in("status", ["scheduled", "notstarted"])
    .order("kickoff_utc", { ascending: true })
    .limit(1);
  if (liveIds.length) {
    upQ = upQ.not("lens_wc_match_id", "in", `(${liveIds.join(",")})`);
  }
  const { data: upRows } = await upQ;
  if (upRows && upRows.length) {
    const { match, lensMatchId } = await _featuredFromRow(upRows[0]);
    return {
      match,
      lensMatchId,
      kind: "upcoming",
      live: null,
      // Exclude the featured match itself: when it kicks off (the client
      // flips it to Live over the websocket), the predict bar must roll to
      // the FOLLOWING fixture, not point back at the now-ongoing match.
      predictQueue: await _predictQueue([...liveIds, lensMatchId]),
    };
  }

  return null;
}

export async function getWcFeaturedMatch(): Promise<WcFeatured> {
  return safeFallback(_getWcFeaturedMatchCached, null, "getWcFeaturedMatch");
}

/**
 * Tournament champion for the hub's celebration banner — the Final
 * (match_no 104, stable FIFA numbering) once it's finished. Null before
 * then, so the banner just doesn't render. Uses the same ET/pens "who won"
 * priority as everything else (matchResult, lib/utils/match-result.ts) — a
 * pens-decided final is level in home_score/away_score by design and would
 * otherwise read as a draw. titleCount is computed live from wc_team_history
 * ("Winner" rows) + 1: the history table is the frozen pre-tournament seed,
 * so it doesn't (and can't) already include this year's win.
 */
export interface WcChampion {
  countryName: string;
  normalizedName: string;
  badgeUrl: string | null;
  colourPrimary: string | null;
  colourSecondary: string | null;
  runnerUpName: string;
  /** e.g. "1-0" or "0-0 (4-3 pens)" — always the regulation/ET score, with a
   *  penalty tally appended only when that's how it was decided. */
  scoreLine: string;
  decidedBy: "regulation" | "extra_time" | "penalties";
  /** Past "Winner" finishes in wc_team_history, plus this one. */
  titleCount: number;
}

const WC_FINAL_MATCH_NO = 104;

async function _getWcChampionCached(): Promise<WcChampion | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-landing");

  const { data: matchRows, error: matchErr } = await supabase
    .from("wc_matches")
    .select("status, home_score, away_score, bsd_event_id, home_team_id, away_team_id")
    .eq("match_no", WC_FINAL_MATCH_NO)
    .limit(1);
  if (matchErr) throw new Error(`getWcChampion match failed: ${matchErr.message}`);
  const m = matchRows?.[0];
  if (!m || m.status !== "finished" || !m.home_team_id || !m.away_team_id) return null;

  const { data: rawRow, error: rawErr } =
    m.bsd_event_id != null
      ? await supabase
          .from("wc_raw_bsd_matches")
          .select("extra_time_score, penalty_shootout")
          .eq("bsd_event_id", m.bsd_event_id)
          .maybeSingle()
      : { data: null, error: null };
  if (rawErr) throw new Error(`getWcChampion raw BSD failed: ${rawErr.message}`);
  const etScore = rawRow?.extra_time_score as { home: number; away: number } | null;
  const pens = rawRow?.penalty_shootout as { home: number; away: number } | null;

  const result = matchResult({
    home_score: m.home_score,
    away_score: m.away_score,
    extra_time_score: etScore ?? null,
    penalty_shootout: pens ?? null,
  });
  if (!result.homeWin && !result.awayWin) return null; // shouldn't happen for a Final, but never claim a fake champion

  const winnerId = result.homeWin ? m.home_team_id : m.away_team_id;
  const loserId = result.homeWin ? m.away_team_id : m.home_team_id;

  const { data: teams, error: teamsErr } = await supabase
    .from("wc_teams")
    .select("lens_wc_team_id, country_name, normalized_name, badge_url, colour_primary, colour_secondary")
    .in("lens_wc_team_id", [winnerId, loserId]);
  if (teamsErr) throw new Error(`getWcChampion teams failed: ${teamsErr.message}`);
  const winner = teams?.find((t) => t.lens_wc_team_id === winnerId);
  const loser = teams?.find((t) => t.lens_wc_team_id === loserId);
  if (!winner) return null;

  const { count: pastTitles, error: historyErr } = await supabase
    .from("wc_team_history")
    .select("id", { count: "exact", head: true })
    .eq("lens_wc_team_id", winnerId)
    .eq("finish", "Winner");
  if (historyErr) throw new Error(`getWcChampion history failed: ${historyErr.message}`);

  // NOT `home_score !== away_score` — sync_match_state() folds a decisive ET
  // goal into home_score/away_score (see backend/CLAUDE.md's ET/pens gotcha),
  // so the stored score is ALWAYS level-or-not regardless of which phase
  // decided it; comparing it can never distinguish "won in regulation" from
  // "won in extra time". The presence of extra_time_score/penalty_shootout
  // rows themselves is the only reliable signal — same rule already used by
  // getWcMatchOutcome above (hasEt = extra_time_score != null).
  const decidedBy: WcChampion["decidedBy"] = pens
    ? "penalties"
    : etScore
      ? "extra_time"
      : "regulation";

  const scoreLine =
    decidedBy === "penalties" && pens
      ? `${m.home_score}-${m.away_score} (${result.homeWin ? pens.home : pens.away}-${
          result.homeWin ? pens.away : pens.home
        } pens)`
      : `${m.home_score}-${m.away_score}`;

  return {
    countryName: winner.country_name,
    normalizedName: winner.normalized_name,
    badgeUrl: winner.badge_url,
    colourPrimary: winner.colour_primary,
    colourSecondary: winner.colour_secondary,
    runnerUpName: loser?.country_name ?? "their opponent",
    scoreLine,
    decidedBy,
    titleCount: (pastTitles ?? 0) + 1,
  };
}

export async function getWcChampion(): Promise<WcChampion | null> {
  return safeFallback(_getWcChampionCached, null, "getWcChampion");
}
