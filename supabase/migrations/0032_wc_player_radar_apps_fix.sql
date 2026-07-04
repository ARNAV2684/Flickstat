-- 0032_wc_player_radar_apps_fix.sql
-- ─────────────────────────────────────────────────────────────────────────────
-- World Cup 2026 — fix `apps` over-counting unused-substitute rows.
-- Supersedes the materialized view from 0030 (shrinkage logic unchanged).
--
-- BUG: `apps` was `count(*)` over every wc_raw_bsd_player_stats row for a
-- player, but BSD emits a stats row for every squad member LISTED for a
-- match, including players who never left the bench (minutes_played = 0).
-- A player with one real cameo + one unused-bench match showed "2 matches"
-- instead of 1 (found on Neymar: 14 min at Scotland + a 0-min bench row at
-- Brazil-Japan → apps=2, should be 1). Same bug as the identical `rows.length`
-- count in frontend/lib/queries/wc/player-analysis.ts's
-- getWcPlayerTournamentStats (fixed alongside this migration).
--
-- FIX: count only rows where minutes_played > 0. Everything else in this
-- migration is byte-identical to 0030 — only the `apps` line in the `bsd` CTE
-- changed.
-- ─────────────────────────────────────────────────────────────────────────────

DROP MATERIALIZED VIEW IF EXISTS mv_wc_player_radar CASCADE;

CREATE MATERIALIZED VIEW mv_wc_player_radar AS
WITH bsd AS (
  SELECT x.lens_wc_player_id            AS pid,
         sum(s.minutes_played)          AS minutes,
         count(*) FILTER (WHERE s.minutes_played > 0) AS apps,
         sum(s.goals)                   AS goals,
         sum(s.goal_assist)             AS assists,
         sum(s.expected_goals)          AS npxg,
         sum(s.expected_assists)        AS xa,
         sum(s.key_pass)                AS key_passes,
         sum(s.total_shots)             AS shots,
         sum(s.total_pass)              AS passes,
         sum(s.accurate_pass)           AS accurate_passes,
         sum(s.total_tackle)            AS tackles,
         sum(s.interception)            AS interceptions,
         sum(s.saves)                   AS saves
  FROM wc_raw_bsd_player_stats s
  JOIN wc_player_external_ids x
    ON x.provider = 'bsd' AND x.external_id = s.bsd_player_id::text
  GROUP BY x.lens_wc_player_id
),
ws AS (
  SELECT x.lens_wc_player_id AS pid,
    count(*) FILTER (WHERE e.event_type = 'Pass' AND e.is_progressive)              AS prog_passes,
    count(*) FILTER (WHERE e.event_type = 'BallRecovery')                           AS recoveries,
    count(*) FILTER (WHERE e.event_type = 'TakeOn'  AND e.outcome = 'Successful')   AS take_ons,
    count(*) FILTER (WHERE e.event_type = 'Aerial'  AND e.outcome = 'Successful')   AS aerials,
    count(*) FILTER (WHERE e.event_type = 'Clearance')                              AS clearances,
    count(*) FILTER (WHERE e.event_type = 'KeeperSweeper')                          AS sweeper,
    count(*) FILTER (WHERE e.event_type = 'Claim')                                  AS claims
  FROM wc_raw_whoscored_events_players e
  JOIN wc_player_external_ids x
    ON x.provider = 'whoscored' AND x.external_id = e.player_id_ws
  GROUP BY x.lens_wc_player_id
),
base AS (
  SELECT
    b.pid AS lens_wc_player_id,
    CASE
      WHEN lower(p.position) ~ 'goalkeeper'              THEN 'Goalkeeper'
      WHEN lower(p.position) ~ '(forward|winger|striker)' THEN 'Forward'
      WHEN lower(p.position) ~ '(back|defender)'         THEN 'Defender'
      WHEN lower(p.position) ~ 'midfield'                THEN 'Midfielder'
      ELSE 'Midfielder'
    END AS pos_cat,
    b.minutes::int AS minutes,
    b.apps::int    AS apps,
    b.goals::int                       AS goals,
    b.assists::int                     AS assists,
    b.npxg                             AS npxg,
    b.xa                               AS xa,
    b.key_passes::int                  AS key_passes,
    b.shots::int                       AS shots,
    b.passes::int                      AS passes,
    b.accurate_passes::int             AS accurate_passes,
    b.tackles::int                     AS tackles,
    b.interceptions::int               AS interceptions,
    b.saves::int                       AS saves,
    COALESCE(w.prog_passes, 0)::int    AS prog_passes,
    COALESCE(w.recoveries, 0)::int     AS recoveries,
    COALESCE(w.take_ons, 0)::int       AS take_ons,
    COALESCE(w.aerials, 0)::int        AS aerials,
    COALESCE(w.clearances, 0)::int     AS clearances,
    COALESCE(w.sweeper, 0)::int        AS sweeper,
    COALESCE(w.claims, 0)::int         AS claims
  FROM bsd b
  JOIN wc_players p ON p.lens_wc_player_id = b.pid
  LEFT JOIN ws w   ON w.pid = b.pid
  WHERE b.minutes >= 90
),
p90 AS (
  SELECT base.*,
    goals::numeric        * 90.0 / minutes AS goals_p90,
    assists::numeric      * 90.0 / minutes AS assists_p90,
    npxg                  * 90.0 / minutes AS npxg_p90,
    xa                    * 90.0 / minutes AS xa_p90,
    key_passes::numeric   * 90.0 / minutes AS key_passes_p90,
    shots::numeric        * 90.0 / minutes AS shots_p90,
    passes::numeric       * 90.0 / minutes AS passes_p90,
    prog_passes::numeric  * 90.0 / minutes AS prog_passes_p90,
    tackles::numeric      * 90.0 / minutes AS tackles_p90,
    interceptions::numeric* 90.0 / minutes AS interceptions_p90,
    recoveries::numeric   * 90.0 / minutes AS recoveries_p90,
    take_ons::numeric     * 90.0 / minutes AS take_ons_p90,
    aerials::numeric      * 90.0 / minutes AS aerials_p90,
    clearances::numeric   * 90.0 / minutes AS clearances_p90,
    saves::numeric        * 90.0 / minutes AS saves_p90,
    sweeper::numeric      * 90.0 / minutes AS sweeper_p90,
    claims::numeric       * 90.0 / minutes AS claims_p90,
    -- pass accuracy is a RATE (not per-90): completed / attempted
    CASE WHEN passes > 0 THEN accurate_passes::numeric / passes * 100 ELSE 0 END AS pass_accuracy
  FROM base
),
priors AS (
  -- Position-pool mean rate for every stat — the shrinkage target ("what a
  -- typical player at this position produces"), recomputed on every refresh.
  SELECT pos_cat,
    avg(goals_p90)         AS prior_goals_p90,
    avg(assists_p90)       AS prior_assists_p90,
    avg(npxg_p90)          AS prior_npxg_p90,
    avg(xa_p90)            AS prior_xa_p90,
    avg(key_passes_p90)    AS prior_key_passes_p90,
    avg(shots_p90)         AS prior_shots_p90,
    avg(passes_p90)        AS prior_passes_p90,
    avg(prog_passes_p90)   AS prior_prog_passes_p90,
    avg(tackles_p90)       AS prior_tackles_p90,
    avg(interceptions_p90) AS prior_interceptions_p90,
    avg(recoveries_p90)    AS prior_recoveries_p90,
    avg(take_ons_p90)      AS prior_take_ons_p90,
    avg(aerials_p90)       AS prior_aerials_p90,
    avg(clearances_p90)    AS prior_clearances_p90,
    avg(saves_p90)         AS prior_saves_p90,
    avg(sweeper_p90)       AS prior_sweeper_p90,
    avg(claims_p90)        AS prior_claims_p90,
    avg(pass_accuracy)     AS prior_pass_accuracy
  FROM p90
  GROUP BY pos_cat
),
shrunk AS (
  SELECT
    p90.*,
    (goals_p90         * minutes + pr.prior_goals_p90         * 270) / (minutes + 270) AS goals_p90_r,
    (assists_p90       * minutes + pr.prior_assists_p90       * 270) / (minutes + 270) AS assists_p90_r,
    (npxg_p90          * minutes + pr.prior_npxg_p90          * 270) / (minutes + 270) AS npxg_p90_r,
    (xa_p90            * minutes + pr.prior_xa_p90            * 270) / (minutes + 270) AS xa_p90_r,
    (key_passes_p90    * minutes + pr.prior_key_passes_p90    * 270) / (minutes + 270) AS key_passes_p90_r,
    (shots_p90         * minutes + pr.prior_shots_p90         * 270) / (minutes + 270) AS shots_p90_r,
    (passes_p90        * minutes + pr.prior_passes_p90        * 270) / (minutes + 270) AS passes_p90_r,
    (prog_passes_p90   * minutes + pr.prior_prog_passes_p90   * 270) / (minutes + 270) AS prog_passes_p90_r,
    (tackles_p90       * minutes + pr.prior_tackles_p90       * 270) / (minutes + 270) AS tackles_p90_r,
    (interceptions_p90 * minutes + pr.prior_interceptions_p90 * 270) / (minutes + 270) AS interceptions_p90_r,
    (recoveries_p90    * minutes + pr.prior_recoveries_p90    * 270) / (minutes + 270) AS recoveries_p90_r,
    (take_ons_p90      * minutes + pr.prior_take_ons_p90      * 270) / (minutes + 270) AS take_ons_p90_r,
    (aerials_p90       * minutes + pr.prior_aerials_p90       * 270) / (minutes + 270) AS aerials_p90_r,
    (clearances_p90    * minutes + pr.prior_clearances_p90    * 270) / (minutes + 270) AS clearances_p90_r,
    (saves_p90         * minutes + pr.prior_saves_p90         * 270) / (minutes + 270) AS saves_p90_r,
    (sweeper_p90       * minutes + pr.prior_sweeper_p90       * 270) / (minutes + 270) AS sweeper_p90_r,
    (claims_p90        * minutes + pr.prior_claims_p90        * 270) / (minutes + 270) AS claims_p90_r,
    CASE WHEN passes > 0
      THEN (pass_accuracy * passes + pr.prior_pass_accuracy * 60) / (passes + 60)
      ELSE pr.prior_pass_accuracy
    END AS pass_accuracy_r
  FROM p90
  JOIN priors pr ON pr.pos_cat = p90.pos_cat
)
SELECT
  lens_wc_player_id,
  pos_cat,
  minutes,
  apps,
  goals, assists, npxg, xa, key_passes, shots, passes, accurate_passes, prog_passes,
  tackles, interceptions, recoveries, take_ons, aerials, clearances,
  saves, sweeper, claims,
  round(pass_accuracy, 1) AS pass_accuracy,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY goals_p90_r)        * 100)::numeric, 1) END AS full_pct_goals,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY assists_p90_r)      * 100)::numeric, 1) END AS full_pct_assists,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY key_passes_p90_r)   * 100)::numeric, 1) END AS full_pct_key_passes,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY prog_passes_p90_r)  * 100)::numeric, 1) END AS full_pct_prog_passes,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY shots_p90_r)        * 100)::numeric, 1) END AS full_pct_shots,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY tackles_p90_r)      * 100)::numeric, 1) END AS full_pct_tackles,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY interceptions_p90_r)* 100)::numeric, 1) END AS full_pct_interceptions,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY recoveries_p90_r)   * 100)::numeric, 1) END AS full_pct_recoveries,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY goals_p90_r)         * 100)::numeric, 1) AS pos_pct_goals,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY npxg_p90_r)          * 100)::numeric, 1) AS pos_pct_npxg,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY assists_p90_r)       * 100)::numeric, 1) AS pos_pct_assists,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY xa_p90_r)            * 100)::numeric, 1) AS pos_pct_xa,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY key_passes_p90_r)    * 100)::numeric, 1) AS pos_pct_key_passes,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY shots_p90_r)         * 100)::numeric, 1) AS pos_pct_shots,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY take_ons_p90_r)      * 100)::numeric, 1) AS pos_pct_take_ons,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY passes_p90_r)        * 100)::numeric, 1) AS pos_pct_passes,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY pass_accuracy_r)     * 100)::numeric, 1) AS pos_pct_pass_accuracy,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY prog_passes_p90_r)   * 100)::numeric, 1) AS pos_pct_prog_passes,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY tackles_p90_r)       * 100)::numeric, 1) AS pos_pct_tackles,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY aerials_p90_r)       * 100)::numeric, 1) AS pos_pct_aerials,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY clearances_p90_r)    * 100)::numeric, 1) AS pos_pct_clearances,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY interceptions_p90_r) * 100)::numeric, 1) AS pos_pct_interceptions,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY recoveries_p90_r)    * 100)::numeric, 1) AS pos_pct_recoveries,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY saves_p90_r)         * 100)::numeric, 1) AS pos_pct_saves,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY sweeper_p90_r)       * 100)::numeric, 1) AS pos_pct_sweeper,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY claims_p90_r)        * 100)::numeric, 1) AS pos_pct_claims
FROM shrunk;

CREATE UNIQUE INDEX mv_wc_player_radar_pk ON mv_wc_player_radar (lens_wc_player_id);

-- Unchanged from 0030 (output column set is identical) — recreated because
-- DROP MATERIALIZED VIEW ... CASCADE only wipes hard relation dependents
-- (indexes/grants on the MV itself), but we keep this in lockstep for clarity.
CREATE OR REPLACE FUNCTION get_wc_player_radar(p_lens_wc_player_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER AS $$
DECLARE
  v_row            mv_wc_player_radar%ROWTYPE;
  v_outfield_count bigint;
  v_peer_count     bigint;
BEGIN
  SELECT * INTO v_row FROM mv_wc_player_radar WHERE lens_wc_player_id = p_lens_wc_player_id;
  IF v_row.lens_wc_player_id IS NULL THEN
    RETURN '{}'::jsonb;
  END IF;
  SELECT count(*) INTO v_outfield_count FROM mv_wc_player_radar WHERE pos_cat <> 'Goalkeeper';
  SELECT count(*) INTO v_peer_count     FROM mv_wc_player_radar WHERE pos_cat = v_row.pos_cat;
  RETURN jsonb_build_object(
    'position_category', v_row.pos_cat,
    'outfield_count',    v_outfield_count,
    'peer_count',        v_peer_count,
    'minutes',           v_row.minutes,
    'apps',              v_row.apps,
    'full', jsonb_build_object(
      'goals',         COALESCE(v_row.full_pct_goals, 0),
      'assists',       COALESCE(v_row.full_pct_assists, 0),
      'key_passes',    COALESCE(v_row.full_pct_key_passes, 0),
      'prog_passes',   COALESCE(v_row.full_pct_prog_passes, 0),
      'shots',         COALESCE(v_row.full_pct_shots, 0),
      'tackles',       COALESCE(v_row.full_pct_tackles, 0),
      'interceptions', COALESCE(v_row.full_pct_interceptions, 0),
      'recoveries',    COALESCE(v_row.full_pct_recoveries, 0)
    ),
    'percentiles', jsonb_build_object(
      'goals',         v_row.pos_pct_goals,
      'npxg',          v_row.pos_pct_npxg,
      'assists',       v_row.pos_pct_assists,
      'xa',            v_row.pos_pct_xa,
      'key_passes',    v_row.pos_pct_key_passes,
      'xg_chain',      NULL,
      'xg_buildup',    NULL,
      'shots',         v_row.pos_pct_shots,
      'take_ons',      v_row.pos_pct_take_ons,
      'passes',        v_row.pos_pct_passes,
      'pass_accuracy', v_row.pos_pct_pass_accuracy,
      'prog_passes',   v_row.pos_pct_prog_passes,
      'tackles',       v_row.pos_pct_tackles,
      'aerials',       v_row.pos_pct_aerials,
      'clearances',    v_row.pos_pct_clearances,
      'interceptions', v_row.pos_pct_interceptions,
      'recoveries',    v_row.pos_pct_recoveries,
      'saves',         v_row.pos_pct_saves,
      'sweeper',       v_row.pos_pct_sweeper,
      'claims',        v_row.pos_pct_claims
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION get_wc_player_radar(uuid) TO anon, authenticated;

-- DROP ... CASCADE wipes the MV's own grants (0027) — reissue.
GRANT SELECT ON mv_wc_player_radar TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
