/**
 * Shared "who won this match" logic — regulation score decides it; a level
 * score falls back to extra_time_score (decisive ET play settles it without
 * penalties), then penalty_shootout if ET was ALSO level. A genuine draw
 * (group stage only) has neither, so both sides correctly come back false.
 *
 * Single source of truth used by the hub's Recent Results W-badge and the
 * knockout bracket's W-badge, so both features can never disagree on a
 * result — see backend/CLAUDE.md's "Known gotchas" for why this priority
 * order matters (this exact gap caused three separate bugs before being
 * unified here).
 */
export function matchResult(m: {
  home_score?: number | null;
  away_score?: number | null;
  extra_time_score?: { home: number; away: number } | null;
  penalty_shootout?: { home: number; away: number } | null;
}): { homeWin: boolean; awayWin: boolean } {
  const hs = m.home_score ?? 0;
  const as = m.away_score ?? 0;
  if (hs !== as) return { homeWin: hs > as, awayWin: as > hs };
  const et = m.extra_time_score;
  if (et && et.home !== et.away) return { homeWin: et.home > et.away, awayWin: et.away > et.home };
  const pens = m.penalty_shootout;
  if (pens) return { homeWin: pens.home > pens.away, awayWin: pens.away > pens.home };
  return { homeWin: false, awayWin: false };
}
