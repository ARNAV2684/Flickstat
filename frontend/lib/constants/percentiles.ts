/**
 * The one minutes floor and pool minimum behind every percentile surface.
 *
 * These used to be three separate decisions and they disagreed. The radar
 * gated at 900 in the compare page, the grade leaderboards gated at 900 in
 * grades.ts, the key-numbers percentile hairlines gated at whatever
 * mv_player_radar happened to bake in (270), and a player's own Flickstat
 * Grade gated at nothing at all. Same player, same page, three answers to
 * "do you have enough minutes" — which is how Gakpo showed a grade after
 * three appearances while Vinicius showed none after four.
 *
 * The floor now lives in ONE place that actually decides anything:
 * mv_player_radar's WHERE clause (migration 0113). Nothing below it reaches
 * the view, so nothing downstream can disagree. These constants are the
 * frontend's copy of that number and exist for COPY AND CAPTIONS — telling
 * the reader why a section is empty — not as a second gate. Keep them in
 * sync with 0113 if the floor ever moves; the SQL is the source of truth.
 *
 * Why 900: percentiles are per-90 rates, so a short sample posts an inflated
 * rate off a handful of appearances. On the old 270 floor the "best forward
 * in the Premier League" came out as a 309-minute substitute, ahead of Saka
 * and Salah. Ten full matches is where a rate starts meaning something.
 *
 * Why a pool minimum as well: a percentile is a rank inside a population, and
 * a rank out of four renders identically to a rank out of four hundred. Early
 * in 2026/27 Mbappe's "unlocked" percentiles were his standing among four
 * qualifying strikers. Below MIN_PERCENTILE_POOL the number is withheld
 * rather than captioned, because the figure itself is the misleading part.
 * Twenty is comfortably clear of every real role pool — the smallest in a
 * completed season is goalkeepers at 24.
 */

/** Minutes a player needs before any percentile is computed for them. */
export const MIN_PERCENTILE_MINUTES = 900;

/** Peers needed in a (competition, season, role) pool before a rank is shown. */
export const MIN_PERCENTILE_POOL = 20;

/** MIN_PERCENTILE_MINUTES expressed in full matches, for reader-facing copy. */
export const MIN_PERCENTILE_MATCHES = MIN_PERCENTILE_MINUTES / 90;
