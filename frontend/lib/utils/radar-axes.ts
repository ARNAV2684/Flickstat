import type { PositionCategory, RadarProfile } from "@/types/player";

export interface RadarAxis {
  key: string;   // matches percentiles key from RPC
  label: string; // display label
}

/* ─── Universal Full — same 8 axes for ALL outfield players ─── */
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

/* ─── Forward (Offense / Defense) ─── */
const FWD_OFFENSE: RadarAxis[] = [
  { key: "goals", label: "Goals" },
  { key: "npxg", label: "npxG" },
  { key: "shots", label: "Shots" },
  { key: "xa", label: "xA" },
  { key: "take_ons", label: "Take-Ons" },
  { key: "key_passes", label: "Key Passes" },
  { key: "xg_chain", label: "xG Chain" },
  { key: "xg_buildup", label: "xG Buildup" },
];

const FWD_DEFENSE: RadarAxis[] = [
  { key: "tackles", label: "Tackles" },
  { key: "interceptions", label: "Interceptions" },
  { key: "recoveries", label: "Recoveries" },
  { key: "aerials", label: "Aerials" },
  { key: "xg_buildup", label: "xG Buildup" },
  { key: "prog_passes", label: "Prog Passes" },
];

/* ─── Midfielder (Offense / Defense) ─── */
const MID_OFFENSE: RadarAxis[] = [
  { key: "goals", label: "Goals" },
  { key: "npxg", label: "npxG" },
  { key: "assists", label: "Assists" },
  { key: "xa", label: "xA" },
  { key: "key_passes", label: "Key Passes" },
  { key: "xg_chain", label: "xG Chain" },
  { key: "take_ons", label: "Take-Ons" },
  { key: "shots", label: "Shots" },
];

const MID_DEFENSE: RadarAxis[] = [
  { key: "tackles", label: "Tackles" },
  { key: "interceptions", label: "Interceptions" },
  { key: "recoveries", label: "Recoveries" },
  { key: "aerials", label: "Aerials" },
  { key: "clearances", label: "Clearances" },
  { key: "prog_passes", label: "Prog Passes" },
];

/* ─── Defender (Offense / Defense) ─── */
const DEF_OFFENSE: RadarAxis[] = [
  { key: "goals", label: "Goals" },
  { key: "assists", label: "Assists" },
  { key: "key_passes", label: "Key Passes" },
  { key: "prog_passes", label: "Prog Passes" },
  { key: "xg_chain", label: "xG Chain" },
  { key: "xg_buildup", label: "xG Buildup" },
  { key: "take_ons", label: "Take-Ons" },
  { key: "passes", label: "Passes" },
];

const DEF_DEFENSE: RadarAxis[] = [
  { key: "tackles", label: "Tackles" },
  { key: "interceptions", label: "Interceptions" },
  { key: "clearances", label: "Clearances" },
  { key: "aerials", label: "Aerials" },
  { key: "recoveries", label: "Recoveries" },
  { key: "passes", label: "Passes" },
];

/* ─── Goalkeeper (all profiles are GK-specific) ─── */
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
  { key: "xa", label: "xA" },
  { key: "key_passes", label: "Key Passes" },
  { key: "xg_chain", label: "xG Chain" },
  { key: "xg_buildup", label: "xG Buildup" },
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

export function getRadarAxes(
  positionCategory: PositionCategory,
  profile: RadarProfile,
): RadarAxis[] {
  return AXES_MAP[positionCategory][profile];
}
