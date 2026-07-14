import type { PositionCategory, RadarProfile } from "@/types/player";
import type { RadarAxis } from "@/lib/utils/radar-axes";

/**
 * WC radar axes — mirrors the EPL set in `radar-axes.ts`, but the World Cup has
 * no Understat feed, so the two modelled possession metrics (xG Chain / xG
 * Buildup) have no source. Rather than render dead spokes, the profiles that
 * used them substitute metrics WC genuinely has (progressive passes, npxG,
 * assists, clearances, recoveries, sweeper). Every other profile is identical to
 * EPL — Full and most Defense profiles never used the modelled metrics.
 *
 * Substitutions (← was):
 *   FWD Offense  prog_passes ← xg_chain   · assists ← xg_buildup
 *   FWD Defense  clearances  ← xg_buildup · high_press ← prog_passes (off-theme in a defense profile)
 *   MID Offense  prog_passes ← xg_chain
 *   MID Defense  high_press ← prog_passes (same swap as FWD Defense)
 *   GK  Offense  recoveries  ← xg_chain   · sweeper ← xg_buildup
 * DEF Offense is reworked into a distribution profile (Pass Accuracy-led) — see
 * the note above `DEF_OFFENSE` below.
 *
 * "High Press" = successful Tackle/Interception/BallRecovery events won in the
 * attacking third — an honest pressing-volume proxy (see get_wc_player_scatter's
 * high_press_actions), not a true "pressure" count. WhoScored/Opta has no event
 * for a press attempt that doesn't end in a won duel, so this only reflects the
 * successful subset.
 */

const OUTFIELD_FULL: RadarAxis[] = [
  { key: "goals", label: "Goals" },
  { key: "assists", label: "Assists" },
  { key: "key_passes", label: "Key Passes" },
  { key: "prog_passes", label: "Prog Passes" },
  { key: "shots", label: "Shots" },
  { key: "tackles", label: "Tackles" },
  { key: "interceptions", label: "Interceptions" },
  { key: "recoveries", label: "Recoveries" },
];

const FWD_OFFENSE: RadarAxis[] = [
  { key: "goals", label: "Goals" },
  { key: "npxg", label: "npxG" },
  { key: "shots", label: "Shots" },
  { key: "xa", label: "xA" },
  { key: "take_ons", label: "Take-Ons" },
  { key: "key_passes", label: "Key Passes" },
  { key: "prog_passes", label: "Prog Passes" },
  { key: "assists", label: "Assists" },
];

const FWD_DEFENSE: RadarAxis[] = [
  { key: "tackles", label: "Tackles" },
  { key: "interceptions", label: "Interceptions" },
  { key: "recoveries", label: "Recoveries" },
  { key: "high_press", label: "High Press" },
  { key: "aerials", label: "Aerials" },
  { key: "clearances", label: "Clearances" },
];

const MID_OFFENSE: RadarAxis[] = [
  { key: "goals", label: "Goals" },
  { key: "npxg", label: "npxG" },
  { key: "assists", label: "Assists" },
  { key: "xa", label: "xA" },
  { key: "key_passes", label: "Key Passes" },
  { key: "prog_passes", label: "Prog Passes" },
  { key: "take_ons", label: "Take-Ons" },
  { key: "pass_accuracy", label: "Pass Acc" },
];

const MID_DEFENSE: RadarAxis[] = [
  { key: "tackles", label: "Tackles" },
  { key: "interceptions", label: "Interceptions" },
  { key: "recoveries", label: "Recoveries" },
  { key: "high_press", label: "High Press" },
  { key: "aerials", label: "Aerials" },
  { key: "clearances", label: "Clearances" },
];

// Defender "Offense" = distribution / ball-playing profile. Pass Accuracy +
// Passes (volume) + Prog/Key Passes surface a ball-playing CB (Cubarsí: pass
// acc 100th, passes 99th among defenders); Take-Ons/Assists/npxG still light up
// attacking full-backs. Pass Accuracy replaces Shots — a CB rarely shoots, and
// distribution is the point. (Prog Passes kept, but it under-reads a CB who
// breaks lines with short passes, so Pass Accuracy carries the signal.)
const DEF_OFFENSE: RadarAxis[] = [
  { key: "pass_accuracy", label: "Pass Acc" },
  { key: "passes", label: "Passes" },
  { key: "prog_passes", label: "Prog Passes" },
  { key: "key_passes", label: "Key Passes" },
  { key: "take_ons", label: "Take-Ons" },
  { key: "assists", label: "Assists" },
  { key: "npxg", label: "npxG" },
  { key: "goals", label: "Goals" },
];

const DEF_DEFENSE: RadarAxis[] = [
  { key: "tackles", label: "Tackles" },
  { key: "interceptions", label: "Interceptions" },
  { key: "clearances", label: "Clearances" },
  { key: "aerials", label: "Aerials" },
  { key: "recoveries", label: "Recoveries" },
  { key: "passes", label: "Passes" },
];

const GK_FULL: RadarAxis[] = [
  { key: "saves", label: "Saves" },
  { key: "claims", label: "Claims" },
  { key: "sweeper", label: "Sweeper" },
  { key: "prog_passes", label: "Prog Passes" },
  { key: "passes", label: "Passes" },
  { key: "recoveries", label: "Recoveries" },
];

const GK_OFFENSE: RadarAxis[] = [
  { key: "passes", label: "Passes" },
  { key: "prog_passes", label: "Prog Passes" },
  { key: "pass_accuracy", label: "Pass Acc" },
  { key: "key_passes", label: "Key Passes" },
  { key: "recoveries", label: "Recoveries" },
  { key: "sweeper", label: "Sweeper" },
];

const GK_DEFENSE: RadarAxis[] = [
  { key: "saves", label: "Saves" },
  { key: "claims", label: "Claims" },
  { key: "sweeper", label: "Sweeper" },
  { key: "aerials", label: "Aerials" },
  { key: "recoveries", label: "Recoveries" },
  { key: "clearances", label: "Clearances" },
];

const AXES_MAP: Record<PositionCategory, Record<RadarProfile, RadarAxis[]>> = {
  Forward:    { full: OUTFIELD_FULL, offense: FWD_OFFENSE, defense: FWD_DEFENSE },
  Midfielder: { full: OUTFIELD_FULL, offense: MID_OFFENSE, defense: MID_DEFENSE },
  Defender:   { full: OUTFIELD_FULL, offense: DEF_OFFENSE, defense: DEF_DEFENSE },
  Goalkeeper: { full: GK_FULL,       offense: GK_OFFENSE,  defense: GK_DEFENSE },
};

/** Build the WC axes-by-profile map for a position — serializable, so a server
 *  component can pass it to the client `RadarChart` via the `axesByProfile` prop. */
export function getWcAxesByProfile(
  pos: PositionCategory,
): Record<RadarProfile, RadarAxis[]> {
  return AXES_MAP[pos];
}

/** Map a granular `wc_players.position` (Transfermarkt label) to the 4-way
 *  bucket. MUST match the `pos_cat` regex in migration 0026's `mv_wc_player_radar`
 *  so a player's bucket here agrees with the pool their percentiles were ranked in. */
export function wcPositionBucket(position: string | null): PositionCategory {
  const s = (position ?? "").toLowerCase();
  if (/goalkeeper/.test(s)) return "Goalkeeper";
  if (/(forward|winger|striker)/.test(s)) return "Forward";
  if (/(back|defender)/.test(s)) return "Defender";
  if (/midfield/.test(s)) return "Midfielder";
  return "Midfielder";
}
