import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type {
  MatchTeamStats,
  MatchShot,
  MatchKeyEvent,
  MatchMomentumEvent,
  MatchHeatmapData,
  MatchPassNetwork,
  MatchLineupPlayer,
  MatchFlankStats,
  MatchPlayerStat,
} from "@/types/match";
import type { WcMatchHighlight } from "@/types/wc";

/**
 * World Cup 2026 — post-match analysis readers.
 *
 * The match page's analysis section reuses the EPL viz components, so these
 * readers transform the WC raw provider tables (BSD / WhoScored) into the exact
 * shapes those components expect (see `@/types/match`). House cache pattern:
 * an inner `"use cache"` fn that THROWS on error, behind `safeFallback` so a
 * transient failure can't poison the cache with a permanent null
 * (see `lib/queries/safe-cache.ts`).
 *
 * Keyed by FIFA `match_no` (the page's param) and tagged `wc-match-<n>` so the
 * scrape pipeline's revalidate bust refreshes them.
 */

/** num(v) — coerce a possibly-string/undefined BSD numeric to a finite number. */
function num(v: unknown): number {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
}

interface BsdTeamStats {
  ball_possession?: number;
  total_shots?: number;
  shots_on_target?: number;
  passes?: number;
  pass_accuracy_pct?: number;
  corner_kicks?: number;
  total_tackles?: number;
  tackles?: number;
  interceptions?: number;
  fouls?: number;
  clearances?: number;
  aerial_duels?: { value?: number };
}

/**
 * Aggregated team stats for the broadcast-style StatBars, from BSD's
 * `team_stats_home/away` JSONB (a full stat block). `key_passes` isn't in the
 * team block, so it's summed from `wc_raw_bsd_player_stats`.
 */
async function _getWcMatchTeamStatsCached(
  matchNo: number,
): Promise<MatchTeamStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);

  const { data: matchRows, error: matchErr } = await supabase
    .from("wc_matches")
    .select("bsd_event_id")
    .eq("match_no", matchNo)
    .limit(1);
  if (matchErr)
    throw new Error(`getWcMatchTeamStats match lookup failed: ${matchErr.message}`);
  const bsdEventId = matchRows?.[0]?.bsd_event_id;
  if (!bsdEventId) return null;

  const [bsdRes, psRes] = await Promise.all([
    supabase
      .from("wc_raw_bsd_matches")
      .select("home_team_id, away_team_id, team_stats_home, team_stats_away")
      .eq("bsd_event_id", bsdEventId)
      .limit(1),
    supabase
      .from("wc_raw_bsd_player_stats")
      .select("bsd_team_id, key_pass")
      .eq("bsd_event_id", bsdEventId),
  ]);
  if (bsdRes.error)
    throw new Error(`getWcMatchTeamStats bsd select failed: ${bsdRes.error.message}`);
  if (psRes.error)
    throw new Error(`getWcMatchTeamStats player-stats select failed: ${psRes.error.message}`);

  const m = bsdRes.data?.[0];
  const home = (m?.team_stats_home ?? null) as BsdTeamStats | null;
  const away = (m?.team_stats_away ?? null) as BsdTeamStats | null;
  if (!home || !away) return null; // not played / stats not scraped yet

  // key_passes: sum BSD per-player key_pass, split by team into home/away.
  let keyHome = 0;
  let keyAway = 0;
  for (const r of psRes.data ?? []) {
    if (r.bsd_team_id === m?.home_team_id) keyHome += num(r.key_pass);
    else if (r.bsd_team_id === m?.away_team_id) keyAway += num(r.key_pass);
  }

  return {
    possession_home: num(home.ball_possession),
    possession_away: num(away.ball_possession),
    shots_home: num(home.total_shots),
    shots_away: num(away.total_shots),
    shots_on_target_home: num(home.shots_on_target),
    shots_on_target_away: num(away.shots_on_target),
    passes_home: num(home.passes),
    passes_away: num(away.passes),
    pass_accuracy_home: num(home.pass_accuracy_pct),
    pass_accuracy_away: num(away.pass_accuracy_pct),
    key_passes_home: keyHome,
    key_passes_away: keyAway,
    corners_home: num(home.corner_kicks),
    corners_away: num(away.corner_kicks),
    tackles_home: num(home.total_tackles ?? home.tackles),
    tackles_away: num(away.total_tackles ?? away.tackles),
    interceptions_home: num(home.interceptions),
    interceptions_away: num(away.interceptions),
    fouls_home: num(home.fouls),
    fouls_away: num(away.fouls),
    aerials_won_home: num(home.aerial_duels?.value),
    aerials_won_away: num(away.aerial_duels?.value),
    clearances_home: num(home.clearances),
    clearances_away: num(away.clearances),
  };
}

export async function getWcMatchTeamStats(
  matchNo: number,
): Promise<MatchTeamStats | null> {
  return safeFallback(
    () => _getWcMatchTeamStatsCached(matchNo),
    null,
    "getWcMatchTeamStats",
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * ID resolution helpers (plain async, called inside the cached fns below).
 * ──────────────────────────────────────────────────────────────────────── */

/** match_no → BSD event id (null if the match isn't bridged to BSD yet). */
async function resolveBsdEventId(matchNo: number): Promise<number | null> {
  const { data, error } = await supabase
    .from("wc_matches")
    .select("bsd_event_id")
    .eq("match_no", matchNo)
    .limit(1);
  if (error) throw new Error(`resolveBsdEventId failed: ${error.message}`);
  return (data?.[0]?.bsd_event_id as number | null) ?? null;
}

/** match_no → WhoScored match id (null until the WhoScored bridge lands). */
async function resolveWsMatchId(matchNo: number): Promise<string | null> {
  const { data, error } = await supabase
    .from("wc_match_external_ids")
    .select("external_id, wc_matches!inner(match_no)")
    .eq("provider", "whoscored")
    .eq("wc_matches.match_no", matchNo)
    .limit(1);
  if (error) throw new Error(`resolveWsMatchId failed: ${error.message}`);
  return (data?.[0]?.external_id as string | null) ?? null;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Highlights — BSD `wc_raw_bsd_matches.highlights` (a JSON-encoded *string*
 * holding an array of YouTube clips). Mirrors how the EPL match page surfaces
 * its YouTube highlight, but the source is BSD's own clip feed (no YouTube API).
 * ──────────────────────────────────────────────────────────────────────── */

/** Parse the `v=` id from a YouTube watch/share URL (null if not YouTube). */
function youtubeId(url: string): string | null {
  const m = url.match(/[?&]v=([\w-]{11})/) ?? url.match(/youtu\.be\/([\w-]{11})/);
  return m ? m[1] : null;
}

async function _getWcMatchHighlightsCached(
  matchNo: number,
): Promise<WcMatchHighlight[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);

  const bsdEventId = await resolveBsdEventId(matchNo);
  if (!bsdEventId) return [];

  // `highlights` is not a top-level column — it lives inside the raw_payload
  // JSONB (BSD stores the clip array there, itself as a JSON-encoded string).
  const { data, error } = await supabase
    .from("wc_raw_bsd_matches")
    .select("raw_payload")
    .eq("bsd_event_id", bsdEventId)
    .limit(1);
  if (error) throw new Error(`getWcMatchHighlights failed: ${error.message}`);

  const raw = (data?.[0]?.raw_payload as { highlights?: unknown } | null)?.highlights;
  if (!raw) return [];

  // BSD stores the array as a JSON *string*; tolerate an already-parsed array.
  let clips: unknown;
  try {
    clips = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return [];
  }
  if (!Array.isArray(clips)) return [];

  return clips
    .map((c): WcMatchHighlight | null => {
      const url = typeof c?.url === "string" ? c.url : null;
      if (!url) return null;
      return {
        url,
        youtube_id: youtubeId(url),
        title: typeof c?.title === "string" ? c.title : "Match highlights",
        thumbnail: typeof c?.thumbnail === "string" ? c.thumbnail : null,
        kind: typeof c?.kind === "string" ? c.kind : null,
        published_at: typeof c?.published_at === "string" ? c.published_at : null,
      };
    })
    .filter((c): c is WcMatchHighlight => c !== null);
}

export async function getWcMatchHighlights(
  matchNo: number,
): Promise<WcMatchHighlight[]> {
  return safeFallback(
    () => _getWcMatchHighlightsCached(matchNo),
    [],
    "getWcMatchHighlights",
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Shot map — BSD `wc_raw_bsd_shots` → `MatchShot[]`. Player names resolve via
 * the BSD player bridge (`wc_player_external_ids`, provider='bsd'). BSD `pos`
 * is distance-from-attacked-goal on 0–100, so x = 1 - pos_x/100 puts both
 * sides in the attacking half the ShotMap expects (x > 0.5). Few rows/match
 * (no 1000-row cap concern) so it's a plain JS transform, not an RPC.
 * ──────────────────────────────────────────────────────────────────────── */

interface BsdShotRow {
  is_home: boolean;
  minute: number | null;
  shot_type: string | null;
  goal_type: string | null;
  situation: string | null;
  body_part: string | null;
  pos_x: string | number | null;
  pos_y: string | number | null;
  xg: string | number | null;
  bsd_api_id: number | null;
}

/** BSD `shot_type` → the Understat-style `result` the ShotMap renders. */
function shotResult(shotType: string | null): string {
  switch (shotType) {
    case "goal":
      return "Goal";
    case "save":
      return "SavedShot";
    case "miss":
      return "MissedShots";
    case "block":
      return "BlockedShot";
    case "post":
      return "ShotOnPost";
    default:
      return shotType ?? "MissedShots";
  }
}

async function _getWcMatchShotsCached(matchNo: number): Promise<MatchShot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);

  const bsdEventId = await resolveBsdEventId(matchNo);
  if (!bsdEventId) return [];

  const { data: shots, error } = await supabase
    .from("wc_raw_bsd_shots")
    .select("is_home, minute, shot_type, goal_type, situation, body_part, pos_x, pos_y, xg, bsd_api_id")
    .eq("bsd_event_id", bsdEventId)
    .order("minute", { ascending: true });
  if (error) throw new Error(`getWcMatchShots failed: ${error.message}`);
  if (!shots || shots.length === 0) return [];

  // Drop penalty-shootout spot-kicks — they belong on the result line, not the
  // in-game shot map (BSD tags them situation='shootout'; all sit on the spot).
  // In-game penalties keep their own situation, so they stay.
  const inPlay = (shots as BsdShotRow[]).filter((s) => s.situation !== "shootout");
  if (inPlay.length === 0) return [];

  // Resolve shooter name + photo via the BSD bridge → canonical wc_players
  // (so the shot-map popup shows the player's cutout, like the EPL page).
  // Resolution failure is non-fatal — the map still renders without labels.
  const playerIds = Array.from(
    new Set(inPlay.map((s) => s.bsd_api_id).filter((id): id is number => id != null)),
  ).map(String);

  const infoById = new Map<string, { name: string | null; photo: string | null }>();
  if (playerIds.length > 0) {
    const { data: rows, error: infoErr } = await supabase
      .from("wc_player_external_ids")
      .select("external_id, provider_player_name, player:wc_players!lens_wc_player_id(photo_url, cutout_url)")
      .eq("provider", "bsd")
      .in("external_id", playerIds);
    if (infoErr) {
      console.error("getWcMatchShots player resolve error:", infoErr.message);
    } else {
      for (const r of rows ?? []) {
        if (!r.external_id) continue;
        // supabase-js can return a to-one embed as an object or a 1-element array.
        const p = Array.isArray(r.player) ? r.player[0] : r.player;
        infoById.set(String(r.external_id), {
          name: r.provider_player_name ?? null,
          photo: p?.cutout_url || p?.photo_url || null,
        });
      }
    }
  }

  return inPlay.map((s) => {
    const apiId = s.bsd_api_id != null ? String(s.bsd_api_id) : "";
    const info = infoById.get(apiId);
    return {
      player_id_us: apiId,
      side: s.is_home ? "h" : "a",
      minute: num(s.minute),
      x: 1 - num(s.pos_x) / 100,
      y: num(s.pos_y) / 100,
      xg: num(s.xg),
      result: shotResult(s.shot_type),
      situation: s.situation ?? "",
      shot_type: s.shot_type ?? "",
      last_action: "",
      player_name: info?.name ?? undefined,
      player_photo_url: info?.photo ?? undefined,
      is_own_goal: s.goal_type === "own",
    } satisfies MatchShot;
  });
}

export async function getWcMatchShots(matchNo: number): Promise<MatchShot[]> {
  return safeFallback(() => _getWcMatchShotsCached(matchNo), [], "getWcMatchShots");
}

/* ──────────────────────────────────────────────────────────────────────────
 * Match outcome extras (extra time / penalty shootout) for the header. BSD
 * keeps the level scoreline in home/away_score and puts the shootout in
 * `penalty_shootout {home,away}`; `extra_time_score` is set only when ET had
 * goals. So went-to-ET = either is present (penalties only follow ET). Returns
 * null for a normal-time result, so the header shows nothing extra.
 * ──────────────────────────────────────────────────────────────────────── */

export interface WcMatchOutcome {
  penaltyHome: number | null;
  penaltyAway: number | null;
  /** true when the tie went to extra time (and/or penalties) → show "AET". */
  aet: boolean;
}

async function _getWcMatchOutcomeCached(matchNo: number): Promise<WcMatchOutcome | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);

  const bsdEventId = await resolveBsdEventId(matchNo);
  if (!bsdEventId) return null;

  const { data, error } = await supabase
    .from("wc_raw_bsd_matches")
    .select("penalty_shootout, extra_time_score")
    .eq("bsd_event_id", bsdEventId)
    .limit(1);
  if (error) throw new Error(`getWcMatchOutcome failed: ${error.message}`);

  const row = data?.[0];
  if (!row) return null;
  const pen = row.penalty_shootout as { home?: number; away?: number } | null;
  const hasPen = !!pen && (pen.home != null || pen.away != null);
  const hasEt = row.extra_time_score != null;
  if (!hasPen && !hasEt) return null; // regulation result — nothing extra to show

  return {
    penaltyHome: hasPen ? pen!.home ?? null : null,
    penaltyAway: hasPen ? pen!.away ?? null : null,
    aet: hasPen || hasEt,
  };
}

export async function getWcMatchOutcome(matchNo: number): Promise<WcMatchOutcome | null> {
  return safeFallback(() => _getWcMatchOutcomeCached(matchNo), null, "getWcMatchOutcome");
}

/* ──────────────────────────────────────────────────────────────────────────
 * WhoScored event-derived cards — server-side aggregation via the WC RPCs
 * (migration 0017). Each returns the exact EPL viz shape, keyed by match_no.
 * ──────────────────────────────────────────────────────────────────────── */

async function _getWcMatchKeyEventsCached(matchNo: number): Promise<MatchKeyEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);
  const { data, error } = await supabase.rpc("get_wc_match_key_events", {
    p_match_no: matchNo,
  });
  if (error) throw new Error(`getWcMatchKeyEvents RPC failed: ${error.message}`);
  const events = (data ?? []) as MatchKeyEvent[];

  // The WhoScored-derived RPC doesn't reliably flag own goals, so cross-check
  // BSD's authoritative goal_type='own'. Match each BSD own goal to ONE WhoScored
  // goal event by scorer name (accent-folded) AND closest minute: name alone
  // over-tags a player who also scored a real goal (Aymen Hussein netted at 38'
  // AND put through his own net in stoppage — only the latter is the OG), while
  // minute alone is brittle (the two providers' minute can drift by a few). The
  // nearest same-name goal is the right one even with that drift.
  const ownGoals = await bsdOwnGoals(matchNo);
  for (const og of ownGoals) {
    let best: MatchKeyEvent | null = null;
    let bestDiff = Infinity;
    for (const e of events) {
      if (e.event_type !== "Goal" || !foldedNamesMatch(foldName(e.player_name), og.name))
        continue;
      const diff = Math.abs(e.minute - og.minute);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = e;
      }
    }
    if (best) best.is_own_goal = true;
  }
  return events;
}

/** Accent-fold + lowercase a name for cross-provider matching. */
function foldName(s: string | null): string {
  return (s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Tolerant comparison of two ALREADY-FOLDED names. WC providers disagree on
 * spelling: BSD truncated a surname here (BSD "mahmud abunad" vs WhoScored
 * "mahmud abunada"), and first-name forms can differ ("m." vs "mahmud"). So
 * accept an exact match, a trailing-char drift on the full name, or the same on
 * the surname (last token). This only picks the right PLAYER for an own-goal
 * tag — the nearest-minute tiebreak still disambiguates that player's events,
 * so a slightly looser name test can't mis-tag a different goal.
 */
function foldedNamesMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  const prefixDrift = (x: string, y: string) => {
    const [short, long] = x.length <= y.length ? [x, y] : [y, x];
    return short.length >= 4 && long.startsWith(short);
  };
  if (a === b || prefixDrift(a, b)) return true;
  const sa = a.split(/\s+/).pop() ?? a;
  const sb = b.split(/\s+/).pop() ?? b;
  return sa === sb || prefixDrift(sa, sb);
}

/** BSD own goals (goal_type='own') in this match: folded scorer name + minute
 *  (incl. stoppage) so the caller can tag the closest-minute WhoScored goal. */
async function bsdOwnGoals(
  matchNo: number,
): Promise<{ name: string; minute: number }[]> {
  const bsdEventId = await resolveBsdEventId(matchNo);
  if (!bsdEventId) return [];
  const { data: ogShots } = await supabase
    .from("wc_raw_bsd_shots")
    .select("bsd_api_id, minute, added_time")
    .eq("bsd_event_id", bsdEventId)
    .eq("goal_type", "own");
  const rows = ogShots ?? [];
  const ids = Array.from(
    new Set(rows.map((s) => s.bsd_api_id).filter((id): id is number => id != null)),
  ).map(String);
  if (ids.length === 0) return [];
  const { data: nameRows } = await supabase
    .from("wc_player_external_ids")
    .select("external_id, provider_player_name")
    .eq("provider", "bsd")
    .in("external_id", ids);
  const nameById = new Map<string, string>();
  for (const r of nameRows ?? []) {
    if (r.external_id && r.provider_player_name)
      nameById.set(String(r.external_id), foldName(r.provider_player_name));
  }
  return rows
    .map((s) => {
      const name = s.bsd_api_id != null ? nameById.get(String(s.bsd_api_id)) : undefined;
      return name ? { name, minute: num(s.minute) + num(s.added_time) } : null;
    })
    .filter((o): o is { name: string; minute: number } => o !== null);
}

export async function getWcMatchKeyEvents(matchNo: number): Promise<MatchKeyEvent[]> {
  return safeFallback(() => _getWcMatchKeyEventsCached(matchNo), [], "getWcMatchKeyEvents");
}

async function _getWcMatchMomentumEventsCached(
  matchNo: number,
): Promise<MatchMomentumEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);
  const { data, error } = await supabase.rpc("get_wc_match_momentum_events", {
    p_match_no: matchNo,
  });
  if (error) throw new Error(`getWcMatchMomentumEvents RPC failed: ${error.message}`);
  return (data ?? []) as MatchMomentumEvent[];
}

export async function getWcMatchMomentumEvents(
  matchNo: number,
): Promise<MatchMomentumEvent[]> {
  return safeFallback(
    () => _getWcMatchMomentumEventsCached(matchNo),
    [],
    "getWcMatchMomentumEvents",
  );
}

async function _getWcMatchHeatmapCached(
  matchNo: number,
): Promise<MatchHeatmapData | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);
  const { data, error } = await supabase.rpc("get_wc_match_heatmap", {
    p_match_no: matchNo,
  });
  if (error) throw new Error(`getWcMatchHeatmap RPC failed: ${error.message}`);
  return (data ?? null) as MatchHeatmapData | null;
}

export async function getWcMatchHeatmap(
  matchNo: number,
): Promise<MatchHeatmapData | null> {
  return safeFallback(() => _getWcMatchHeatmapCached(matchNo), null, "getWcMatchHeatmap");
}

async function _getWcMatchPassNetworkCached(
  matchNo: number,
): Promise<MatchPassNetwork | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);
  const { data, error } = await supabase.rpc("get_wc_match_pass_network", {
    p_match_no: matchNo,
  });
  if (error) throw new Error(`getWcMatchPassNetwork RPC failed: ${error.message}`);
  return (data ?? null) as MatchPassNetwork | null;
}

export async function getWcMatchPassNetwork(
  matchNo: number,
): Promise<MatchPassNetwork | null> {
  return safeFallback(
    () => _getWcMatchPassNetworkCached(matchNo),
    null,
    "getWcMatchPassNetwork",
  );
}

/* ──────────────────────────────────────────────────────────────────────────
 * Lineups — WhoScored `wc_raw_whoscored_lineups` → `MatchLineupPlayer[]` for
 * `FormationDisplay` (it lays out by WhoScored position codes: GK/DC/DMC/…).
 * Empty until the WhoScored-lineups backfill runs; returns [] so the card just
 * stays hidden, then lights up automatically on the next revalidate.
 * ──────────────────────────────────────────────────────────────────────── */

interface WsLineupRow {
  player_id_ws: string;
  team_name_ws: string;
  position: string | null;
  shirt_number: number | null;
  is_starter: boolean;
  formation: string | null;
  lineup_index: number | null;
  player_name_ws: string | null;
}

async function _getWcMatchLineupsCached(
  matchNo: number,
): Promise<MatchLineupPlayer[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);

  const wsMatchId = await resolveWsMatchId(matchNo);
  if (!wsMatchId) return [];

  const { data: rows, error } = await supabase
    .from("wc_raw_whoscored_lineups")
    .select("player_id_ws, team_name_ws, position, shirt_number, is_starter, formation, lineup_index, player_name_ws")
    .eq("match_id_ws", wsMatchId)
    .order("lineup_index", { ascending: true });
  if (error) throw new Error(`getWcMatchLineups failed: ${error.message}`);
  if (!rows || rows.length === 0) return [];

  // Map WhoScored team names → canonical country_name. FormationDisplay groups
  // players by the canonical home/away names the page passes, so a provider
  // variant ("Republic of Korea" vs canonical "South Korea") would otherwise
  // drop that whole XI. Resolve via the match bridge + wc_teams.
  const canonByWs = new Map<string, string>();
  {
    const { data: bx } = await supabase
      .from("wc_match_external_ids")
      .select("provider_home, provider_away, lens_wc_match_id")
      .eq("provider", "whoscored")
      .eq("external_id", wsMatchId)
      .limit(1);
    const bridge = bx?.[0];
    if (bridge?.lens_wc_match_id) {
      const { data: mm } = await supabase
        .from("wc_matches")
        .select("home:wc_teams!home_team_id(country_name), away:wc_teams!away_team_id(country_name)")
        .eq("lens_wc_match_id", bridge.lens_wc_match_id)
        .limit(1);
      const m = mm?.[0];
      const home = Array.isArray(m?.home) ? m?.home[0] : m?.home;
      const away = Array.isArray(m?.away) ? m?.away[0] : m?.away;
      if (bridge.provider_home && home?.country_name) canonByWs.set(bridge.provider_home, home.country_name);
      if (bridge.provider_away && away?.country_name) canonByWs.set(bridge.provider_away, away.country_name);
    }
  }

  // Resolve player name + canonical id via the WhoScored bridge, then map the id
  // to its collision-safe profile slug so the formation links to the WC player page.
  const ids = Array.from(new Set((rows as WsLineupRow[]).map((r) => r.player_id_ws)));
  const nameById = new Map<string, string>();
  const lensById = new Map<string, string>();
  if (ids.length > 0) {
    const { data: bridge, error: bErr } = await supabase
      .from("wc_player_external_ids")
      .select("external_id, provider_player_name, lens_wc_player_id")
      .eq("provider", "whoscored")
      .in("external_id", ids);
    if (bErr) {
      console.error("getWcMatchLineups bridge resolve error:", bErr.message);
    } else {
      for (const r of bridge ?? []) {
        if (!r.external_id) continue;
        if (r.provider_player_name) nameById.set(String(r.external_id), r.provider_player_name);
        if (r.lens_wc_player_id) lensById.set(String(r.external_id), String(r.lens_wc_player_id));
      }
    }
  }

  // lens_wc_player_id → collision-safe slug (the same map the player pages use).
  const slugByLens = new Map<string, string>();
  const { data: slugRows } = await supabase.rpc("wc_player_slug_map");
  for (const s of (slugRows ?? []) as { lens_wc_player_id: string; slug: string }[]) {
    if (s.lens_wc_player_id && s.slug) slugByLens.set(String(s.lens_wc_player_id), s.slug);
  }

  // Prefer the canonical bridge name (accents/slug parity); fall back to the
  // name WhoScored itself carried in the lineup for players the resolver missed.
  return (rows as WsLineupRow[]).map((r) => {
    const lens = lensById.get(r.player_id_ws);
    return {
      player_name: nameById.get(r.player_id_ws) ?? r.player_name_ws ?? "Unknown",
      player_id_ws: r.player_id_ws,
      position_ws: r.position ?? "",
      shirt_number: r.shirt_number,
      is_starter: r.is_starter,
      team: canonByWs.get(r.team_name_ws) ?? r.team_name_ws,
      formation: r.formation ?? "",
      player_slug: lens ? slugByLens.get(lens) ?? null : null,
    };
  });
}

export async function getWcMatchLineups(
  matchNo: number,
): Promise<MatchLineupPlayer[]> {
  return safeFallback(() => _getWcMatchLineupsCached(matchNo), [], "getWcMatchLineups");
}

/* ──────────────────────────────────────────────────────────────────────────
 * Flank attack + player scatter — the remaining EPL "Stats tab" cards, via the
 * WC RPCs (migration 0018). Flank attacks come from WhoScored final-third
 * passes, shots/xG from BSD; scatter is pure WhoScored event tallies.
 * ──────────────────────────────────────────────────────────────────────── */

async function _getWcMatchFlankStatsCached(
  matchNo: number,
): Promise<MatchFlankStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);
  const { data, error } = await supabase.rpc("get_wc_match_flank_stats", {
    p_match_no: matchNo,
  });
  if (error) throw new Error(`getWcMatchFlankStats RPC failed: ${error.message}`);
  // The RPC returns {} when unresolved and {home,away} when populated.
  const fs = data as MatchFlankStats | Record<string, never> | null;
  if (!fs || !("home" in fs) || !fs.home) return null;
  return fs as MatchFlankStats;
}

export async function getWcMatchFlankStats(
  matchNo: number,
): Promise<MatchFlankStats | null> {
  return safeFallback(() => _getWcMatchFlankStatsCached(matchNo), null, "getWcMatchFlankStats");
}

async function _getWcMatchPlayerStatsCached(
  matchNo: number,
): Promise<MatchPlayerStat[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", `wc-match-${matchNo}`);
  const { data, error } = await supabase.rpc("get_wc_match_player_stats", {
    p_match_no: matchNo,
  });
  if (error) throw new Error(`getWcMatchPlayerStats RPC failed: ${error.message}`);
  const stats = (data ?? []) as MatchPlayerStat[];
  if (stats.length === 0) return stats;

  // Attach photos for the scatter's player card. The RPC names each player
  // from the WhoScored bridge (provider_player_name) when the player is
  // resolved, so the same bridge maps the name back to the canonical
  // wc_players photo. Same lookup shape as getWcMatchShots. Non-fatal: an
  // unresolved player (or a failed lookup) just renders initials.
  const names = Array.from(new Set(stats.map((s) => s.name).filter((n) => n && n !== "Unknown")));
  const photoByName = new Map<string, string>();
  if (names.length > 0) {
    const { data: rows, error: photoErr } = await supabase
      .from("wc_player_external_ids")
      .select("provider_player_name, player:wc_players!lens_wc_player_id(photo_url, cutout_url)")
      .eq("provider", "whoscored")
      .in("provider_player_name", names);
    if (photoErr) {
      console.error("getWcMatchPlayerStats photo resolve error:", photoErr.message);
    } else {
      for (const r of rows ?? []) {
        // supabase-js can return a to-one embed as an object or a 1-element array.
        const p = Array.isArray(r.player) ? r.player[0] : r.player;
        const photo = p?.cutout_url || p?.photo_url;
        if (r.provider_player_name && photo) photoByName.set(r.provider_player_name, photo);
      }
    }
  }
  return stats.map((s) => ({ ...s, photo_url: photoByName.get(s.name) ?? null }));
}

export async function getWcMatchPlayerStats(
  matchNo: number,
): Promise<MatchPlayerStat[]> {
  return safeFallback(() => _getWcMatchPlayerStatsCached(matchNo), [], "getWcMatchPlayerStats");
}
