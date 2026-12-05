import { cacheLife, cacheTag } from "next/cache";
import { supabase } from "@/lib/supabase/client";
import { safeFallback } from "./safe-cache";
import {
  getFplReplacementCandidates,
  getFplFixtureTicker,
  type FplCandidateRow,
} from "./fpl";
import type {
  FplCandidate,
  FplPlayerDossier,
  FplSquadPlayer,
} from "./fpl-team";
import { groupFixturesByClub, fixturesForClub } from "@/lib/utils/fpl-fixtures";

/**
 * Real data for the signed-out /fantasy carousel: a sample squad on the
 * pitch, a head-to-head, and one player's dossier.
 *
 * WHY LIVE DATA RATHER THAN SCREENSHOTS. A screenshot of a squad is stale the
 * night prices move and wrong the week kits change. These are the same
 * components a signed-in manager sees, fed the same rows, so the preview is
 * what they will actually get and it refreshes with the nightly pipeline.
 *
 * THE SAMPLE SQUAD IS THE CROWD'S SQUAD: the most-owned fifteen, filled
 * position by position in ownership order, respecting the game's own
 * three-per-club rule. It needs no manager, no FPL API call and no editorial
 * choice — and it is the squad a new visitor is most likely to recognise.
 *
 * `null` (via safeFallback) means the page renders without the carousel rather
 * than with a half-built one.
 */

/** Squad shape: the game's own quota per position. */
const QUOTA: Record<string, number> = { GKP: 2, DEF: 5, MID: 5, FWD: 3 };
/** How many of each start. A 4-4-2 — the formation nobody has to explain. */
const STARTERS: Record<string, number> = { GKP: 1, DEF: 4, MID: 4, FWD: 2 };
/** Filled attack-first, so the three-per-club cap falls on the cheaper slots. */
const FILL_ORDER = ["FWD", "MID", "DEF", "GKP"] as const;
const PITCH_ORDER = ["GKP", "DEF", "MID", "FWD"] as const;
const MAX_PER_CLUB = 3;
/** Rows fetched per position: comfortably more than the quota, so the club cap
 *  never runs a position dry. */
const POOL_SIZE = 20;

export interface FantasyShowcase {
  squad: {
    xi: FplSquadPlayer[];
    bench: FplSquadPlayer[];
    formation: string;
  };
  /** The two most-owned players who share a position — the classic debate. */
  compare: { lensIdA: string; lensIdB: string } | null;
  /** The sample captain's dossier. */
  dossier: FplPlayerDossier;
  /** Last finished gameweek. */
  event: number;
}

async function _getFantasyShowcaseCached(): Promise<FantasyShowcase | null> {
  "use cache";
  cacheLife("max");
  cacheTag("fpl");

  const { data: eventRows, error: eventError } = await supabase.rpc(
    "get_fpl_current_event",
  );
  if (eventError) {
    throw new Error(`get_fpl_current_event failed: ${eventError.message}`);
  }
  const lastFinished: number | null =
    (eventRows ?? [])[0]?.last_finished ?? null;
  if (lastFinished == null) return null;

  // Cards show the next three, the dossier the next five — the same runs the
  // team page uses.
  const cardRun = [1, 2, 3].map((i) => lastFinished + i);
  const dossierRun = [1, 2, 3, 4, 5].map((i) => lastFinished + i);

  const [pools, ticker] = await Promise.all([
    Promise.all(
      FILL_ORDER.map((position) =>
        getFplReplacementCandidates({
          position,
          sort: "ownership",
          direction: "desc",
          limit: POOL_SIZE,
          maxEvent: lastFinished,
          eventFrom: dossierRun[0],
          eventTo: dossierRun[dossierRun.length - 1],
        }),
      ),
    ),
    getFplFixtureTicker(dossierRun[0], dossierRun[dossierRun.length - 1]),
  ]);

  // ── Fill the fifteen ──
  const perClub = new Map<number, number>();
  const picked: Record<string, FplCandidateRow[]> = {};
  FILL_ORDER.forEach((position, i) => {
    const chosen: FplCandidateRow[] = [];
    for (const row of pools[i].rows) {
      if (chosen.length >= QUOTA[position]) break;
      // Unavailable players are real, but a showcase squad of the injured
      // would misrepresent what a squad looks like.
      if (row.status !== "a") continue;
      const count = perClub.get(row.fpl_team_code) ?? 0;
      if (count >= MAX_PER_CLUB) continue;
      perClub.set(row.fpl_team_code, count + 1);
      chosen.push(row);
    }
    picked[position] = chosen;
  });
  if (PITCH_ORDER.some((p) => picked[p].length < QUOTA[p])) return null;

  // ── Fixtures, trimmed to gameweeks that exist (see decorate() in fpl-team) ──
  const byClub = groupFixturesByClub(ticker);
  const realEvents = new Set(ticker.map((f) => f.event_id));
  const cardEvents = cardRun.filter((e) => realEvents.has(e));
  const dossierEvents = dossierRun.filter((e) => realEvents.has(e));

  // ── Captain: the highest scorer among the starters, ties to the more-owned
  // — which is also who the crowd actually captains, and the name a new
  // visitor is likeliest to recognise on the dossier slide. ──
  const starters = PITCH_ORDER.flatMap((p) => picked[p].slice(0, STARTERS[p]));
  const byPoints = [...starters].sort(
    (x, y) =>
      y.total_points - x.total_points || (y.ownership ?? 0) - (x.ownership ?? 0),
  );
  const captainId = byPoints[0]?.fpl_element_id;
  const viceId = byPoints[1]?.fpl_element_id;

  let slot = 0;
  const toSquadPlayer = (
    row: FplCandidateRow,
    isStarter: boolean,
  ): FplSquadPlayer => {
    slot += 1;
    const isCaptain = isStarter && row.fpl_element_id === captainId;
    return {
      ...row,
      position: slot,
      multiplier: isStarter ? (isCaptain ? 2 : 1) : 0,
      isCaptain,
      isViceCaptain: isStarter && row.fpl_element_id === viceId,
      isStarter,
      isKnown: true,
      fixtures: fixturesForClub(byClub, row.fpl_team_code, cardEvents),
      // No live score: the preview shows what is coming, not a gameweek the
      // visitor has no stake in.
      live: null,
      hasKickedOff: false,
    };
  };

  const xi = PITCH_ORDER.flatMap((p) =>
    picked[p].slice(0, STARTERS[p]).map((r) => toSquadPlayer(r, true)),
  );
  // Bench order follows the game's convention: the reserve keeper first.
  const bench = PITCH_ORDER.flatMap((p) =>
    picked[p].slice(STARTERS[p]).map((r) => toSquadPlayer(r, false)),
  );

  // ── Head-to-head: the two most-owned players sharing a position ──
  const bestPair = PITCH_ORDER.map((p) => {
    const linked = picked[p].filter((r) => r.lens_player_id);
    return linked.length >= 2 ? linked.slice(0, 2) : null;
  })
    .filter((pair): pair is FplCandidateRow[] => pair !== null)
    .sort(
      (x, y) =>
        (y[0].ownership ?? 0) +
        (y[1].ownership ?? 0) -
        ((x[0].ownership ?? 0) + (x[1].ownership ?? 0)),
    )[0];

  // ── Dossier: the captain ──
  const captain = xi.find((p) => p.isCaptain) ?? xi[xi.length - 1];
  const captainRow = starters.find(
    (r) => r.fpl_element_id === captain.fpl_element_id,
  )!;
  const dossier: FplPlayerDossier = {
    player: captain,
    row: {
      ...captainRow,
      fixtures: fixturesForClub(
        byClub,
        captainRow.fpl_team_code,
        dossierEvents,
      ),
      isClubBlocked: false,
      gw_points: null,
    } as FplCandidate,
    event: lastFinished,
    // Not fetched for the signed-out showcase — one fewer RPC on the landing
    // page's render path. Anything that draws DC points shows a dash.
    defcon: null,
  };

  return {
    squad: { xi, bench, formation: "4-4-2" },
    compare: bestPair
      ? {
          lensIdA: bestPair[0].lens_player_id!,
          lensIdB: bestPair[1].lens_player_id!,
        }
      : null,
    dossier,
    event: lastFinished,
  };
}

export async function getFantasyShowcase(): Promise<FantasyShowcase | null> {
  return safeFallback(_getFantasyShowcaseCached, null, "getFantasyShowcase");
}
