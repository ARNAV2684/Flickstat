/**
 * World Cup 2026 — compose the existing WC fetchers into `TournamentData`.
 * ----------------------------------------------------------------------
 * Pure transform (no I/O) so it's trivially testable and the server page
 * stays the only place that touches Supabase. Round ordering + feeders come
 * from the proven `buildBracketLayout` DFS (slot-label tree) rather than
 * hardcoded match numbers — see lib/utils/wc-bracket.ts.
 */

import { buildBracketLayout, parseMatchRef } from "@/lib/utils/wc-bracket";
import type { WcBracketNode, WcGroupWithTeams, WcMatchTeam } from "@/types/wc";
import type {
  GroupRow,
  GroupStanding,
  KnockoutMatch,
  QualificationZone,
  RoundKey,
  TeamSlot,
  TournamentData,
} from "./types";

/** Map a DB stage string to the timeline round key. */
const STAGE_TO_ROUND: Record<string, RoundKey> = {
  "Round of 32": "R32",
  "Round of 16": "R16",
  "Quarter-final": "QF",
  "Semi-final": "SF",
  Final: "F",
  "Third place": "3P",
};

/** Three-letter code: real FIFA code, else first 3 letters of the name. */
function teamCode(name: string, fifaCode: string | null): string {
  return (fifaCode ?? name.slice(0, 3)).toUpperCase();
}

/** Group position → qualification zone (top-2 advance, 3rd in contention). */
function zoneForPosition(position: number): QualificationZone {
  if (position <= 2) return "advance";
  if (position === 3) return "thirdContention";
  return "eliminated";
}

/** Resolved team → filled slot; otherwise a seed-label placeholder. */
function toSlot(team: WcMatchTeam | null, seedLabel: string | null): TeamSlot {
  if (team) {
    return {
      resolved: true,
      teamId: team.lens_wc_team_id,
      teamName: team.country_name,
      teamCode: teamCode(team.country_name, team.fifa_code),
      badgeUrl: team.badge_url,
      colourPrimary: team.colour_primary,
    };
  }
  return { resolved: false, seedLabel: seedLabel ?? "TBD" };
}

/** All 12 groups → ranked `GroupStanding`s (rows already sorted by the fetcher). */
function composeGroups(groups: WcGroupWithTeams[]): GroupStanding[] {
  return groups.map((g) => ({
    group: g.group_label,
    rows: g.teams.map((t, i): GroupRow => {
      const position = i + 1; // rows arrive pre-sorted by rank_in_group
      return {
        position,
        teamId: t.lens_wc_team_id,
        teamName: t.country_name,
        teamCode: teamCode(t.country_name, t.fifa_code),
        badgeUrl: t.badge_url,
        colourPrimary: t.colour_primary,
        played: t.played,
        won: t.won,
        drawn: t.drawn,
        lost: t.lost,
        goalDifference: t.gd,
        points: t.points,
        qualificationZone: zoneForPosition(position),
      };
    }),
  }));
}

/** Knockout nodes → flat `KnockoutMatch[]` with round + slotIndex + feeders. */
function composeKnockout(nodes: WcBracketNode[]): KnockoutMatch[] {
  const { rounds, thirdPlace } = buildBracketLayout(nodes);

  const toMatch = (node: WcBracketNode, slotIndex: number): KnockoutMatch => {
    const homeFeeder = parseMatchRef(node.home_slot_label);
    const awayFeeder = parseMatchRef(node.away_slot_label);
    const feeders =
      homeFeeder || awayFeeder
        ? {
            ...(homeFeeder ? { home: homeFeeder } : {}),
            ...(awayFeeder ? { away: awayFeeder } : {}),
          }
        : undefined;

    return {
      matchId: node.match_no,
      round: STAGE_TO_ROUND[node.stage] ?? "R32",
      slotIndex,
      home: toSlot(node.home, node.home_slot_label),
      away: toSlot(node.away, node.away_slot_label),
      kickoffISO: node.kickoff_utc,
      ...(feeders ? { feeders } : {}),
    };
  };

  const knockout: KnockoutMatch[] = [];
  for (const round of rounds) {
    round.matches.forEach((node, i) => knockout.push(toMatch(node, i)));
  }
  if (thirdPlace) knockout.push(toMatch(thirdPlace, 0));
  return knockout;
}

/**
 * Compose the bracket fetchers' raw output into the single client payload.
 * `nodes` = `getWcBracket()`, `groups` = `getWcGroupsWithStandings()`.
 */
export function composeTournamentData(
  nodes: WcBracketNode[],
  groups: WcGroupWithTeams[],
): TournamentData {
  return {
    groups: composeGroups(groups),
    knockout: composeKnockout(nodes),
  };
}
