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
}
export interface MatchLineups {
  home: LineupPlayer[];
  away: LineupPlayer[];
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

/** True once lineups have dropped and we're still before kickoff. */
export function lineupsOpen(w: MatchWindow, now: Date = new Date()): boolean {
  return (
    w.lineups_released_at != null &&
    now < new Date(w.kickoff_at) &&
    now >= new Date(w.lineups_released_at)
  );
}

/** True while early (non-lineup) dimensions can still be submitted. */
export function earlyOpen(w: MatchWindow, now: Date = new Date()): boolean {
  return w.predictions_open && now < new Date(w.kickoff_at);
}
