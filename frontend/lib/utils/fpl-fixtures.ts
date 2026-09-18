/**
 * Turning fixture-ticker rows into the run a pill strip draws.
 *
 * LIFTED OUT OF lib/queries/fpl-team.ts, unchanged in behaviour. The squad
 * pitch and the compare band need the IDENTICAL grouping — blanks and doubles
 * are subtle enough that a second implementation would drift — and the compare
 * band has no manager, so it cannot reach a module built around one.
 *
 * Every parameter here is a primitive or a minimal structural type, never a
 * query type, so this module cannot drag `lib/queries/*` into a client bundle.
 * That is the same contract `lib/utils/fpl-stats.ts` states for itself.
 */

/** A fixture as the card's pill renders it. */
export interface FplPillFixture {
  eventId: number;
  /** Null for a BLANK gameweek — the club has no fixture that week. Render an
   *  explicit dash: an omitted cell reads as a loading bug. */
  opponentShort: string | null;
  /**
   * The opponent's stable FPL club code, for reaching that club's own numbers.
   * Null alongside a blank, like every other field here. `FplFixturePill` never
   * reads it; the compare band's position-flipped fixture lens does.
   */
  opponentCode: number | null;
  isHome: boolean | null;
  /** FPL's own 1–5. Lower is easier. Null alongside a blank. */
  difficulty: number | null;
  finished: boolean;
  /**
   * ISO kickoff. Null for a blank gameweek, and also for a real fixture FPL
   * has not scheduled yet — an unscheduled cup-affected weekend carries a
   * fixture with no time. Both mean "cannot have started", which is why
   * `hasKickedOff` treats null as not-started rather than as unknown.
   */
  kickoffTime: string | null;
}

/** The ticker fields this module reads. Structural on purpose — see above. */
export interface FplTickerRow {
  fpl_team_code: number;
  event_id: number;
  opponent_short: string | null;
  opponent_code: number | null;
  is_home: boolean | null;
  difficulty: number | null;
  finished: boolean;
  kickoff_time: string | null;
}

export function groupFixturesByClub(
  ticker: FplTickerRow[],
): Map<number, FplPillFixture[]> {
  const byClub = new Map<number, FplPillFixture[]>();
  for (const f of ticker) {
    const list = byClub.get(f.fpl_team_code) ?? [];
    list.push({
      eventId: f.event_id,
      opponentShort: f.opponent_short,
      opponentCode: f.opponent_code,
      isHome: f.is_home,
      difficulty: f.difficulty,
      finished: f.finished,
      kickoffTime: f.kickoff_time,
    });
    byClub.set(f.fpl_team_code, list);
  }
  return byClub;
}

/**
 * One club's run over `events`, with a synthesised blank for any gameweek it
 * has no fixture in — a DOUBLE gameweek keeps both of its fixtures, so the
 * returned run can be longer than `events`.
 */
export function fixturesForClub(
  byClub: Map<number, FplPillFixture[]>,
  teamCode: number,
  events: number[],
): FplPillFixture[] {
  const rows = byClub.get(teamCode) ?? [];
  return events.flatMap((eventId) => {
    const matching = rows.filter((r) => r.eventId === eventId);
    if (matching.length > 0) return matching;
    return [
      {
        eventId,
        opponentShort: null,
        opponentCode: null,
        isHome: null,
        difficulty: null,
        finished: false,
        kickoffTime: null,
      },
    ];
  });
}
