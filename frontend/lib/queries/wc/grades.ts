import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "../safe-cache";
import { getWcPlayerRadar } from "@/lib/queries/wc/player-analysis";
import { getWcPlayerSlugMap } from "@/lib/queries/wc/players";
import { computeGrades, type PlayerGrades, type Aspect, type Percentiles } from "@/lib/utils/wc-grades";
import type { PositionCategory } from "@/types/player";

/**
 * Flickstat Grades reader — World Cup 2026.
 *
 * A player's grades come from the SAME within-position percentiles the radar
 * uses (`get_wc_player_radar` → `mv_wc_player_radar`), so grades, radar and
 * compare stay consistent. Leaderboards read the granted MV directly across the
 * pool and compute grades in JS (weights stay single-source in `wc-grades`).
 */
export async function getWcPlayerGrades(lensPlayerId: string): Promise<PlayerGrades | null> {
  const radar = await getWcPlayerRadar(lensPlayerId);
  if (!radar) return null;
  return computeGrades(radar.position_category, radar.percentiles);
}

/* ── Hub "standout" leaderboards ──────────────────────────────────────────── */

export interface GradeLeader {
  lens_wc_player_id: string;
  name: string;
  slug: string;
  nation: string | null;
  badge: string | null;
  colour: string | null;
  score: number;
}

export interface GradeBoard {
  /** aspect key, or "overall" for the GK board. */
  key: Aspect | "overall";
  title: string;
  /** which metric the board ranks by (display label). */
  rankBy: string;
  position: PositionCategory;
  leaders: GradeLeader[];
}

/** Curated set of standout boards — one per position-relevant aspect. */
const BOARD_CONFIG: { key: Aspect | "overall"; title: string; rankBy: string; position: PositionCategory }[] = [
  { key: "finishing",    title: "Top Finishers",          rankBy: "Finishing",    position: "Forward" },
  { key: "creativity",   title: "Top Creators",           rankBy: "Creativity",   position: "Forward" },
  { key: "progression",  title: "Midfield Engines",       rankBy: "Progression",  position: "Midfielder" },
  { key: "distribution", title: "Ball-Playing Defenders", rankBy: "Distribution", position: "Defender" },
  { key: "defending",    title: "Top Defenders",          rankBy: "Defending",    position: "Defender" },
  { key: "overall",      title: "Top Goalkeepers",        rankBy: "Overall",      position: "Goalkeeper" },
];

const PCT_COLS = [
  "goals", "npxg", "assists", "xa", "key_passes", "shots", "take_ons", "passes",
  "pass_accuracy", "prog_passes", "tackles", "aerials", "clearances",
  "interceptions", "recoveries", "saves", "sweeper", "claims",
];

const TOP_N = 5;

/**
 * Minimum minutes to appear on a headline leaderboard (2 full matches). The MV
 * itself still floors at 90 min + shrinks rates toward the position mean (see
 * migration 0030), so a 90-179 min player's own grade card is honest — this is
 * a SEPARATE, higher bar for promotion to a public "Top N" board, where a small
 * sample landing in the top 5 is misleading regardless of how well the rate is
 * shrunk (shrinkage narrows the distortion, it doesn't guarantee ranking order
 * is trustworthy at N=5).
 */
const LEADERBOARD_MIN_MINUTES = 180;

async function _getWcGradeLeadersCached(): Promise<GradeBoard[]> {
  "use cache";
  cacheLife("max");
  cacheTag("wc", "wc-player", "wc-player-radar");

  const { data, error } = await supabase
    .from("mv_wc_player_radar")
    .select(
      ["lens_wc_player_id", "pos_cat", "minutes", "apps", ...PCT_COLS.map((c) => `pos_pct_${c}`)].join(", "),
    );
  if (error) throw new Error(`getWcGradeLeaders MV read failed: ${error.message}`);
  const rows = (data ?? []) as unknown as Record<string, number | string | null>[];
  if (rows.length === 0) return [];

  // Compute grades for every player (aspect scores + overall).
  const graded = rows
    .filter((r) => (r.minutes as number) >= LEADERBOARD_MIN_MINUTES)
    .map((r) => {
      const pct: Percentiles = {};
      for (const c of PCT_COLS) pct[c] = r[`pos_pct_${c}`] as number | null;
      const g = computeGrades(r.pos_cat as PositionCategory, pct);
      const aspectScore: Record<string, number> = { overall: g.overall };
      for (const a of g.aspects) aspectScore[a.key] = a.score;
      return { id: r.lens_wc_player_id as string, pos: r.pos_cat as PositionCategory, scores: aspectScore };
    });

  // Build each board (top N of the relevant position by the relevant score).
  const boards = BOARD_CONFIG.map((cfg) => {
    const top = graded
      .filter((p) => p.pos === cfg.position)
      .map((p) => ({ id: p.id, score: p.scores[cfg.key] ?? 0 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, TOP_N);
    return { cfg, top };
  });

  // Fetch display info for just the players shown.
  const ids = [...new Set(boards.flatMap((b) => b.top.map((t) => t.id)))];
  const [playersRes, teamsRes, slugMap] = await Promise.all([
    supabase.from("wc_players").select("lens_wc_player_id, full_name, lens_wc_team_id").in("lens_wc_player_id", ids),
    supabase.from("wc_teams").select("lens_wc_team_id, country_name, badge_url, colour_primary"),
    getWcPlayerSlugMap(),
  ]);
  const players = new Map((playersRes.data ?? []).map((p) => [p.lens_wc_player_id, p]));
  const teams = new Map((teamsRes.data ?? []).map((t) => [t.lens_wc_team_id, t]));

  return boards.map(({ cfg, top }): GradeBoard => ({
    key: cfg.key,
    title: cfg.title,
    rankBy: cfg.rankBy,
    position: cfg.position,
    leaders: top
      .map((t): GradeLeader | null => {
        const p = players.get(t.id);
        if (!p) return null;
        const team = p.lens_wc_team_id ? teams.get(p.lens_wc_team_id) : null;
        return {
          lens_wc_player_id: t.id,
          name: p.full_name,
          slug: slugMap[t.id] ?? "",
          nation: team?.country_name ?? null,
          badge: team?.badge_url ?? null,
          colour: team?.colour_primary ?? null,
          score: t.score,
        };
      })
      .filter((x): x is GradeLeader => x !== null && x.slug !== ""),
  }));
}

export async function getWcGradeLeaders(): Promise<GradeBoard[]> {
  return safeFallback(() => _getWcGradeLeadersCached(), [], "getWcGradeLeaders");
}
