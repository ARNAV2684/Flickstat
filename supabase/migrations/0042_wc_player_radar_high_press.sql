-- World Cup 2026 — add a dedicated "High Press" percentile to mv_wc_player_radar,
-- separate from the existing general defensive-workrate percentiles (tackles/
-- interceptions/recoveries). Same definition as get_wc_player_scatter's
-- high_press_actions: successful Tackle/Interception/BallRecovery events won
-- in the attacking third (x >= 66) — an honest volume proxy, not a true
-- "pressure" count (that event doesn't exist in WhoScored/Opta data).
--
-- Materialized views can't be altered to add a computed column, so this drops
-- and recreates mv_wc_player_radar in full (adds high_press/high_press_p90/
-- high_press_p90_r/pos_pct_high_press; every other column is unchanged from
-- 0030_wc_player_radar_shrinkage.sql + 0032's apps fix).

drop materialized view if exists public.mv_wc_player_radar cascade;

create materialized view public.mv_wc_player_radar as
with bsd as (
  select x.lens_wc_player_id as pid,
    sum(s.minutes_played) as minutes,
    count(*) filter (where s.minutes_played > 0) as apps,
    sum(s.goals) as goals,
    sum(s.goal_assist) as assists,
    sum(s.expected_goals) as npxg,
    sum(s.expected_assists) as xa,
    sum(s.key_pass) as key_passes,
    sum(s.total_shots) as shots,
    sum(s.total_pass) as passes,
    sum(s.accurate_pass) as accurate_passes,
    sum(s.total_tackle) as tackles,
    sum(s.interception) as interceptions,
    sum(s.saves) as saves
  from wc_raw_bsd_player_stats s
  join wc_player_external_ids x on x.provider = 'bsd' and x.external_id = s.bsd_player_id::text
  group by x.lens_wc_player_id
),
ws as (
  select x.lens_wc_player_id as pid,
    count(*) filter (where e.event_type = 'Pass' and e.is_progressive) as prog_passes,
    count(*) filter (where e.event_type = 'BallRecovery') as recoveries,
    count(*) filter (where e.event_type = 'TakeOn' and e.outcome = 'Successful') as take_ons,
    count(*) filter (where e.event_type = 'Aerial' and e.outcome = 'Successful') as aerials,
    count(*) filter (where e.event_type = 'Clearance') as clearances,
    count(*) filter (where e.event_type = 'KeeperSweeper') as sweeper,
    count(*) filter (where e.event_type = 'Claim') as claims,
    count(*) filter (
      where e.event_type in ('Tackle','Interception','BallRecovery')
        and e.outcome = 'Successful' and e.x >= 66
    ) as high_press
  from wc_raw_whoscored_events_players e
  join wc_player_external_ids x on x.provider = 'whoscored' and x.external_id = e.player_id_ws
  group by x.lens_wc_player_id
),
base as (
  select b.pid as lens_wc_player_id,
    case
      when lower(p."position") ~ 'goalkeeper' then 'Goalkeeper'
      when lower(p."position") ~ '(forward|winger|striker)' then 'Forward'
      when lower(p."position") ~ '(back|defender)' then 'Defender'
      when lower(p."position") ~ 'midfield' then 'Midfielder'
      else 'Midfielder'
    end as pos_cat,
    b.minutes::int as minutes,
    b.apps::int as apps,
    b.goals::int as goals,
    b.assists::int as assists,
    b.npxg,
    b.xa,
    b.key_passes::int as key_passes,
    b.shots::int as shots,
    b.passes::int as passes,
    b.accurate_passes::int as accurate_passes,
    b.tackles::int as tackles,
    b.interceptions::int as interceptions,
    b.saves::int as saves,
    coalesce(w.prog_passes,0)::int as prog_passes,
    coalesce(w.recoveries,0)::int as recoveries,
    coalesce(w.take_ons,0)::int as take_ons,
    coalesce(w.aerials,0)::int as aerials,
    coalesce(w.clearances,0)::int as clearances,
    coalesce(w.sweeper,0)::int as sweeper,
    coalesce(w.claims,0)::int as claims,
    coalesce(w.high_press,0)::int as high_press
  from bsd b
  join wc_players p on p.lens_wc_player_id = b.pid
  left join ws w on w.pid = b.pid
  where b.minutes >= 90
),
p90 as (
  select base.*,
    base.goals::numeric * 90.0 / base.minutes::numeric as goals_p90,
    base.assists::numeric * 90.0 / base.minutes::numeric as assists_p90,
    base.npxg * 90.0 / base.minutes::numeric as npxg_p90,
    base.xa * 90.0 / base.minutes::numeric as xa_p90,
    base.key_passes::numeric * 90.0 / base.minutes::numeric as key_passes_p90,
    base.shots::numeric * 90.0 / base.minutes::numeric as shots_p90,
    base.passes::numeric * 90.0 / base.minutes::numeric as passes_p90,
    base.prog_passes::numeric * 90.0 / base.minutes::numeric as prog_passes_p90,
    base.tackles::numeric * 90.0 / base.minutes::numeric as tackles_p90,
    base.interceptions::numeric * 90.0 / base.minutes::numeric as interceptions_p90,
    base.recoveries::numeric * 90.0 / base.minutes::numeric as recoveries_p90,
    base.take_ons::numeric * 90.0 / base.minutes::numeric as take_ons_p90,
    base.aerials::numeric * 90.0 / base.minutes::numeric as aerials_p90,
    base.clearances::numeric * 90.0 / base.minutes::numeric as clearances_p90,
    base.saves::numeric * 90.0 / base.minutes::numeric as saves_p90,
    base.sweeper::numeric * 90.0 / base.minutes::numeric as sweeper_p90,
    base.claims::numeric * 90.0 / base.minutes::numeric as claims_p90,
    base.high_press::numeric * 90.0 / base.minutes::numeric as high_press_p90,
    case when base.passes > 0 then base.accurate_passes::numeric / base.passes::numeric * 100 else 0 end as pass_accuracy
  from base
),
priors as (
  select p90.pos_cat,
    avg(p90.goals_p90) as prior_goals_p90,
    avg(p90.assists_p90) as prior_assists_p90,
    avg(p90.npxg_p90) as prior_npxg_p90,
    avg(p90.xa_p90) as prior_xa_p90,
    avg(p90.key_passes_p90) as prior_key_passes_p90,
    avg(p90.shots_p90) as prior_shots_p90,
    avg(p90.passes_p90) as prior_passes_p90,
    avg(p90.prog_passes_p90) as prior_prog_passes_p90,
    avg(p90.tackles_p90) as prior_tackles_p90,
    avg(p90.interceptions_p90) as prior_interceptions_p90,
    avg(p90.recoveries_p90) as prior_recoveries_p90,
    avg(p90.take_ons_p90) as prior_take_ons_p90,
    avg(p90.aerials_p90) as prior_aerials_p90,
    avg(p90.clearances_p90) as prior_clearances_p90,
    avg(p90.saves_p90) as prior_saves_p90,
    avg(p90.sweeper_p90) as prior_sweeper_p90,
    avg(p90.claims_p90) as prior_claims_p90,
    avg(p90.high_press_p90) as prior_high_press_p90,
    avg(p90.pass_accuracy) as prior_pass_accuracy
  from p90 group by p90.pos_cat
),
shrunk as (
  select p90.*,
    (p90.goals_p90 * p90.minutes::numeric + pr.prior_goals_p90 * 270) / (p90.minutes + 270)::numeric as goals_p90_r,
    (p90.assists_p90 * p90.minutes::numeric + pr.prior_assists_p90 * 270) / (p90.minutes + 270)::numeric as assists_p90_r,
    (p90.npxg_p90 * p90.minutes::numeric + pr.prior_npxg_p90 * 270) / (p90.minutes + 270)::numeric as npxg_p90_r,
    (p90.xa_p90 * p90.minutes::numeric + pr.prior_xa_p90 * 270) / (p90.minutes + 270)::numeric as xa_p90_r,
    (p90.key_passes_p90 * p90.minutes::numeric + pr.prior_key_passes_p90 * 270) / (p90.minutes + 270)::numeric as key_passes_p90_r,
    (p90.shots_p90 * p90.minutes::numeric + pr.prior_shots_p90 * 270) / (p90.minutes + 270)::numeric as shots_p90_r,
    (p90.passes_p90 * p90.minutes::numeric + pr.prior_passes_p90 * 270) / (p90.minutes + 270)::numeric as passes_p90_r,
    (p90.prog_passes_p90 * p90.minutes::numeric + pr.prior_prog_passes_p90 * 270) / (p90.minutes + 270)::numeric as prog_passes_p90_r,
    (p90.tackles_p90 * p90.minutes::numeric + pr.prior_tackles_p90 * 270) / (p90.minutes + 270)::numeric as tackles_p90_r,
    (p90.interceptions_p90 * p90.minutes::numeric + pr.prior_interceptions_p90 * 270) / (p90.minutes + 270)::numeric as interceptions_p90_r,
    (p90.recoveries_p90 * p90.minutes::numeric + pr.prior_recoveries_p90 * 270) / (p90.minutes + 270)::numeric as recoveries_p90_r,
    (p90.take_ons_p90 * p90.minutes::numeric + pr.prior_take_ons_p90 * 270) / (p90.minutes + 270)::numeric as take_ons_p90_r,
    (p90.aerials_p90 * p90.minutes::numeric + pr.prior_aerials_p90 * 270) / (p90.minutes + 270)::numeric as aerials_p90_r,
    (p90.clearances_p90 * p90.minutes::numeric + pr.prior_clearances_p90 * 270) / (p90.minutes + 270)::numeric as clearances_p90_r,
    (p90.saves_p90 * p90.minutes::numeric + pr.prior_saves_p90 * 270) / (p90.minutes + 270)::numeric as saves_p90_r,
    (p90.sweeper_p90 * p90.minutes::numeric + pr.prior_sweeper_p90 * 270) / (p90.minutes + 270)::numeric as sweeper_p90_r,
    (p90.claims_p90 * p90.minutes::numeric + pr.prior_claims_p90 * 270) / (p90.minutes + 270)::numeric as claims_p90_r,
    (p90.high_press_p90 * p90.minutes::numeric + pr.prior_high_press_p90 * 270) / (p90.minutes + 270)::numeric as high_press_p90_r,
    case when p90.passes > 0
      then (p90.pass_accuracy * p90.passes::numeric + pr.prior_pass_accuracy * 60) / (p90.passes + 60)::numeric
      else pr.prior_pass_accuracy
    end as pass_accuracy_r
  from p90 join priors pr on pr.pos_cat = p90.pos_cat
)
select
  lens_wc_player_id, pos_cat, minutes, apps, goals, assists, npxg, xa, key_passes, shots, passes,
  accurate_passes, prog_passes, tackles, interceptions, recoveries, take_ons, aerials, clearances,
  saves, sweeper, claims, high_press,
  round(pass_accuracy, 1) as pass_accuracy,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by (pos_cat <> 'Goalkeeper') order by goals_p90_r) * 100)::numeric, 1) else null end as full_pct_goals,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by (pos_cat <> 'Goalkeeper') order by assists_p90_r) * 100)::numeric, 1) else null end as full_pct_assists,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by (pos_cat <> 'Goalkeeper') order by key_passes_p90_r) * 100)::numeric, 1) else null end as full_pct_key_passes,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by (pos_cat <> 'Goalkeeper') order by prog_passes_p90_r) * 100)::numeric, 1) else null end as full_pct_prog_passes,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by (pos_cat <> 'Goalkeeper') order by shots_p90_r) * 100)::numeric, 1) else null end as full_pct_shots,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by (pos_cat <> 'Goalkeeper') order by tackles_p90_r) * 100)::numeric, 1) else null end as full_pct_tackles,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by (pos_cat <> 'Goalkeeper') order by interceptions_p90_r) * 100)::numeric, 1) else null end as full_pct_interceptions,
  case when pos_cat <> 'Goalkeeper' then round((percent_rank() over (partition by (pos_cat <> 'Goalkeeper') order by recoveries_p90_r) * 100)::numeric, 1) else null end as full_pct_recoveries,
  round((percent_rank() over (partition by pos_cat order by goals_p90_r) * 100)::numeric, 1) as pos_pct_goals,
  round((percent_rank() over (partition by pos_cat order by npxg_p90_r) * 100)::numeric, 1) as pos_pct_npxg,
  round((percent_rank() over (partition by pos_cat order by assists_p90_r) * 100)::numeric, 1) as pos_pct_assists,
  round((percent_rank() over (partition by pos_cat order by xa_p90_r) * 100)::numeric, 1) as pos_pct_xa,
  round((percent_rank() over (partition by pos_cat order by key_passes_p90_r) * 100)::numeric, 1) as pos_pct_key_passes,
  round((percent_rank() over (partition by pos_cat order by shots_p90_r) * 100)::numeric, 1) as pos_pct_shots,
  round((percent_rank() over (partition by pos_cat order by take_ons_p90_r) * 100)::numeric, 1) as pos_pct_take_ons,
  round((percent_rank() over (partition by pos_cat order by passes_p90_r) * 100)::numeric, 1) as pos_pct_passes,
  round((percent_rank() over (partition by pos_cat order by pass_accuracy_r) * 100)::numeric, 1) as pos_pct_pass_accuracy,
  round((percent_rank() over (partition by pos_cat order by prog_passes_p90_r) * 100)::numeric, 1) as pos_pct_prog_passes,
  round((percent_rank() over (partition by pos_cat order by tackles_p90_r) * 100)::numeric, 1) as pos_pct_tackles,
  round((percent_rank() over (partition by pos_cat order by aerials_p90_r) * 100)::numeric, 1) as pos_pct_aerials,
  round((percent_rank() over (partition by pos_cat order by clearances_p90_r) * 100)::numeric, 1) as pos_pct_clearances,
  round((percent_rank() over (partition by pos_cat order by interceptions_p90_r) * 100)::numeric, 1) as pos_pct_interceptions,
  round((percent_rank() over (partition by pos_cat order by recoveries_p90_r) * 100)::numeric, 1) as pos_pct_recoveries,
  round((percent_rank() over (partition by pos_cat order by saves_p90_r) * 100)::numeric, 1) as pos_pct_saves,
  round((percent_rank() over (partition by pos_cat order by sweeper_p90_r) * 100)::numeric, 1) as pos_pct_sweeper,
  round((percent_rank() over (partition by pos_cat order by claims_p90_r) * 100)::numeric, 1) as pos_pct_claims,
  round((percent_rank() over (partition by pos_cat order by high_press_p90_r) * 100)::numeric, 1) as pos_pct_high_press
from shrunk;

create unique index mv_wc_player_radar_pk on public.mv_wc_player_radar (lens_wc_player_id);

-- Recreate the RPC (dropped by CASCADE) with high_press added to the
-- percentiles object; every other field is unchanged.
create or replace function public.get_wc_player_radar(p_lens_wc_player_id uuid)
returns jsonb language plpgsql stable security definer
as $function$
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
      'claims',        v_row.pos_pct_claims,
      'high_press',    v_row.pos_pct_high_press
    )
  );
END;
$function$;

grant execute on function public.get_wc_player_radar(uuid) to anon, authenticated;
-- refresh_wc_player_radar() isn't dropped by the CASCADE (plpgsql bodies
-- don't create a stored dependency on objects referenced only by name), so
-- its existing grants are untouched — no need to re-grant it here.
