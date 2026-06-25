-- 0025_wc_player_radar.sql
-- ─────────────────────────────────────────────────────────────────────────────
-- World Cup 2026 — player radar engine (Sprint 1 of the player-viz work).
--
-- Mirrors the EPL `mv_player_radar` + `get_player_radar()` pair, but sourced from
-- the WC raw layer and scoped to THIS tournament only (fair, same-competition
-- comparison). One materialized view is the shared engine: the per-player radar
-- RPC reads one row; later the "Flickstat Grades" leaderboards rank across it.
--
-- Data sources (per player, aggregated over the tournament):
--   • wc_raw_bsd_player_stats  (via wc_player_external_ids provider='bsd')
--       minutes, goals, assists, xG, xA, key passes, shots, passes, tackles,
--       interceptions, saves   — BSD's clean per-match aggregates.
--   • wc_raw_whoscored_events_players (via provider='whoscored')
--       prog passes, recoveries, take-ons, aerials, clearances, sweeper, claims
--       — the event-derived metrics BSD does not expose.
--
-- We carry BOTH raw tournament totals (for "overall" leaderboards) AND per-90
-- percentiles (for the radar shape + aspect scores). xg_chain / xg_buildup are
-- Understat-modelled metrics WC has no source for → emitted as NULL by the RPC.
--
-- Minutes floor = 90 (one full match). Keeps the forward pool healthy while the
-- group stage is mid-flight; raise toward 135/180 as minutes accrue.
-- ─────────────────────────────────────────────────────────────────────────────

DROP MATERIALIZED VIEW IF EXISTS mv_wc_player_radar CASCADE;

CREATE MATERIALIZED VIEW mv_wc_player_radar AS
WITH bsd AS (
  SELECT x.lens_wc_player_id            AS pid,
         sum(s.minutes_played)          AS minutes,
         count(*)                       AS apps,
         sum(s.goals)                   AS goals,
         sum(s.goal_assist)             AS assists,
         sum(s.expected_goals)          AS npxg,   -- BSD xG (incl. pens) as npxG proxy
         sum(s.expected_assists)        AS xa,
         sum(s.key_pass)                AS key_passes,
         sum(s.total_shots)             AS shots,
         sum(s.total_pass)              AS passes,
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
    -- raw tournament totals (for "overall" leaderboards)
    b.goals::int                       AS goals,
    b.assists::int                     AS assists,
    b.npxg                             AS npxg,
    b.xa                               AS xa,
    b.key_passes::int                  AS key_passes,
    b.shots::int                       AS shots,
    b.passes::int                      AS passes,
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
    claims::numeric       * 90.0 / minutes AS claims_p90
  FROM base
)
SELECT
  lens_wc_player_id,
  pos_cat,
  minutes,
  apps,
  -- raw totals
  goals, assists, npxg, xa, key_passes, shots, passes, prog_passes,
  tackles, interceptions, recoveries, take_ons, aerials, clearances,
  saves, sweeper, claims,

  -- ── "Full" percentiles: vs ALL outfield players (GK excluded) ──
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY goals_p90)        * 100)::numeric, 1) END AS full_pct_goals,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY assists_p90)      * 100)::numeric, 1) END AS full_pct_assists,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY key_passes_p90)   * 100)::numeric, 1) END AS full_pct_key_passes,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY prog_passes_p90)  * 100)::numeric, 1) END AS full_pct_prog_passes,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY shots_p90)        * 100)::numeric, 1) END AS full_pct_shots,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY tackles_p90)      * 100)::numeric, 1) END AS full_pct_tackles,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY interceptions_p90)* 100)::numeric, 1) END AS full_pct_interceptions,
  CASE WHEN pos_cat <> 'Goalkeeper' THEN round((percent_rank() OVER (PARTITION BY (pos_cat <> 'Goalkeeper') ORDER BY recoveries_p90)   * 100)::numeric, 1) END AS full_pct_recoveries,

  -- ── Position-peer percentiles (used by Offense/Defense profiles + GK Full) ──
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY goals_p90)         * 100)::numeric, 1) AS pos_pct_goals,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY npxg_p90)          * 100)::numeric, 1) AS pos_pct_npxg,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY assists_p90)       * 100)::numeric, 1) AS pos_pct_assists,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY xa_p90)            * 100)::numeric, 1) AS pos_pct_xa,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY key_passes_p90)    * 100)::numeric, 1) AS pos_pct_key_passes,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY shots_p90)         * 100)::numeric, 1) AS pos_pct_shots,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY take_ons_p90)      * 100)::numeric, 1) AS pos_pct_take_ons,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY passes_p90)        * 100)::numeric, 1) AS pos_pct_passes,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY prog_passes_p90)   * 100)::numeric, 1) AS pos_pct_prog_passes,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY tackles_p90)       * 100)::numeric, 1) AS pos_pct_tackles,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY aerials_p90)       * 100)::numeric, 1) AS pos_pct_aerials,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY clearances_p90)    * 100)::numeric, 1) AS pos_pct_clearances,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY interceptions_p90) * 100)::numeric, 1) AS pos_pct_interceptions,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY recoveries_p90)    * 100)::numeric, 1) AS pos_pct_recoveries,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY saves_p90)         * 100)::numeric, 1) AS pos_pct_saves,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY sweeper_p90)       * 100)::numeric, 1) AS pos_pct_sweeper,
  round((percent_rank() OVER (PARTITION BY pos_cat ORDER BY claims_p90)        * 100)::numeric, 1) AS pos_pct_claims
FROM p90;

-- Unique index → enables REFRESH MATERIALIZED VIEW CONCURRENTLY.
CREATE UNIQUE INDEX mv_wc_player_radar_pk ON mv_wc_player_radar (lens_wc_player_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Refresh function — called by the WC live pipeline after each scrape cycle.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION refresh_wc_player_radar()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_wc_player_radar;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Per-player radar RPC — returns the same JSON shape as the EPL get_player_radar
-- so the existing radar components (`components/player/radar-chart.tsx`,
-- `components/compare/compare-radar.tsx`) consume it unchanged.
--   • full        → 8 universal axes, percentile vs all outfield (NULL for GK)
--   • percentiles → position-peer percentiles (Offense/Defense + GK Full)
--   • xg_chain / xg_buildup → NULL (no WC source; component plots 0)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION get_wc_player_radar(p_lens_wc_player_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $$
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

-- Public-read (anon AND authenticated — signed-in users must not get zero rows).
GRANT EXECUTE ON FUNCTION get_wc_player_radar(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION refresh_wc_player_radar()  TO service_role;
