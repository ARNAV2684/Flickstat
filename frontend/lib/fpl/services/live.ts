/**
 * Fantasy service — live gameweek scoring.
 *
 * `event/{gw}/live/` is the only endpoint that scores an individual player
 * while matches are being played. Everything else on the page reports a squad;
 * this reports what that squad is currently worth.
 *
 *
 * IT ALSO EXISTS BECAUSE THE OBVIOUS SOURCE IS WRONG. `history.current[]` — the
 * array the summary bar originally read its points and ranks from — LAGS BADLY
 * inside a live gameweek. Verified in GW3 with eight of ten fixtures played: it
 * reported 3 points where the squad had actually scored 39. `entry/{id}/`'s
 * `summary_event_points` reported 39, matching this endpoint's own per-player
 * sum exactly. So the scoreboard moved to `entry` (see `lib/queries/fpl-team.ts`)
 * and the per-card numbers come from here.
 *
 *
 * THE PAYLOAD IS ~460 KB AND COVERS ALL 653 ELEMENTS, of which a squad needs
 * fifteen. It is fetched whole because that is the only shape offered, and then
 * REDUCED here before it crosses a cache boundary — a cached copy of the raw
 * response would carry `influence`, `creativity`, `threat`, `ict_index` and the
 * expected-goals family that nothing on this page reads. The reduction also
 * keeps `breakdown` off the ~400 elements that have not played, since there is
 * nothing to break down.
 *
 * Cached per GAMEWEEK, never per manager — see `lib/queries/fpl-team.ts`. One
 * entry serves every user on the site, which is what makes a payload this size
 * affordable at all.
 */

import { getJson, type FplRequestOptions } from "../client";
import { liveGameweekUrl } from "../endpoints";
import type { FplLiveExplain, FplLiveResponse, FplLiveStats } from "../types";

/** The part of a live element that scoring needs. Our saved rows have it too. */
export interface FplScoredElement {
  id: number;
  stats: Pick<FplLiveStats, "minutes" | "total_points" | "bonus" | "bps">;
  explain: FplLiveExplain[];
}

/** What one player scored, reduced to what the pitch renders. */
export interface FplLivePlayerPoints {
  element: number;
  minutes: number;
  played: boolean;
  /**
   * FPL's own total. EXCLUDES bonus until the fixture settles, so this is not
   * the number to show on its own — see `livePoints()`.
   */
  points: number;
  /** Bonus FPL has confirmed. 0 while the fixture is still being played. */
  bonus: number;
  /**
   * Bonus projected from BPS for a fixture that has not settled yet. Always 0
   * once `bonus` is real, so the two never both apply.
   */
  provisionalBonus: number;
  bps: number;
  /** How the points were earned. Empty for a player who has not played. */
  breakdown: Array<{ identifier: string; points: number; value: number }>;
}

/** The number to render: FPL's total, plus bonus we are projecting. */
export function livePoints(p: FplLivePlayerPoints): number {
  return p.points + p.provisionalBonus;
}

/**
 * Project bonus for one fixture from its BPS table.
 *
 * FPL's rules, which are NOT a plain ranking of distinct values:
 *
 *   3 / 2 / 1 to the top three by BPS. On a tie, every tied player takes the
 *   award for the POSITION the group starts at, and the group consumes as many
 *   positions as it has members. So a tie at the top gives both players 3 and
 *   the next player 1 — the 2 is consumed, not inherited. A tie for second
 *   gives 3, then 2 and 2, and no 1 at all.
 *
 * That distinction is the whole reason this is written out rather than being a
 * three-line sort: ranking by distinct value would hand the third player 2 in
 * the first case and invent a 1 in the second.
 *
 * ELIGIBILITY IS `minutes > 0`. Every unused substitute sits on 0 BPS, and
 * without the filter a fixture where nobody has yet scored a BPS point would
 * award three bonuses to whichever unused keepers sorted first.
 *
 * Verified against FPL's own awards on all eight settled fixtures of GW3,
 * including four ties (two for second place, two for third).
 */
function projectBonus(elements: FplScoredElement[]): Map<number, number> {
  const out = new Map<number, number>();

  // A settled fixture already carries real bonus, and projecting over the top
  // of it would double it. Any non-zero bonus in the fixture means FPL has
  // awarded — it always awards 3/2/1 once a match finishes, even a 0-0.
  if (elements.some((e) => e.stats.bonus > 0)) return out;

  const eligible = elements
    .filter((e) => e.stats.minutes > 0)
    .sort((a, b) => b.stats.bps - a.stats.bps);

  const AWARD: Record<number, number> = { 1: 3, 2: 2, 3: 1 };

  let i = 0;
  let position = 1;
  while (i < eligible.length && position <= 3) {
    const value = eligible[i].stats.bps;
    let size = 0;
    while (i + size < eligible.length && eligible[i + size].stats.bps === value) size++;

    const award = AWARD[position] ?? 0;
    if (award > 0) {
      for (let n = 0; n < size; n++) out.set(eligible[i + n].id, award);
    }

    position += size;
    i += size;
  }

  return out;
}

/** Live scoring for one gameweek, one entry per element. */
export async function getLiveGameweek(
  gameweek: number,
  options?: FplRequestOptions,
): Promise<FplLivePlayerPoints[]> {
  const data = await getJson<FplLiveResponse>(liveGameweekUrl(gameweek), options);
  return scoreElements(data.elements ?? []);
}

/**
 * What the pitch renders, worked out from a whole gameweek's elements.
 *
 * Apart from the fetch so that a gameweek read from our own tables
 * (`lib/queries/fpl-saved.ts`) goes through the same rules as a live one.
 *
 * Returns an ARRAY rather than a Map because the result is cached, and an array
 * of plain objects is unambiguously serialisable across that boundary. The
 * caller indexes it by `element` once.
 */
export function scoreElements(
  elements: FplScoredElement[],
): FplLivePlayerPoints[] {
  // Grouped on `explain[].fixture`, which is the only place the payload names a
  // fixture. A double gameweek puts a player in two groups, and the projected
  // bonus from each is summed — which is correct: they are two matches.
  const byFixture = new Map<number, FplScoredElement[]>();
  for (const e of elements) {
    for (const x of e.explain ?? []) {
      const list = byFixture.get(x.fixture);
      if (list) list.push(e);
      else byFixture.set(x.fixture, [e]);
    }
  }

  const projected = new Map<number, number>();
  for (const group of byFixture.values()) {
    for (const [id, award] of projectBonus(group)) {
      projected.set(id, (projected.get(id) ?? 0) + award);
    }
  }

  return elements.map((e) => {
    const s = e.stats;
    return {
      element: e.id,
      minutes: s.minutes ?? 0,
      // FPL's own `played` says the same thing: no difference in any player
      // row of GW1-16.
      played: (s.minutes ?? 0) > 0,
      points: s.total_points ?? 0,
      bonus: s.bonus ?? 0,
      provisionalBonus: projected.get(e.id) ?? 0,
      bps: s.bps ?? 0,
      breakdown:
        (s.minutes ?? 0) > 0
          ? (e.explain ?? []).flatMap((x) =>
              (x.stats ?? [])
                .filter((line) => line.points !== 0)
                .map((line) => ({
                  identifier: line.identifier,
                  points: line.points,
                  value: line.value,
                })),
            )
          : [],
    };
  });
}
