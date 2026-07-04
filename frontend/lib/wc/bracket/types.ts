/**
 * World Cup 2026 — semantic-zoom tournament bracket: data contract.
 * ----------------------------------------------------------------
 * The bracket page composes the existing WC fetchers (`getWcBracket` +
 * `getWcGroupsWithStandings`) into a single, fully-formed `TournamentData`
 * object that is passed once into the client `<TournamentBracket>`. The
 * client does ZERO bracket-data fetching — everything it renders is in here.
 *
 * Shapes mirror spec §15. NULLs are genuine throughout (teams unresolved
 * pre-tournament, nations without a colour/badge), so every consumer
 * degrades gracefully.
 */

/** Knockout round keys, left→right along the tournament timeline. `3P` is
 *  the third-place play-off (rendered beside the Final, feeds nothing). */
export type RoundKey = "R32" | "R16" | "QF" | "SF" | "F" | "3P";

/** Where a team sits relative to qualifying out of its group. Drives the
 *  thin colour bar on each standings row. Derived from group position. */
export type QualificationZone = "advance" | "thirdContention" | "eliminated";

/** One nation's row inside a group's standings table. */
export interface GroupRow {
  position: number; // 1..4 within the group
  teamId: string;
  teamName: string; // "South Korea"
  teamCode: string; // "KOR" (fallback: first 3 letters of name, uppercased)
  badgeUrl: string | null;
  colourPrimary: string | null; // nation colour (nullable); lift before use
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalDifference: number;
  points: number;
  qualificationZone: QualificationZone;
}

/** A single group block: label "A".."L" + its four ranked rows. */
export interface GroupStanding {
  group: string; // "A".."L"
  rows: GroupRow[];
}

/**
 * One side of a knockout node. Resolved once the groups / prior rounds
 * decide it; until then `resolved` is false and `seedLabel` is what we
 * render ("Winner Group E", "3rd Group A/B/C/D/F", "Winner Match 74").
 */
export interface TeamSlot {
  resolved: boolean;
  teamId?: string;
  teamName?: string;
  teamCode?: string;
  badgeUrl?: string | null;
  colourPrimary?: string | null;
  seedLabel?: string; // verbatim slot label when unresolved
  /** True when this side won a FINISHED match — regulation, extra time, or
   *  penalties (see lib/utils/match-result.ts). Undefined/false otherwise
   *  (not yet played, or this side lost/drew). */
  won?: boolean;
}

/** One knockout match node. */
export interface KnockoutMatch {
  matchId: number; // FIFA match_no → /worldcup/match/{matchId}
  round: RoundKey;
  slotIndex: number; // 0-based vertical order within the round (top→bottom)
  home: TeamSlot;
  away: TeamSlot;
  kickoffISO: string | null; // null until scheduled
  /** Feeder match_nos (for connector lines). Absent for R32 (fed by groups). */
  feeders?: { home?: number; away?: number };
}

/** Everything the bracket surface renders — composed server-side, hydrated once. */
export interface TournamentData {
  groups: GroupStanding[]; // 12 entries, A..L
  knockout: KnockoutMatch[]; // 32 entries (16 R32, 8 R16, 4 QF, 2 SF, 1 F, 1 3P)
}
