/**
 * World Cup 2026 — compose the existing WC fetchers into `TournamentData`.
 * ----------------------------------------------------------------------
 * Pure transform (no I/O) so it's trivially testable and the server page
 * stays the only place that touches Supabase. Round ordering + feeders come
 * from the proven `buildBracketLayout` DFS (slot-label tree) rather than
 * hardcoded match numbers — see lib/utils/wc-bracket.ts.
 */

import { buildBracketLayout, parseMatchRef } from "@/lib/utils/wc-bracket";
import { matchResult } from "@/lib/utils/match-result";
import type { WcBracketNode, WcFixtureRow, WcGroupWithTeams, WcMatchDetail, WcMatchTeam, WcStandingRow } from "@/types/wc";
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
function toSlot(team: WcMatchTeam | null, seedLabel: string | null, won?: boolean): TeamSlot {
  if (team) {
    return {
      resolved: true,
      teamId: team.lens_wc_team_id,
      teamName: team.country_name,
      teamCode: teamCode(team.country_name, team.fifa_code),
      badgeUrl: team.badge_url,
      colourPrimary: team.colour_primary,
      ...(won ? { won: true } : {}),
    };
  }
  return { resolved: false, seedLabel: seedLabel ?? "TBD" };
}

/**
 * Best-third → R32-slot allocation for the FINAL qualifying set, keyed by the
 * exact "3rd Group …" slot label. Which eight thirds advance and which slot
 * each fills is FIFA's predetermined table, keyed by the SET of qualifying
 * groups. The group stage is complete, so that set is final: groups
 * B, D, E, F, I, J, K, L (FIFA "Combination 67"). Each entry maps a slot to the
 * group whose third-placed team fills it (1E v 3D, 1I v 3F, 1A v 3E, 1L v 3K,
 * 1D v 3B, 1G v 3I, 1B v 3J, 1K v 3L).
 */
const THIRD_PLACE_ALLOCATION: Record<string, string> = {
  "3rd Group A/B/C/D/F": "D",
  "3rd Group C/D/F/G/H": "F",
  "3rd Group C/E/F/H/I": "E",
  "3rd Group E/H/I/J/K": "K",
  "3rd Group B/E/F/I/J": "B",
  "3rd Group A/E/H/I/J": "I",
  "3rd Group E/F/G/I/J": "J",
  "3rd Group D/E/I/J/L": "L",
};
/** The qualifying-third group set the allocation above was built for. */
const ALLOCATION_THIRDS = ["B", "D", "E", "F", "I", "J", "K", "L"];

/**
 * Resolve a knockout seed label to the team that actually qualified — so a R32
 * node shows "Mexico" instead of "Winner Group A". The DB leaves knockout team
 * ids null (no backend slot-resolution step), but the group standings carry the
 * final ranks, so we derive the advancing team here.
 *
 *   • "Winner/Runner-up Group X" → rank 1/2 of X, once that group is
 *     mathematically COMPLETE (a provisional mid-group rank never shows).
 *   • "3rd Group W/X/Y/Z/V" → the best-third allocation (THIRD_PLACE_ALLOCATION),
 *     but ONLY once all 12 groups are done AND the computed best-eight set
 *     matches ALLOCATION_THIRDS — otherwise we keep the label rather than risk
 *     showing the wrong nation.
 *
 * Match-winner feeders ("Winner Match 73") keep their placeholder label.
 */
function buildTeamResolver(
  groups: WcGroupWithTeams[],
): (seedLabel: string | null) => WcStandingRow | null {
  const byGroup = new Map<string, WcGroupWithTeams>();
  for (const g of groups) byGroup.set(g.group_label.toUpperCase(), g);

  const isComplete = (g: WcGroupWithTeams | undefined): boolean =>
    !!g && g.teams.length >= 4 && g.teams.every((t) => (t.played ?? 0) >= 3);

  // The standing row for the team at `rank` in `groupLetter` (null until done).
  const teamForRank = (groupLetter: string, rank: number): WcStandingRow | null => {
    const group = byGroup.get(groupLetter.toUpperCase());
    if (!isComplete(group)) return null;
    return group!.teams.find((t) => t.rank_in_group === rank) ?? null;
  };

  // Third-place seeds resolve only when every group is done AND the actual
  // best-eight thirds equal the set the allocation table was built for.
  let thirdsAllocatable = false;
  if (groups.length >= 12 && [...byGroup.values()].every(isComplete)) {
    const thirds = [...byGroup.entries()]
      .map(([letter, g]) => ({ letter, t: g.teams.find((x) => x.rank_in_group === 3) }))
      .filter((x): x is { letter: string; t: WcStandingRow } => !!x.t);
    const top8 = thirds
      .slice()
      .sort((a, b) => b.t.points - a.t.points || b.t.gd - a.t.gd || b.t.gf - a.t.gf)
      .slice(0, 8)
      .map((x) => x.letter.toUpperCase())
      .sort();
    thirdsAllocatable = top8.join(",") === ALLOCATION_THIRDS.join(",");
  }

  return (seedLabel) => {
    if (!seedLabel) return null;
    const label = seedLabel.trim();

    const wr = /^(Winner|Runner-up) Group ([A-L])$/i.exec(label);
    if (wr) return teamForRank(wr[2], /^winner$/i.test(wr[1]) ? 1 : 2);

    if (thirdsAllocatable) {
      const grp = THIRD_PLACE_ALLOCATION[label];
      if (grp) return teamForRank(grp, 3);
    }
    return null;
  };
}

/** Bracket resolver: a seed label → a resolved `TeamSlot` for the knockout tree. */
function buildSeedResolver(
  groups: WcGroupWithTeams[],
): (seedLabel: string | null) => TeamSlot | null {
  const resolve = buildTeamResolver(groups);
  return (seedLabel) => {
    const t = resolve(seedLabel);
    if (!t) return null;
    return {
      resolved: true,
      teamId: t.lens_wc_team_id,
      teamName: t.country_name,
      teamCode: teamCode(t.country_name, t.fifa_code),
      badgeUrl: t.badge_url,
      colourPrimary: t.colour_primary,
    };
  };
}

/**
 * Fill in the qualified teams for knockout fixtures whose DB team ids are still
 * null — the home page's Upcoming Fixtures / Recent Results strips otherwise
 * show only the slot label (or a blank) for Round-of-32 matches. Reuses the
 * bracket seed resolver, so the strip and the bracket page resolve identically
 * (winners / runners-up, plus the best thirds once the group stage is complete).
 * Already-resolved rows (group stage) and unresolvable feeders ("Winner Match
 * 73") pass through untouched.
 */
export function resolveFixtureTeams(
  rows: WcFixtureRow[],
  groups: WcGroupWithTeams[],
): WcFixtureRow[] {
  const resolve = buildSeedResolver(groups);
  return rows.map((r) => {
    let out = r;
    if (!out.home_country) {
      const s = resolve(out.home_slot_label);
      if (s?.resolved) {
        out = {
          ...out,
          home_team_id: s.teamId ?? null,
          home_country: s.teamName ?? null,
          home_fifa: s.teamCode ?? null,
          home_badge: s.badgeUrl ?? null,
          home_colour: s.colourPrimary ?? null,
        };
      }
    }
    if (!out.away_country) {
      const s = resolve(out.away_slot_label);
      if (s?.resolved) {
        out = {
          ...out,
          away_team_id: s.teamId ?? null,
          away_country: s.teamName ?? null,
          away_fifa: s.teamCode ?? null,
          away_badge: s.badgeUrl ?? null,
          away_colour: s.colourPrimary ?? null,
        };
      }
    }
    return out;
  });
}

/**
 * Resolve a knockout match's teams for the match page — fills home/away (incl.
 * normalized_name for the team link) from the standings when the DB leaves them
 * null. Same resolution as the bracket/fixtures (winners / runners-up + the best
 * thirds once the group stage is complete). Group-stage matches (already
 * resolved) and unresolvable feeders ("Winner Match 73") pass through untouched.
 */
export function resolveMatchTeams(
  match: WcMatchDetail,
  groups: WcGroupWithTeams[],
): WcMatchDetail {
  if (match.home && match.away) return match;
  const resolve = buildTeamResolver(groups);
  const toTeam = (t: WcStandingRow | null): WcMatchTeam | null =>
    t
      ? {
          lens_wc_team_id: t.lens_wc_team_id,
          country_name: t.country_name,
          normalized_name: t.normalized_name,
          fifa_code: t.fifa_code,
          badge_url: t.badge_url,
          colour_primary: t.colour_primary,
        }
      : null;
  return {
    ...match,
    home: match.home ?? toTeam(resolve(match.home_slot_label)),
    away: match.away ?? toTeam(resolve(match.away_slot_label)),
  };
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
function composeKnockout(
  nodes: WcBracketNode[],
  resolveSeed: (seedLabel: string | null) => TeamSlot | null,
): KnockoutMatch[] {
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

    // W badge: only for a FINISHED match with both sides already resolved to
    // real teams (backend-resolved — a group-seed guess isn't "this match's
    // winner"). Same priority order (regulation -> ET -> penalties) as the
    // hub's Recent Results panel, via the shared matchResult() util.
    let homeWin = false;
    let awayWin = false;
    if (node.status === "finished" && node.home && node.away) {
      ({ homeWin, awayWin } = matchResult(node));
    }

    return {
      matchId: node.match_no,
      round: STAGE_TO_ROUND[node.stage] ?? "R32",
      slotIndex,
      // DB team ids win when present; otherwise derive the team from the group
      // seed label (resolved only for completed groups), else the placeholder.
      home: node.home
        ? toSlot(node.home, node.home_slot_label, homeWin)
        : resolveSeed(node.home_slot_label) ?? toSlot(null, node.home_slot_label),
      away: node.away
        ? toSlot(node.away, node.away_slot_label, awayWin)
        : resolveSeed(node.away_slot_label) ?? toSlot(null, node.away_slot_label),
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
    knockout: composeKnockout(nodes, buildSeedResolver(groups)),
  };
}
