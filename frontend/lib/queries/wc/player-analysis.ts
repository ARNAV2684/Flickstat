import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import type { Shot } from "@/types/feed";
import type { PassEvent, TouchEvent, DefensiveAction, PlayerEventStats, GoalkeeperEvent } from "@/types/player";
import type { TeamBadge } from "@/components/player/match-filter-strip";

/**
 * World Cup 2026 — per-player event-map readers (shot / pass / touch /
 * defensive), the player-page analogue of `match-analysis.ts`. Each filters the
 * raw provider tables to ONE player across ALL their tournament matches and
 * reshapes into the EPL player-viz types so the existing components render
 * unchanged.
 *
 * Sources, resolved from the player's `wc_player_external_ids`:
 *   • BSD shots      → `wc_raw_bsd_shots.bsd_api_id`        (BSD's squad/stats id space)
 *   • WhoScored events → `wc_raw_whoscored_events_players.player_id_ws`
 *
 * NB: BSD exposes a player under TWO id-spaces — the squad/stats id (used by
 * `wc_raw_bsd_squads` / `_player_stats` / `_shots`) and a separate lineup-feed
 * id. The resolver bridges BOTH as provider='bsd', so a played player has two
 * `wc_player_external_ids(bsd)` rows. `playerExternals` therefore returns ALL
 * bsd ids and the readers query with `.in(...)`, so it doesn't matter which
 * id-space a row lives in — only the stats/shots id matches rows here. (Picking
 * a single id non-deterministically was the bug that blanked some nations'
 * stats + shot maps.)
 *
 * Cache: house `"use cache"` + `safeFallback`, tagged `wc-player` + a per-player
 * tag so the live pipeline's `revalidateTag("wc")`/`"wc-player"` refreshes every
 * map on each run — a player's shot/pass map updates as new matches land.
 *
 * Group-stage event volumes per player sit well under PostgREST's 1000-row cap;
 * revisit as an RPC if a deep tournament run pushes a heavy-touch player past it.
 */

function num(v: unknown): number {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
}

/** BSD shot_type → Understat-style result the shot maps render. */
function shotResult(shotType: string | null): string {
  switch (shotType) {
    case "goal": return "Goal";
    case "save": return "SavedShot";
    case "miss": return "MissedShots";
    case "block": return "BlockedShot";
    case "post": return "ShotOnPost";
    default: return shotType ?? "MissedShots";
  }
}

interface MatchCtx {
  home: string;
  away: string;
  date: string;
}

/** A player's provider ids. `bsdIds` is ALL bsd bridges (a played player has
 *  two — squad/stats id + lineup id — see header note); readers query `.in()`
 *  so the id-space doesn't matter. `wsId` is the single WhoScored id (null when
 *  unmapped). */
async function playerExternals(
  lensPlayerId: string,
): Promise<{ bsdIds: string[]; wsId: string | null }> {
  const { data, error } = await supabase
    .from("wc_player_external_ids")
    .select("provider, external_id")
    .eq("lens_wc_player_id", lensPlayerId)
    .in("provider", ["bsd", "whoscored"]);
  if (error) throw new Error(`playerExternals failed: ${error.message}`);
  const bsdIds: string[] = [];
  let wsId: string | null = null;
  for (const r of data ?? []) {
    if (r.provider === "bsd") {
      if (r.external_id) bsdIds.push(r.external_id);
    } else if (r.provider === "whoscored") wsId = r.external_id;
  }
  return { bsdIds, wsId };
}

/** WhoScored match-id → {home, away, date} with CANONICAL team names (wc_teams
 *  country_name), not the WhoScored provider names. The match-filter strip
 *  identifies the player's own team by matching the canonical nation name we
 *  pass (player.nation.country_name) against these, so they must agree —
 *  otherwise the wrong team is shown as the opponent. */
async function wsMatchContext(matchIds: string[]): Promise<Map<string, MatchCtx>> {
  const out = new Map<string, MatchCtx>();
  if (matchIds.length === 0) return out;

  const { data: bridge } = await supabase
    .from("wc_match_external_ids")
    .select("external_id, lens_wc_match_id")
    .eq("provider", "whoscored")
    .in("external_id", matchIds);
  const lensByWs = new Map<string, string>();
  for (const r of bridge ?? []) {
    if (r.external_id && r.lens_wc_match_id) lensByWs.set(String(r.external_id), String(r.lens_wc_match_id));
  }
  const lensIds = Array.from(new Set(lensByWs.values()));
  if (lensIds.length === 0) return out;

  const { data: matches } = await supabase
    .from("wc_matches")
    .select("lens_wc_match_id, kickoff_utc, home:wc_teams!home_team_id(country_name), away:wc_teams!away_team_id(country_name)")
    .in("lens_wc_match_id", lensIds);
  const ctxByLens = new Map<string, MatchCtx>();
  for (const r of matches ?? []) {
    const home = Array.isArray(r.home) ? r.home[0] : r.home;
    const away = Array.isArray(r.away) ? r.away[0] : r.away;
    ctxByLens.set(String(r.lens_wc_match_id), {
      home: home?.country_name ?? "",
      away: away?.country_name ?? "",
      date: r.kickoff_utc ? String(r.kickoff_utc).slice(0, 10) : "",
    });
  }
  for (const [ws, lens] of lensByWs) {
    const ctx = ctxByLens.get(lens);
    if (ctx) out.set(ws, ctx);
  }
  return out;
}

/** BSD event-id → {home, away, date}, names resolved through wc_teams. */
async function bsdMatchContext(eventIds: number[]): Promise<Map<number, MatchCtx>> {
  const out = new Map<number, MatchCtx>();
  if (eventIds.length === 0) return out;
  const { data } = await supabase
    .from("wc_matches")
    .select(
      "bsd_event_id, kickoff_utc, home:wc_teams!home_team_id(country_name), away:wc_teams!away_team_id(country_name)",
    )
    .in("bsd_event_id", eventIds);
  for (const r of data ?? []) {
    const home = Array.isArray(r.home) ? r.home[0] : r.home;
    const away = Array.isArray(r.away) ? r.away[0] : r.away;
    out.set(r.bsd_event_id as number, {
      home: home?.country_name ?? "",
      away: away?.country_name ?? "",
      date: r.kickoff_utc ? String(r.kickoff_utc).slice(0, 10) : "",
    });
  }
  return out;
}

/* ── Shot map (BSD) ─────────────────────────────────────────────────────── */

async function _getWcPlayerShotsCached(lensPlayerId: string): Promise<Shot[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player", `wc-player-${lensPlayerId}`);

  const { bsdIds } = await playerExternals(lensPlayerId);
  if (bsdIds.length === 0) return [];

  const { data: shots, error } = await supabase
    .from("wc_raw_bsd_shots")
    .select("bsd_event_id, minute, shot_type, goal_type, situation, body_part, pos_x, pos_y, xg")
    .in("bsd_api_id", bsdIds.map(Number))
    .order("minute", { ascending: true });
  if (error) throw new Error(`getWcPlayerShots failed: ${error.message}`);
  if (!shots || shots.length === 0) return [];

  const ctx = await bsdMatchContext(
    Array.from(new Set(shots.map((s) => s.bsd_event_id as number))),
  );

  return shots.map((s) => {
    const c = ctx.get(s.bsd_event_id as number);
    return {
      x: 1 - num(s.pos_x) / 100,
      y: num(s.pos_y) / 100,
      xg: num(s.xg),
      result: shotResult(s.shot_type),
      situation: s.situation ?? "",
      shot_type: s.shot_type ?? "",
      last_action: s.body_part ?? null,
      minute: num(s.minute),
      player_id_us: bsdIds[0] ?? "",
      home_team: c?.home ?? "",
      away_team: c?.away ?? "",
      match_date: c?.date ?? "",
      is_own_goal: s.goal_type === "own",
    } satisfies Shot;
  });
}

export async function getWcPlayerShots(lensPlayerId: string): Promise<Shot[]> {
  return safeFallback(() => _getWcPlayerShotsCached(lensPlayerId), [], "getWcPlayerShots");
}

/* ── WhoScored event maps (pass / touch / defensive) ──────────────────────── */

interface WsEventRow {
  match_id_ws: string;
  event_type: string;
  outcome: string | null;
  x: number | null;
  y: number | null;
  end_x: number | null;
  end_y: number | null;
  minute: number | null;
  is_key_pass: boolean | null;
  is_progressive: boolean | null;
}

const DEFENSIVE_TYPES = ["Tackle", "Interception", "BallRecovery", "Aerial", "Clearance"];

/** Shared fetch of a player's on-ball WhoScored events + their match context. */
async function loadPlayerEvents(
  lensPlayerId: string,
  filter: (q: ReturnType<typeof eventsQuery>) => ReturnType<typeof eventsQuery>,
): Promise<{ rows: WsEventRow[]; ctx: Map<string, MatchCtx> }> {
  const { wsId } = await playerExternals(lensPlayerId);
  if (!wsId) return { rows: [], ctx: new Map() };
  const { data, error } = await filter(eventsQuery(wsId));
  if (error) throw new Error(`loadPlayerEvents failed: ${error.message}`);
  const rows = (data ?? []) as WsEventRow[];
  const ctx = await wsMatchContext(Array.from(new Set(rows.map((r) => r.match_id_ws))));
  return { rows, ctx };
}

function eventsQuery(wsId: string) {
  return supabase
    .from("wc_raw_whoscored_events_players")
    .select("match_id_ws, event_type, outcome, x, y, end_x, end_y, minute, is_key_pass, is_progressive")
    .eq("player_id_ws", wsId)
    .order("minute", { ascending: true });
}

async function _getWcPlayerPassesCached(lensPlayerId: string): Promise<PassEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player", `wc-player-${lensPlayerId}`);
  const { rows, ctx } = await loadPlayerEvents(lensPlayerId, (q) => q.eq("event_type", "Pass"));
  return rows
    .filter((r) => r.x != null && r.y != null && r.end_x != null && r.end_y != null)
    .map((r) => {
      const c = ctx.get(r.match_id_ws);
      return {
        x: r.x!, y: r.y!, end_x: r.end_x!, end_y: r.end_y!,
        minute: num(r.minute),
        outcome: r.outcome ?? "",
        is_key_pass: !!r.is_key_pass,
        is_progressive: !!r.is_progressive,
        home_team: c?.home ?? "",
        away_team: c?.away ?? "",
        match_date: c?.date ?? "",
      } satisfies PassEvent;
    });
}

export async function getWcPlayerPasses(lensPlayerId: string): Promise<PassEvent[]> {
  return safeFallback(() => _getWcPlayerPassesCached(lensPlayerId), [], "getWcPlayerPasses");
}

async function _getWcPlayerTouchEventsCached(lensPlayerId: string): Promise<TouchEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player", `wc-player-${lensPlayerId}`);
  const { rows, ctx } = await loadPlayerEvents(lensPlayerId, (q) =>
    q.not("x", "is", null).not("y", "is", null),
  );
  return rows.map((r) => {
    const c = ctx.get(r.match_id_ws);
    return {
      x: r.x!, y: r.y!,
      event_type: r.event_type,
      outcome: r.outcome,
      minute: num(r.minute),
      is_key_pass: r.is_key_pass,
      is_progressive: r.is_progressive,
      home_team: c?.home ?? null,
      away_team: c?.away ?? null,
      match_date: c?.date ?? null,
    } satisfies TouchEvent;
  });
}

export async function getWcPlayerTouchEvents(lensPlayerId: string): Promise<TouchEvent[]> {
  return safeFallback(() => _getWcPlayerTouchEventsCached(lensPlayerId), [], "getWcPlayerTouchEvents");
}

async function _getWcPlayerDefensiveActionsCached(
  lensPlayerId: string,
): Promise<DefensiveAction[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player", `wc-player-${lensPlayerId}`);
  const { rows, ctx } = await loadPlayerEvents(lensPlayerId, (q) =>
    q.in("event_type", DEFENSIVE_TYPES),
  );
  return rows
    .filter((r) => r.x != null && r.y != null)
    .map((r) => {
      const c = ctx.get(r.match_id_ws);
      return {
        x: r.x!, y: r.y!,
        event_type: r.event_type,
        outcome: r.outcome ?? "",
        minute: num(r.minute),
        home_team: c?.home ?? "",
        away_team: c?.away ?? "",
        match_date: c?.date ?? "",
      } satisfies DefensiveAction;
    });
}

export async function getWcPlayerDefensiveActions(
  lensPlayerId: string,
): Promise<DefensiveAction[]> {
  return safeFallback(
    () => _getWcPlayerDefensiveActionsCached(lensPlayerId),
    [],
    "getWcPlayerDefensiveActions",
  );
}

/* ── Goalkeeper events (save map / sweeper map) ───────────────────────────── */

const GK_EVENT_TYPES = ["Save", "Claim", "KeeperSweeper", "Punch", "KeeperPickup", "Smother"];

async function _getWcGoalkeeperEventsCached(
  lensPlayerId: string,
): Promise<GoalkeeperEvent[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player", `wc-player-${lensPlayerId}`);
  const { rows } = await loadPlayerEvents(lensPlayerId, (q) => q.in("event_type", GK_EVENT_TYPES));
  return rows
    .filter((r) => r.x != null && r.y != null)
    .map((r) => ({
      x: r.x!,
      y: r.y!,
      event_type: r.event_type,
      outcome: r.outcome ?? "",
      minute: num(r.minute),
    }));
}

export async function getWcGoalkeeperEvents(
  lensPlayerId: string,
): Promise<GoalkeeperEvent[]> {
  return safeFallback(() => _getWcGoalkeeperEventsCached(lensPlayerId), [], "getWcGoalkeeperEvents");
}

/* ── Aggregate event stats (header counters on the maps + Key Stats) ──────── */

async function _getWcPlayerEventStatsCached(
  lensPlayerId: string,
): Promise<PlayerEventStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player", `wc-player-${lensPlayerId}`);

  const { wsId } = await playerExternals(lensPlayerId);
  if (!wsId) return null;
  const { data, error } = await supabase
    .from("wc_raw_whoscored_events_players")
    .select("event_type, outcome, is_key_pass, is_progressive, card_type")
    .eq("player_id_ws", wsId);
  if (error) throw new Error(`getWcPlayerEventStats failed: ${error.message}`);
  const rows = (data ?? []) as {
    event_type: string; outcome: string | null;
    is_key_pass: boolean | null; is_progressive: boolean | null; card_type: string | null;
  }[];
  if (rows.length === 0) return null;

  const c = (t: string) => rows.filter((r) => r.event_type === t).length;
  const cs = (t: string) => rows.filter((r) => r.event_type === t && r.outcome === "Successful").length;
  const SHOT_TYPES = ["Goal", "MissedShots", "SavedShot", "ShotOnPost"];

  return {
    total_passes: c("Pass"),
    successful_passes: cs("Pass"),
    key_passes_event: rows.filter((r) => r.is_key_pass).length,
    progressive_passes: rows.filter((r) => r.event_type === "Pass" && r.is_progressive).length,
    total_tackles: c("Tackle"),
    successful_tackles: cs("Tackle"),
    total_aerials: c("Aerial"),
    successful_aerials: cs("Aerial"),
    clearances: c("Clearance"),
    interceptions: c("Interception"),
    ball_recoveries: c("BallRecovery"),
    saves: c("Save"),
    claims: c("Claim"),
    keeper_sweeper: c("KeeperSweeper"),
    punches: c("Punch"),
    smothers: c("Smother"),
    keeper_pickups: c("KeeperPickup"),
    total_take_ons: c("TakeOn"),
    successful_take_ons: cs("TakeOn"),
    total_shots_event: rows.filter((r) => SHOT_TYPES.includes(r.event_type)).length,
    yellow_cards: rows.filter((r) => r.event_type === "Card" && r.card_type === "Yellow").length,
    straight_red_cards: rows.filter((r) => r.event_type === "Card" && r.card_type === "Red").length,
    second_yellow_cards: 0,
    fouls_committed: c("Foul"),
    fouls_won: 0,
    dispossessions: c("Dispossessed"),
    challenges_lost: c("Challenge"),
    blocked_passes: c("BlockedPass"),
    passes_into_box: 0,
    passes_into_final_third: 0,
    crosses_attempted: 0,
    crosses_completed: 0,
    poss_in_pen_area: 0,
    subs_on: 0,
    subs_off: 0,
  } satisfies PlayerEventStats;
}

export async function getWcPlayerEventStats(
  lensPlayerId: string,
): Promise<PlayerEventStats | null> {
  return safeFallback(() => _getWcPlayerEventStatsCached(lensPlayerId), null, "getWcPlayerEventStats");
}

/* ── Nation badges for the per-match filter strip (opponent chips) ────────── */

async function _getWcTeamBadgesCached(): Promise<TeamBadge[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-team-slugs");
  const { data, error } = await supabase
    .from("wc_teams")
    .select("country_name, normalized_name, badge_url");
  if (error) throw new Error(`getWcTeamBadges failed: ${error.message}`);
  return (data ?? []).map((t) => ({
    name: t.country_name,
    normalized_name: t.normalized_name,
    badge_url: t.badge_url,
  }));
}

export async function getWcTeamBadges(): Promise<TeamBadge[]> {
  return safeFallback(() => _getWcTeamBadgesCached(), [], "getWcTeamBadges");
}

/* ── Tournament key stats (headline numbers strip) ────────────────────────── */

export interface WcPlayerTournamentStats {
  apps: number;
  minutes: number;
  goals: number;
  assists: number;
  xg: number;
  xa: number;
  shots: number;
  shots_on_target: number;
  key_passes: number;
  pass_accuracy: number;
  tackles: number;
  interceptions: number;
  rating: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

async function _getWcPlayerTournamentStatsCached(
  lensPlayerId: string,
): Promise<WcPlayerTournamentStats | null> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player", `wc-player-${lensPlayerId}`);

  const { bsdIds } = await playerExternals(lensPlayerId);
  if (bsdIds.length === 0) return null;
  const { data, error } = await supabase
    .from("wc_raw_bsd_player_stats")
    .select("minutes_played, rating, goals, goal_assist, expected_goals, expected_assists, total_shots, shots_on_target, key_pass, total_pass, accurate_pass, total_tackle, interception")
    .in("bsd_player_id", bsdIds.map(Number));
  if (error) throw new Error(`getWcPlayerTournamentStats failed: ${error.message}`);
  const rows = (data ?? []) as Record<string, unknown>[];
  if (rows.length === 0) return null;

  const sum = (f: string) => rows.reduce((s, r) => s + num(r[f]), 0);
  const passes = sum("total_pass");
  const ratings = rows.map((r) => num(r.rating)).filter((v) => v > 0);
  const rating = ratings.length ? round2(ratings.reduce((s, v) => s + v, 0) / ratings.length) : null;

  return {
    apps: rows.length,
    minutes: sum("minutes_played"),
    goals: sum("goals"),
    assists: sum("goal_assist"),
    xg: round2(sum("expected_goals")),
    xa: round2(sum("expected_assists")),
    shots: sum("total_shots"),
    shots_on_target: sum("shots_on_target"),
    key_passes: sum("key_pass"),
    pass_accuracy: passes > 0 ? Math.round((sum("accurate_pass") / passes) * 100) : 0,
    tackles: sum("total_tackle"),
    interceptions: sum("interception"),
    rating,
  };
}

export async function getWcPlayerTournamentStats(
  lensPlayerId: string,
): Promise<WcPlayerTournamentStats | null> {
  return safeFallback(
    () => _getWcPlayerTournamentStatsCached(lensPlayerId),
    null,
    "getWcPlayerTournamentStats",
  );
}
