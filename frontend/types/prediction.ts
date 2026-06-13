// Prediction game — shared types. See docs/PREDICTION_GAME_SPEC.md.

/** v1 dimensions. pass_links + formation are lineup-gated (Sprint E). */
export type PredictionDimension =
  | "flanks"
  | "shot_map"
  | "possession"
  | "shots_on_target"
  | "pass_links"
  | "formation";

/* ── Per-dimension payload shapes (stored in pg_items.payload jsonb) ── */

/** Per-team Left/Centre/Right share of final-third entries; each side sums to 100. */
export interface FlanksPayload {
  home: { left: number; center: number; right: number };
  away: { left: number; center: number; right: number };
}

/** A predicted shot in the canonical shot-map.tsx space (x 0.5–1, y 0–1). */
export interface ShotDotPrediction {
  x: number;
  y: number;
  isGoal?: boolean;
}
export interface ShotMapPayload {
  home: ShotDotPrediction[];
  away: ShotDotPrediction[];
}

/** Home possession share, 0–100 (away = 100 − home). */
export interface PossessionPayload {
  home: number;
}

export interface ShotsOnTargetPayload {
  home: number;
  away: number;
}

/** Lineup-gated (Sprint E). Top passing pairs per team. */
export interface PassLinksPayload {
  home: [string, string][];
  away: [string, string][];
}

/** Lineup-gated (Sprint E). e.g. "4-3-3". */
export interface FormationPayload {
  home: string;
  away: string;
}

/** A starting-XI player, for the lineup-gated dimensions. */
export interface LineupPlayer {
  id: string;
  name: string;
  pos?: string;          // coarse line: 'G' | 'D' | 'M' | 'F' (for the pitch layout)
  jersey?: number | null;
}
export interface MatchLineups {
  home: LineupPlayer[];
  away: LineupPlayer[];
  homeFormation?: string | null;
  awayFormation?: string | null;
}

export type PredictionPayload =
  | FlanksPayload
  | ShotMapPayload
  | PossessionPayload
  | ShotsOnTargetPayload
  | PassLinksPayload
  | FormationPayload;

/* ── DB row shapes ── */

export interface MatchWindow {
  match_no: number;
  wc_match_id: string;
  kickoff_at: string;
  lineups_released_at: string | null;
  predictions_open: boolean;
}

export type EntryStatus = "draft" | "locked" | "scored";

export interface PredictionEntry {
  id: string;
  user_id: string;
  match_no: number;
  banker_dimension: PredictionDimension | null;
  status: EntryStatus;
  total_score: number | null;
  submitted_at: string | null;
}

export interface PredictionItem {
  id: string;
  entry_id: string;
  dimension: PredictionDimension;
  payload: PredictionPayload;
  score: number | null;
  max_score: number | null;
}

/** Lineups drop ~1h before kickoff — the universal fallback release time when
 *  the pipeline hasn't stamped an explicit `lineups_released_at`. */
export const LINEUP_LEAD_MS = 60 * 60 * 1000;

/**
 * True once lineups have dropped and we're still before kickoff. The window
 * opens at `lineups_released_at` when the pipeline has set one; otherwise it
 * falls back to kickoff − 1h, so the lineup-gated dimensions appear
 * automatically before every match with no per-match action. (The BSD lineup
 * feed lands ~1h out too, so the XI is there when the gate opens; if a match's
 * XI is late, the inputs degrade gracefully until it arrives.)
 */
export function lineupsOpen(w: MatchWindow, now: Date = new Date()): boolean {
  const kickoff = new Date(w.kickoff_at);
  if (now >= kickoff) return false;
  const release = w.lineups_released_at
    ? new Date(w.lineups_released_at)
    : new Date(kickoff.getTime() - LINEUP_LEAD_MS);
  return now >= release;
}

/** True while early (non-lineup) dimensions can still be submitted. */
export function earlyOpen(w: MatchWindow, now: Date = new Date()): boolean {
  return w.predictions_open && now < new Date(w.kickoff_at);
}
