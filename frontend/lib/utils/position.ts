import type { PositionCategory } from "@/types/player";

/**
 * Classify a player into one of four position categories.
 *
 * Uses the Transfermarkt `position` field as primary source (cleaner values
 * like "Right Winger", "Centre-Forward", "Attacking Midfield").
 * Falls back to WhoScored `positions_ws` only when `position` is null/empty.
 */
export function classifyPosition(
  positionsWs: string | null,
  position: string | null
): PositionCategory {
  // Primary: Transfermarkt position. Fallback: WhoScored positions_ws.
  const raw = (position ?? positionsWs ?? "").toLowerCase();

  // Forward: strikers, wingers
  if (
    raw.includes("centre-forward") ||
    raw.includes("winger") ||
    raw.includes("forward") ||
    raw.includes("f s") ||
    raw.includes("f m")
  ) {
    return "Forward";
  }

  // Goalkeeper (check before Defender — "goalkeeper" doesn't overlap)
  if (raw.includes("goalkeeper")) {
    return "Goalkeeper";
  }

  // Defender: centre-backs, full-backs
  if (
    raw.includes("centre-back") ||
    raw.includes("left-back") ||
    raw.includes("right-back") ||
    raw.includes("defender")
  ) {
    return "Defender";
  }

  // Midfielder: all midfield roles (central, defensive, attacking)
  if (
    raw.includes("midfield") ||
    raw.includes("midfielder") ||
    raw.includes("m s") ||
    raw.includes("d s")
  ) {
    return "Midfielder";
  }

  // Ultimate fallback
  return "Midfielder";
}

/**
 * Position-bucket short/long form converters.
 *
 * The codebase has two parallel forms for buckets:
 *   - Long form (RadarData.position_category, STAT_GROUPS keys, the
 *     PositionCategory type): "Forward" | "Midfielder" | "Defender"
 *     | "Goalkeeper"
 *   - Short form (SeasonScatterPlayer.position_cat): "GK" | "DEF"
 *     | "MID" | "FWD"
 *
 * The compare flow uses both — long form to pick the right stat
 * groups, short form to filter the search modal candidate list
 * (which reuses getSeasonScatter's short-form rows).
 */

export type PositionCategoryShort = "GK" | "DEF" | "MID" | "FWD";

const SHORT_TO_LONG: Record<PositionCategoryShort, PositionCategory> = {
  GK: "Goalkeeper",
  DEF: "Defender",
  MID: "Midfielder",
  FWD: "Forward",
};

const LONG_TO_SHORT: Record<PositionCategory, PositionCategoryShort> = {
  Goalkeeper: "GK",
  Defender: "DEF",
  Midfielder: "MID",
  Forward: "FWD",
};

export function shortToLong(s: PositionCategoryShort): PositionCategory {
  return SHORT_TO_LONG[s];
}

export function longToShort(l: PositionCategory): PositionCategoryShort {
  return LONG_TO_SHORT[l];
}

/**
 * Pitch-slot resolution — powers the Position card.
 *
 * Two provider vocabularies feed this:
 *   - Transfermarkt `players.position`: one clean primary role
 *     ("Attacking Midfield", "Left-Back", "Centre-Forward").
 *   - WhoScored `positions_ws`: every role the player has been used in,
 *     with sides ("Midfielder (Centre, Left, Right), Forward").
 *
 * Caveat that shapes the parser: `players.position` is NOT always
 * Transfermarkt-clean. Players the resolver created from a WhoScored row
 * carry a WhoScored-format string in that column (resolver_players.py sets
 * `position=positions_ws`), and a handful carry junk tokens ("S", "D S").
 * So the primary lookup tries the TM vocabulary, then falls back to parsing
 * the same field with the WhoScored grammar, then to `positions_ws`.
 */

export type PositionSlot =
  | "GK"
  | "LB" | "CB" | "RB"
  | "DM"
  | "LM" | "CM" | "RM"
  | "LW" | "AM" | "RW"
  | "ST";

/** Deepest → most advanced. "Others" lists render in this order. */
export const POSITION_SLOT_ORDER: PositionSlot[] = [
  "GK", "LB", "CB", "RB", "DM", "LM", "CM", "RM", "LW", "AM", "RW", "ST",
];

/** Full-word label for the text column. */
export const POSITION_SLOT_LABEL: Record<PositionSlot, string> = {
  GK: "Goalkeeper",
  LB: "Left-Back",
  CB: "Centre-Back",
  RB: "Right-Back",
  DM: "Defensive Midfielder",
  LM: "Left Midfielder",
  CM: "Central Midfielder",
  RM: "Right Midfielder",
  LW: "Left Winger",
  AM: "Attacking Midfielder",
  RW: "Right Winger",
  ST: "Striker",
};

/** lowercase, hyphens/dashes → spaces, collapse whitespace. */
function normalisePositionText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Transfermarkt's single-role vocabulary (plus the bare fallbacks). */
const TM_SLOTS: Record<string, PositionSlot> = {
  "goalkeeper": "GK",
  "gk": "GK",
  "keeper": "GK",
  "centre back": "CB",
  "center back": "CB",
  "centre half": "CB",
  "sweeper": "CB",
  "defender": "CB",
  "left back": "LB",
  "left wing back": "LB",
  "right back": "RB",
  "right wing back": "RB",
  "defensive midfield": "DM",
  "defensive midfielder": "DM",
  "central midfield": "CM",
  "central midfielder": "CM",
  "midfield": "CM",
  "midfielder": "CM",
  "left midfield": "LM",
  "left midfielder": "LM",
  "right midfield": "RM",
  "right midfielder": "RM",
  "attacking midfield": "AM",
  "attacking midfielder": "AM",
  "left wing": "LW",
  "left winger": "LW",
  "right wing": "RW",
  "right winger": "RW",
  "centre forward": "ST",
  "center forward": "ST",
  "second striker": "ST",
  "striker": "ST",
  "forward": "ST",
};

/**
 * WhoScored role → slot, keyed by side. `none` covers a role listed with no
 * parenthetical ("Forward", bare "Midfielder"). Defensive Midfielder collapses
 * to a single central slot — WhoScored only ever emits "(C)" for it.
 */
const WS_ROLE_SLOTS: Record<
  string,
  { none: PositionSlot; c?: PositionSlot; l?: PositionSlot; r?: PositionSlot }
> = {
  "goalkeeper": { none: "GK" },
  "defender": { none: "CB", c: "CB", l: "LB", r: "RB" },
  "defensive midfielder": { none: "DM", c: "DM", l: "DM", r: "DM" },
  "midfielder": { none: "CM", c: "CM", l: "LM", r: "RM" },
  "attacking midfielder": { none: "AM", c: "AM", l: "LW", r: "RW" },
  "forward": { none: "ST" },
};

/** Split on commas that sit outside parentheses. */
function splitTopLevel(raw: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";

  for (const ch of raw) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);

    if (ch === "," && depth === 0) {
      parts.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  parts.push(current);

  return parts.map((p) => p.trim()).filter(Boolean);
}

function sideKey(side: string): "c" | "l" | "r" | null {
  const s = normalisePositionText(side);
  if (s === "c" || s === "centre" || s === "center") return "c";
  if (s === "l" || s === "left") return "l";
  if (s === "r" || s === "right") return "r";
  return null;
}

/**
 * Parse a WhoScored positions string into slots, input order preserved.
 * Grammar: `Role[ (Side[, Side…])][, Role…]`.
 */
export function parseWhoScoredPositions(raw: string | null | undefined): PositionSlot[] {
  if (!raw) return [];

  const slots: PositionSlot[] = [];

  for (const entry of splitTopLevel(raw)) {
    const match = entry.match(/^([^(]+?)\s*(?:\(([^)]*)\))?$/);
    if (!match) continue;

    const role = WS_ROLE_SLOTS[normalisePositionText(match[1])];
    if (!role) continue;

    const sides = match[2]
      ? match[2].split(",").map(sideKey).filter((s): s is "c" | "l" | "r" => s !== null)
      : [];

    const resolved = sides.length > 0
      ? sides.map((s) => role[s]).filter((s): s is PositionSlot => s !== undefined)
      : [role.none];

    for (const slot of resolved) {
      if (!slots.includes(slot)) slots.push(slot);
    }
  }

  return slots;
}

/** Parse a Transfermarkt position string. Null when the vocabulary misses. */
export function parseTransfermarktPosition(raw: string | null | undefined): PositionSlot | null {
  if (!raw) return null;
  return TM_SLOTS[normalisePositionText(raw)] ?? null;
}

export interface ResolvedPositions {
  /** Transfermarkt's role, or the deepest WhoScored role as a fallback. */
  primary: PositionSlot | null;
  /** Every other slot WhoScored has used the player in, deepest first. */
  others: PositionSlot[];
}

/**
 * Resolve a player's primary slot + secondary slots.
 *
 * @param position    Transfermarkt `players.position` (may hold a WhoScored
 *                    string or junk — both are handled).
 * @param positionsWs WhoScored `positions_ws`.
 */
export function resolvePositionSlots(
  position: string | null | undefined,
  positionsWs: string | null | undefined,
): ResolvedPositions {
  // `position` gets parsed both ways: TM vocabulary first, then the WhoScored
  // grammar for the resolver-leaked rows that hold a WS string here.
  const fromPositionField = parseWhoScoredPositions(position);
  const fromWs = parseWhoScoredPositions(positionsWs);

  const primary =
    parseTransfermarktPosition(position) ??
    fromPositionField[0] ??
    fromWs[0] ??
    null;

  const pool = [...fromPositionField, ...fromWs];
  const others = POSITION_SLOT_ORDER.filter(
    (slot) => slot !== primary && pool.includes(slot),
  );

  return { primary, others };
}
