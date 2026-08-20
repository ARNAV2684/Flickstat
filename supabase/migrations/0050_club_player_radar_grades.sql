-- Sprint 2 / 2 — rebuild mv_player_radar so Flickstat Grades work for club
-- football, across competitions, and from the opening weeks of a season.
--
-- Grades were built for the World Cup only. The engine itself
-- (lib/utils/wc/grades.ts) is pure TypeScript over a percentile map, so
-- nothing about it is tournament-specific — it just needs a percentile
-- source. mv_player_radar is that source for club football, and it needed
-- four fixes first.
--
-- 1. pass_accuracy WAS ALREADY COMPUTED AND THROWN AWAY
--    The `merged` CTE calculated it and the final SELECT never included
--    it, so there was no pos_pct_pass_accuracy. Grades' Distribution
--    aspect weights pass_accuracy at 0.5 — its single heaviest input — so
--    without it weightedAvg silently renormalised around passes and
--    prog_passes and quietly produced a different number than intended.
--
-- 2. THE 900-MINUTE FLOOR MAKES A NEW SEASON INVISIBLE
--    900 minutes is ten full matches. A grades-driven page would show
--    nothing from August until roughly November, every season. The floor
--    drops to 270 (three matches) and small samples are handled honestly
--    instead — see (3).
--
-- 3. SHRINKAGE, SO EARLY-SEASON NUMBERS AREN'T NONSENSE
--    A striker who scores once in his only 90 minutes is not the best
--    finisher in the league. Each per-90 is pulled toward its positional
--    mean with a weight of 270 minutes, so a player needs sustained
--    minutes to sit at an extreme. Same approach the WC radar adopted in
--    migration 0030, for the same reason.
--
-- 4. A FIFTH COPY OF POSITION BUCKETING
--    This view carried its own regex — different keyword ORDER from the
--    other four, and the same silent `ELSE 'Midfielder'` that was grading
--    a goalkeeper as a midfielder before Sprint 0. It now calls
--    normalize_position_bucket(), the single source of truth, and players
--    it can't classify are excluded rather than dumped into midfield.
--
-- TWO PERCENTILE SCOPES
--
-- pos_pct_*  — within (competition, season, position). "94th percentile
--              among Premier League midfielders." Correct for context.
-- euro_pct_* — within (season, position) across every covered competition.
--              Comparable ACROSS leagues, because it is one pool rather
--              than five different scales that merely look alike.
--
-- Cross-league Grades must use the euro_ scope. A 90 built from
-- within-league percentiles means "top 10% of YOUR league", so ranking a
-- Ligue 1 player's 90 against a Premier League player's 90 silently treats
-- the two leagues as equivalent. Neither scope adjusts for facing weaker
-- opposition — that needs a league-strength coefficient we deliberately
-- don't have the data to derive yet.

drop materialized view if exists public.mv_player_radar cascade;

create materialized view public.mv_player_radar as
with all_players as (
  select
    p.lens_player_id,
    us.competition_code,
    us.season_start_year,
    us.minutes_us as minutes,
    -- Single source of truth (migration 0048). Returns null on input it
    -- can't classify; those players are filtered out below rather than
    -- silently bucketed as midfielders.
    public.normalize_position_bucket(coalesce(p."position", ws.positions_ws)) as pos_cat,
    case when us.minutes_us > 0 then us.goals_us::numeric      * 90.0 / us.minutes_us else 0 end as goals_p90,
    case when us.minutes_us > 0 then us.assists_us::numeric    * 90.0 / us.minutes_us else 0 end as assists_p90,
    case when us.minutes_us > 0 then us.npxg_us::numeric       * 90.0 / us.minutes_us else 0 end as npxg_p90,
    case when us.minutes_us > 0 then us.xa_us::numeric         * 90.0 / us.minutes_us else 0 end as xa_p90,
    case when us.minutes_us > 0 then us.key_passes_us::numeric * 90.0 / us.minutes_us else 0 end as key_passes_p90,
    case when us.minutes_us > 0 then us.xg_chain_us::numeric   * 90.0 / us.minutes_us else 0 end as xg_chain_p90,
    case when us.minutes_us > 0 then us.xg_buildup_us::numeric * 90.0 / us.minutes_us else 0 end as xg_buildup_p90
  from players p
  join player_external_ids eid_us
    on eid_us.lens_player_id = p.lens_player_id and eid_us.provider = 'understat'
  join raw_understat_player_profiles us
    on us.player_id_us = eid_us.external_id
  left join player_external_ids eid_ws
    on eid_ws.lens_player_id = p.lens_player_id and eid_ws.provider = 'whoscored'
  left join raw_whoscored_player_profiles ws
    on ws.player_id_ws = eid_ws.external_id
   and ws.competition_code = us.competition_code
   and ws.season_start_year = us.season_start_year
  where us.minutes_us >= 270
    and p.deleted_at is null
    and public.normalize_position_bucket(coalesce(p."position", ws.positions_ws)) is not null
),
-- Event counts are now scoped to the same competition-season as the
-- profile row. Previously they summed a player's ENTIRE event history,
-- so with two seasons loaded a player's tackles would have been counted
-- across both and divided by one season's minutes.
event_counts as (
  select
    eid.lens_player_id,
    e.competition_code,
    e.season_start_year,
    count(*) filter (where e.event_type = 'Pass')                                   as total_passes,
    count(*) filter (where e.event_type = 'Pass' and e.outcome = 'Successful')       as successful_passes,
    count(*) filter (where e.event_type = 'Pass' and e.is_progressive)               as progressive_passes,
    count(*) filter (where e.event_type = 'Tackle')                                  as total_tackles,
    count(*) filter (where e.event_type = 'Aerial')                                  as total_aerials,
    count(*) filter (where e.event_type = 'Clearance')                               as clearances,
    count(*) filter (where e.event_type = 'Interception')                            as interceptions,
    count(*) filter (where e.event_type = 'BallRecovery')                            as ball_recoveries,
    count(*) filter (where e.event_type = 'TakeOn')                                  as total_take_ons,
    count(*) filter (where e.event_type in ('MissedShots','SavedShot','ShotOnPost','Goal')) as total_shots,
    count(*) filter (where e.event_type = 'Save')                                    as saves,
    count(*) filter (where e.event_type = 'KeeperSweeper')                           as keeper_sweeper,
    count(*) filter (where e.event_type = 'Claim')                                   as claims
  from raw_whoscored_events_players e
  join player_external_ids eid
    on eid.provider = 'whoscored' and eid.external_id = e.player_id_ws
  group by eid.lens_player_id, e.competition_code, e.season_start_year
),
merged as (
  select
    ap.lens_player_id, ap.competition_code, ap.season_start_year,
    ap.minutes, ap.pos_cat,
    ap.goals_p90, ap.assists_p90, ap.npxg_p90, ap.xa_p90,
    ap.key_passes_p90, ap.xg_chain_p90, ap.xg_buildup_p90,
    coalesce(ec.total_passes,0)::numeric       * 90.0 / ap.minutes as passes_p90,
    case when coalesce(ec.total_passes,0) > 0
      then coalesce(ec.successful_passes,0)::numeric / ec.total_passes * 100 else 0 end as pass_accuracy,
    coalesce(ec.progressive_passes,0)::numeric * 90.0 / ap.minutes as prog_passes_p90,
    coalesce(ec.total_tackles,0)::numeric      * 90.0 / ap.minutes as tackles_p90,
    coalesce(ec.total_aerials,0)::numeric      * 90.0 / ap.minutes as aerials_p90,
    coalesce(ec.clearances,0)::numeric         * 90.0 / ap.minutes as clearances_p90,
    coalesce(ec.interceptions,0)::numeric      * 90.0 / ap.minutes as interceptions_p90,
    coalesce(ec.ball_recoveries,0)::numeric    * 90.0 / ap.minutes as recoveries_p90,
    coalesce(ec.total_take_ons,0)::numeric     * 90.0 / ap.minutes as take_ons_p90,
    coalesce(ec.total_shots,0)::numeric        * 90.0 / ap.minutes as shots_p90,
    coalesce(ec.saves,0)::numeric              * 90.0 / ap.minutes as saves_p90,
    coalesce(ec.keeper_sweeper,0)::numeric     * 90.0 / ap.minutes as sweeper_p90,
    coalesce(ec.claims,0)::numeric             * 90.0 / ap.minutes as claims_p90
  from all_players ap
  left join event_counts ec
    on ec.lens_player_id = ap.lens_player_id
   and ec.competition_code = ap.competition_code
   and ec.season_start_year = ap.season_start_year
),
priors as (
  select competition_code, season_start_year, pos_cat,
    avg(goals_p90) g, avg(assists_p90) a, avg(npxg_p90) nx, avg(xa_p90) xa,
    avg(key_passes_p90) kp, avg(xg_chain_p90) xc, avg(xg_buildup_p90) xb,
    avg(passes_p90) ps, avg(pass_accuracy) pa, avg(prog_passes_p90) pp,
    avg(tackles_p90) tk, avg(aerials_p90) ae, avg(clearances_p90) cl,
    avg(interceptions_p90) ic, avg(recoveries_p90) rc, avg(take_ons_p90) to_,
    avg(shots_p90) sh, avg(saves_p90) sv, avg(sweeper_p90) sw, avg(claims_p90) cm
  from merged group by 1,2,3
),
-- Shrink each rate toward its positional mean. K=270 minutes, so a player
-- with exactly 270 minutes sits halfway between his own rate and the mean.
shrunk as (
  select m.*,
    (m.goals_p90        * m.minutes + pr.g   * 270) / (m.minutes + 270) as goals_r,
    (m.assists_p90      * m.minutes + pr.a   * 270) / (m.minutes + 270) as assists_r,
    (m.npxg_p90         * m.minutes + pr.nx  * 270) / (m.minutes + 270) as npxg_r,
    (m.xa_p90           * m.minutes + pr.xa  * 270) / (m.minutes + 270) as xa_r,
    (m.key_passes_p90   * m.minutes + pr.kp  * 270) / (m.minutes + 270) as key_passes_r,
    (m.xg_chain_p90     * m.minutes + pr.xc  * 270) / (m.minutes + 270) as xg_chain_r,
    (m.xg_buildup_p90   * m.minutes + pr.xb  * 270) / (m.minutes + 270) as xg_buildup_r,
    (m.passes_p90       * m.minutes + pr.ps  * 270) / (m.minutes + 270) as passes_r,
    (m.pass_accuracy    * m.minutes + pr.pa  * 270) / (m.minutes + 270) as pass_accuracy_r,
    (m.prog_passes_p90  * m.minutes + pr.pp  * 270) / (m.minutes + 270) as prog_passes_r,
    (m.tackles_p90      * m.minutes + pr.tk  * 270) / (m.minutes + 270) as tackles_r,
    (m.aerials_p90      * m.minutes + pr.ae  * 270) / (m.minutes + 270) as aerials_r,
    (m.clearances_p90   * m.minutes + pr.cl  * 270) / (m.minutes + 270) as clearances_r,
    (m.interceptions_p90* m.minutes + pr.ic  * 270) / (m.minutes + 270) as interceptions_r,
    (m.recoveries_p90   * m.minutes + pr.rc  * 270) / (m.minutes + 270) as recoveries_r,
    (m.take_ons_p90     * m.minutes + pr.to_ * 270) / (m.minutes + 270) as take_ons_r,
    (m.shots_p90        * m.minutes + pr.sh  * 270) / (m.minutes + 270) as shots_r,
    (m.saves_p90        * m.minutes + pr.sv  * 270) / (m.minutes + 270) as saves_r,
    (m.sweeper_p90      * m.minutes + pr.sw  * 270) / (m.minutes + 270) as sweeper_r,
    (m.claims_p90       * m.minutes + pr.cm  * 270) / (m.minutes + 270) as claims_r
  from merged m
  join priors pr
    on pr.competition_code = m.competition_code
   and pr.season_start_year = m.season_start_year
   and pr.pos_cat = m.pos_cat
)
select
  lens_player_id, competition_code, season_start_year, pos_cat, minutes,
  goals_p90, assists_p90, npxg_p90, xa_p90, key_passes_p90,
  xg_chain_p90, xg_buildup_p90, shots_p90, take_ons_p90, passes_p90,
  round(pass_accuracy, 1) as pass_accuracy,
  prog_passes_p90, tackles_p90, aerials_p90, clearances_p90,
  interceptions_p90, recoveries_p90, saves_p90, sweeper_p90, claims_p90,

  -- Within competition-season, across all outfield positions.
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by competition_code, season_start_year, (pos_cat <> 'Goalkeeper') order by goals_r)         * 100)::numeric, 1) end as full_pct_goals,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by competition_code, season_start_year, (pos_cat <> 'Goalkeeper') order by assists_r)       * 100)::numeric, 1) end as full_pct_assists,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by competition_code, season_start_year, (pos_cat <> 'Goalkeeper') order by key_passes_r)    * 100)::numeric, 1) end as full_pct_key_passes,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by competition_code, season_start_year, (pos_cat <> 'Goalkeeper') order by prog_passes_r)   * 100)::numeric, 1) end as full_pct_prog_passes,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by competition_code, season_start_year, (pos_cat <> 'Goalkeeper') order by shots_r)         * 100)::numeric, 1) end as full_pct_shots,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by competition_code, season_start_year, (pos_cat <> 'Goalkeeper') order by tackles_r)       * 100)::numeric, 1) end as full_pct_tackles,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by competition_code, season_start_year, (pos_cat <> 'Goalkeeper') order by interceptions_r) * 100)::numeric, 1) end as full_pct_interceptions,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by competition_code, season_start_year, (pos_cat <> 'Goalkeeper') order by recoveries_r)    * 100)::numeric, 1) end as full_pct_recoveries,

  -- Within competition-season, among same-position peers.
  round((percent_rank() over (w_pos order by goals_r))          * 100)::numeric(5,1) as pos_pct_goals,
  round((percent_rank() over (w_pos order by npxg_r))           * 100)::numeric(5,1) as pos_pct_npxg,
  round((percent_rank() over (w_pos order by assists_r))        * 100)::numeric(5,1) as pos_pct_assists,
  round((percent_rank() over (w_pos order by xa_r))             * 100)::numeric(5,1) as pos_pct_xa,
  round((percent_rank() over (w_pos order by key_passes_r))     * 100)::numeric(5,1) as pos_pct_key_passes,
  round((percent_rank() over (w_pos order by xg_chain_r))       * 100)::numeric(5,1) as pos_pct_xg_chain,
  round((percent_rank() over (w_pos order by xg_buildup_r))     * 100)::numeric(5,1) as pos_pct_xg_buildup,
  round((percent_rank() over (w_pos order by shots_r))          * 100)::numeric(5,1) as pos_pct_shots,
  round((percent_rank() over (w_pos order by take_ons_r))       * 100)::numeric(5,1) as pos_pct_take_ons,
  round((percent_rank() over (w_pos order by passes_r))         * 100)::numeric(5,1) as pos_pct_passes,
  round((percent_rank() over (w_pos order by pass_accuracy_r))  * 100)::numeric(5,1) as pos_pct_pass_accuracy,
  round((percent_rank() over (w_pos order by prog_passes_r))    * 100)::numeric(5,1) as pos_pct_prog_passes,
  round((percent_rank() over (w_pos order by tackles_r))        * 100)::numeric(5,1) as pos_pct_tackles,
  round((percent_rank() over (w_pos order by aerials_r))        * 100)::numeric(5,1) as pos_pct_aerials,
  round((percent_rank() over (w_pos order by clearances_r))     * 100)::numeric(5,1) as pos_pct_clearances,
  round((percent_rank() over (w_pos order by interceptions_r))  * 100)::numeric(5,1) as pos_pct_interceptions,
  round((percent_rank() over (w_pos order by recoveries_r))     * 100)::numeric(5,1) as pos_pct_recoveries,
  round((percent_rank() over (w_pos order by saves_r))          * 100)::numeric(5,1) as pos_pct_saves,
  round((percent_rank() over (w_pos order by sweeper_r))        * 100)::numeric(5,1) as pos_pct_sweeper,
  round((percent_rank() over (w_pos order by claims_r))         * 100)::numeric(5,1) as pos_pct_claims,

  -- ONE pool across every covered competition. This is the scope
  -- cross-league comparison must use.
  round((percent_rank() over (w_euro order by goals_r))         * 100)::numeric(5,1) as euro_pct_goals,
  round((percent_rank() over (w_euro order by npxg_r))          * 100)::numeric(5,1) as euro_pct_npxg,
  round((percent_rank() over (w_euro order by assists_r))       * 100)::numeric(5,1) as euro_pct_assists,
  round((percent_rank() over (w_euro order by xa_r))            * 100)::numeric(5,1) as euro_pct_xa,
  round((percent_rank() over (w_euro order by key_passes_r))    * 100)::numeric(5,1) as euro_pct_key_passes,
  round((percent_rank() over (w_euro order by xg_chain_r))      * 100)::numeric(5,1) as euro_pct_xg_chain,
  round((percent_rank() over (w_euro order by xg_buildup_r))    * 100)::numeric(5,1) as euro_pct_xg_buildup,
  round((percent_rank() over (w_euro order by shots_r))         * 100)::numeric(5,1) as euro_pct_shots,
  round((percent_rank() over (w_euro order by take_ons_r))      * 100)::numeric(5,1) as euro_pct_take_ons,
  round((percent_rank() over (w_euro order by passes_r))        * 100)::numeric(5,1) as euro_pct_passes,
  round((percent_rank() over (w_euro order by pass_accuracy_r)) * 100)::numeric(5,1) as euro_pct_pass_accuracy,
  round((percent_rank() over (w_euro order by prog_passes_r))   * 100)::numeric(5,1) as euro_pct_prog_passes,
  round((percent_rank() over (w_euro order by tackles_r))       * 100)::numeric(5,1) as euro_pct_tackles,
  round((percent_rank() over (w_euro order by aerials_r))       * 100)::numeric(5,1) as euro_pct_aerials,
  round((percent_rank() over (w_euro order by clearances_r))    * 100)::numeric(5,1) as euro_pct_clearances,
  round((percent_rank() over (w_euro order by interceptions_r)) * 100)::numeric(5,1) as euro_pct_interceptions,
  round((percent_rank() over (w_euro order by recoveries_r))    * 100)::numeric(5,1) as euro_pct_recoveries,
  round((percent_rank() over (w_euro order by saves_r))         * 100)::numeric(5,1) as euro_pct_saves,
  round((percent_rank() over (w_euro order by sweeper_r))       * 100)::numeric(5,1) as euro_pct_sweeper,
  round((percent_rank() over (w_euro order by claims_r))        * 100)::numeric(5,1) as euro_pct_claims
from shrunk
window
  w_pos  as (partition by competition_code, season_start_year, pos_cat),
  w_euro as (partition by season_start_year, pos_cat);

create unique index if not exists mv_player_radar_pk
  on public.mv_player_radar (lens_player_id, competition_code, season_start_year);
create index if not exists mv_player_radar_comp_season_pos_idx
  on public.mv_player_radar (competition_code, season_start_year, pos_cat);

comment on materialized view public.mv_player_radar is
  'Per-(player, competition, season) rate stats and percentiles. pos_pct_* rank within a league; euro_pct_* rank across every covered competition and are the scope cross-league comparison must use. Rates are shrunk toward the positional mean (K=270 min) so early-season samples do not produce false leaders.';


-- ── get_player_radar, recreated ─────────────────────────────────────────
--
-- Dropped by the CASCADE above (it declares mv_player_radar%ROWTYPE).
-- Recreated with the same JSON shape so the player page keeps working
-- untouched, plus pass_accuracy, which the view previously computed and
-- discarded.
--
-- The view is now keyed per competition-season, so a bare
-- SELECT ... WHERE lens_player_id = x can match several rows. Without an
-- explicit competition/season it resolves to the player's most recent
-- season, which is what every current caller wants.
create or replace function public.get_player_radar(
  p_lens_player_id  uuid,
  p_competition_code text default null,
  p_season_start_year int default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
DECLARE
  v_row            mv_player_radar%ROWTYPE;
  v_outfield_count BIGINT;
  v_peer_count     BIGINT;
BEGIN
  SELECT * INTO v_row
  FROM mv_player_radar
  WHERE lens_player_id = p_lens_player_id
    AND (p_competition_code  IS NULL OR competition_code  = p_competition_code)
    AND (p_season_start_year IS NULL OR season_start_year = p_season_start_year)
  ORDER BY season_start_year DESC, minutes DESC
  LIMIT 1;

  IF v_row.lens_player_id IS NULL THEN
    RETURN '{}'::JSONB;
  END IF;

  -- Counts describe the pool this player's percentiles were ranked in,
  -- so they must be scoped to the same competition-season.
  SELECT COUNT(*) INTO v_outfield_count
  FROM mv_player_radar
  WHERE pos_cat <> 'Goalkeeper'
    AND competition_code = v_row.competition_code
    AND season_start_year = v_row.season_start_year;

  SELECT COUNT(*) INTO v_peer_count
  FROM mv_player_radar
  WHERE pos_cat = v_row.pos_cat
    AND competition_code = v_row.competition_code
    AND season_start_year = v_row.season_start_year;

  RETURN jsonb_build_object(
    'position_category', v_row.pos_cat,
    'competition_code',  v_row.competition_code,
    'season_start_year', v_row.season_start_year,
    'minutes',           v_row.minutes,
    'outfield_count',    v_outfield_count,
    'peer_count',        v_peer_count,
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
      'xg_chain',      v_row.pos_pct_xg_chain,
      'xg_buildup',    v_row.pos_pct_xg_buildup,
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

grant execute on function public.get_player_radar(uuid, text, int) to anon, authenticated;


-- ── Bulk percentiles, for grade leaderboards ────────────────────────────
--
-- get_player_radar answers for one player. A leaderboard ranks the whole
-- pool, and 340 single-player RPC calls is not a query plan.
--
-- Returns the percentile map plus enough identity to render a card. The
-- GRADE ITSELF IS NOT COMPUTED HERE: the aspect definitions and weights
-- live in the TypeScript engine and are meant to be tunable there, so
-- duplicating them in SQL would create two sources of truth that drift.
-- This ships percentiles; the caller grades them once and caches.
--
-- p_scope 'euro' returns the cross-competition percentiles, which is what
-- a "best in Europe" board must rank on. 'league' returns within-league
-- ones, correct for a single-competition board.
create or replace function public.get_player_percentile_pool(
  p_competition_code  text default null,
  p_season_start_year int default null,
  p_scope             text default 'league',
  p_min_minutes       int default 270
)
returns table (
  lens_player_id uuid,
  name           text,
  slug           text,
  photo_url      text,
  team_name      text,
  pos_cat        text,
  competition_code text,
  season_start_year smallint,
  minutes        integer,
  percentiles    jsonb
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    r.lens_player_id,
    p.name,
    -- Club-football player URLs key on normalized_name (see
    -- get_all_player_slugs / get_player_by_slug). There is no
    -- player_slug_map() here — that exists only on the WC side.
    p.normalized_name as slug,
    p.photo_url,
    x.provider_team_name as team_name,
    r.pos_cat,
    r.competition_code,
    r.season_start_year,
    r.minutes,
    case when p_scope = 'euro' then
      jsonb_build_object(
        'goals', r.euro_pct_goals, 'npxg', r.euro_pct_npxg,
        'assists', r.euro_pct_assists, 'xa', r.euro_pct_xa,
        'key_passes', r.euro_pct_key_passes, 'xg_chain', r.euro_pct_xg_chain,
        'xg_buildup', r.euro_pct_xg_buildup, 'shots', r.euro_pct_shots,
        'take_ons', r.euro_pct_take_ons, 'passes', r.euro_pct_passes,
        'pass_accuracy', r.euro_pct_pass_accuracy,
        'prog_passes', r.euro_pct_prog_passes, 'tackles', r.euro_pct_tackles,
        'aerials', r.euro_pct_aerials, 'clearances', r.euro_pct_clearances,
        'interceptions', r.euro_pct_interceptions,
        'recoveries', r.euro_pct_recoveries, 'saves', r.euro_pct_saves,
        'sweeper', r.euro_pct_sweeper, 'claims', r.euro_pct_claims
      )
    else
      jsonb_build_object(
        'goals', r.pos_pct_goals, 'npxg', r.pos_pct_npxg,
        'assists', r.pos_pct_assists, 'xa', r.pos_pct_xa,
        'key_passes', r.pos_pct_key_passes, 'xg_chain', r.pos_pct_xg_chain,
        'xg_buildup', r.pos_pct_xg_buildup, 'shots', r.pos_pct_shots,
        'take_ons', r.pos_pct_take_ons, 'passes', r.pos_pct_passes,
        'pass_accuracy', r.pos_pct_pass_accuracy,
        'prog_passes', r.pos_pct_prog_passes, 'tackles', r.pos_pct_tackles,
        'aerials', r.pos_pct_aerials, 'clearances', r.pos_pct_clearances,
        'interceptions', r.pos_pct_interceptions,
        'recoveries', r.pos_pct_recoveries, 'saves', r.pos_pct_saves,
        'sweeper', r.pos_pct_sweeper, 'claims', r.pos_pct_claims
      )
    end as percentiles
  from mv_player_radar r
  join players p on p.lens_player_id = r.lens_player_id and p.deleted_at is null
  left join lateral (
    select provider_team_name from player_external_ids
    where lens_player_id = r.lens_player_id and provider = 'transfermarkt'
    limit 1
  ) x on true
  where r.minutes >= p_min_minutes
    and (p_competition_code  is null or r.competition_code  = p_competition_code)
    and (p_season_start_year is null or r.season_start_year = p_season_start_year)
  order by r.minutes desc;
$$;

grant execute on function public.get_player_percentile_pool(text, int, text, int) to anon, authenticated;


-- ── Remove the stale single-argument overload ───────────────────────────
--
-- The pre-existing get_player_radar(uuid) SURVIVED the CASCADE above: a
-- plpgsql body referencing the view via %ROWTYPE resolves at runtime and
-- records no stored dependency, so Postgres had no reason to drop it.
--
-- That left two problems. It still returned the old json shape (without
-- pass_accuracy), and because the replacement declares defaults for its
-- extra arguments, a single-uuid call matched BOTH overloads —
-- "function get_player_radar(uuid) is not unique" — which is exactly how
-- the frontend calls it.
drop function if exists public.get_player_radar(uuid);
