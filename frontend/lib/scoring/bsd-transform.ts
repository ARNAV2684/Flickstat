import { bsdShotmapToActual, type BsdShot } from "@/lib/scoring/bsd-adapter";
import type {
  PossessionPayload,
  ShotMapPayload,
  ShotsOnTargetPayload,
} from "@/types/prediction";

/**
 * Pure transforms: raw `wc_raw_bsd_*` rows → pg_actuals JSON payloads.
 * Same shape the prediction UI emits, so scoring compares like-for-like.
 * Each function returns null if the source data is missing (caller skips).
 */

/** BSD team_stats: { ball_possession: 46, ... } per side. */
export interface BsdTeamStats {
  ball_possession?: number | null;
  shots_on_target?: number | null;
}

/** Possession from BSD's per-side team_stats blob (home side only — away is 100−). */
export function possessionFromBsd(
  home: BsdTeamStats | null | undefined,
): PossessionPayload | null {
  const p = home?.ball_possession;
  if (p == null) return null;
  return { home: Math.round(p) };
}

export function shotsOnTargetFromBsd(
  home: BsdTeamStats | null | undefined,
  away: BsdTeamStats | null | undefined,
): ShotsOnTargetPayload | null {
  const h = home?.shots_on_target;
  const a = away?.shots_on_target;
  if (h == null || a == null) return null;
  return { home: h, away: a };
}

/**
 * Shot map from `wc_raw_bsd_shots` rows. Maps via the verified BSD adapter
 * (canonical MatchShot space; FLIP_Y constant tracks the orientation pin).
 */
export interface BsdShotRow {
  is_home: boolean | null;
  pos_x: number | null;
  pos_y: number | null;
  goal_type: string | null;
  shot_type: string | null;
}

export function shotMapFromBsd(rows: BsdShotRow[]): ShotMapPayload {
  const shots: BsdShot[] = rows
    .filter((r) => r.is_home != null && r.pos_x != null && r.pos_y != null)
    .map((r) => ({
      pos: { x: r.pos_x as number, y: r.pos_y as number },
      home: r.is_home as boolean,
      // BSD's shot `type` is goal|save|miss|block; `goal_type` adds detail
      // but isn't required to identify a goal.
      type: ((r.shot_type ?? "miss") as BsdShot["type"]),
    }));
  return bsdShotmapToActual(shots);
}
