/**
 * The bounds and pool minimum behind every percentile surface.
 *
 * These used to be three separate decisions and they disagreed. The radar
 * gated at 900 in the compare page, the grade leaderboards gated at 900 in
 * grades.ts, the key-numbers percentile hairlines gated at whatever
 * mv_player_radar happened to bake in (270), and a player's own Flickstat
 * Grade gated at nothing at all. Same player, same page, three answers to
 * "do you have enough minutes" — which is how Gakpo showed a grade after
 * three appearances while Vinicius showed none after four.
 *
 * THE FLOOR IS NOT A CONSTANT, so it is not exported from here. It is half
 * the leading player's minutes in that competition-season, clamped to the two
 * bounds below, and it therefore changes as a season is played. Read it with
 * getPercentileFloor() from lib/queries/percentiles.ts; the SQL function
 * percentile_minutes_floor() (migration 0115) is the source of truth.
 *
 * Why it moves. A flat 900 is right for a finished season and useless for one
 * four games old: nothing clears it, so every profile sits empty until about
 * GW10. Dropping it to a lower fixed number does not work either — when the
 * most any player had played was 360 minutes, a "temporary" 450 floor
 * qualified nobody at all, and 300 would have needed a second migration
 * later that somebody has to remember. A floor expressed as a share of the
 * football actually played needs neither.
 *
 * The two bounds it clamps to:
 *
 * PERCENTILE_MINUTES_MIN (180) — two full matches. Below this a per-90 rate
 * is noise wearing a percentile's clothes: half the leader's minutes on
 * matchday one would be 45.
 *
 * PERCENTILE_MINUTES_CAP (900) — ten full matches, and the bar for any
 * completed season. Percentiles are per-90 rates, so a short sample posts an
 * inflated one: on an old 270 floor the "best forward in the Premier League"
 * came out as a 309-minute substitute, ahead of Saka and Salah.
 *
 * MIN_PERCENTILE_POOL is the other half, and early in a season it is the
 * binding constraint rather than the floor. A percentile is a rank inside a
 * population, and a rank out of four renders identically to a rank out of
 * four hundred — Mbappe's "unlocked" percentiles were once his standing among
 * four qualifying strikers. Below this the number is withheld rather than
 * captioned, because the figure itself is the misleading part.
 *
 * One consequence worth knowing: a league has twenty clubs and therefore
 * roughly twenty first-choice goalkeepers, so the goalkeeper pool sits near
 * this line for much of a season by construction (18 in the EPL and 19 in La
 * Liga today, 24 across a completed season once backups accumulate minutes).
 * Goalkeeper percentiles appearing later than outfield ones is expected, not
 * a fault.
 */

/** Absolute lower bound on the floor — two full matches. */
export const PERCENTILE_MINUTES_MIN = 180;

/** Upper bound on the floor — ten full matches, the completed-season bar. */
export const PERCENTILE_MINUTES_CAP = 900;

/** Peers needed in a (competition, season, pool) before a rank is shown. */
export const MIN_PERCENTILE_POOL = 20;
