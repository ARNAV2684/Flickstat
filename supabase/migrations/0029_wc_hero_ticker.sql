-- World Cup 2026 homepage hero ticker RPC.
-- Aggregates tournament-wide macro trends, narratives, and outliers
-- for a live-updating text loop on the homepage.

create or replace function public.get_wc_hero_ticker()
returns jsonb
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_total_goals int;
  v_total_shots int;
  v_matches_played int;
  v_final_third_recoveries int;
  v_avg_press_height numeric;
  v_u21_prog_leader text;
  v_u21_prog_passes int;
  v_back3_nations int;
  v_formations_used int;
  v_xg_overperformer text;
  v_xg_delta numeric;
  v_mid_prog_leader text;
  v_mid_prog_passes int;
  v_xa_leader text;
  v_xa_per90 numeric;
  v_ft_pass_leader text;
  v_ft_passes int;
begin
  -- 1. World Cup Meta: Goals and Shots
  select coalesce(sum(goals), 0)::int, coalesce(sum(total_shots), 0)::int
  into v_total_goals, v_total_shots
  from wc_raw_bsd_player_stats;

  select count(*)::int
  into v_matches_played
  from wc_matches
  where status = 'finished';

  -- 2. Intensity Check: High turnovers and press height
  select 
    count(*) filter (where event_type = 'BallRecovery' and outcome = 'Successful' and x >= 66.67),
    round(avg(x) filter (where event_type in ('Tackle', 'Interception', 'BallRecovery') and outcome = 'Successful')::numeric, 1)
  into v_final_third_recoveries, v_avg_press_height
  from wc_raw_whoscored_events_players;

  -- 3. Scout Radar: U21 Progressive Passes leader
  select p.full_name, r.prog_passes
  into v_u21_prog_leader, v_u21_prog_passes
  from mv_wc_player_radar r
  join wc_players p on p.lens_wc_player_id = r.lens_wc_player_id
  where p.date_of_birth >= '2005-06-11'
  order by r.prog_passes desc
  limit 1;

  -- 4. Structural Shifts: Back 3 nations and formations used
  select count(distinct team_name_ws)
  into v_back3_nations
  from wc_raw_whoscored_lineups
  where formation like '3%' or formation like '5%';

  select count(distinct formation)
  into v_formations_used
  from wc_raw_whoscored_lineups
  where formation is not null;

  -- 5. Defying the Data: xG overperforming team
  select t.country_name, round((sum(s.goals) - sum(s.expected_goals))::numeric, 1)
  into v_xg_overperformer, v_xg_delta
  from wc_raw_bsd_player_stats s
  join wc_player_external_ids x on x.provider = 'bsd' and x.external_id = s.bsd_player_id::text
  join wc_players p on p.lens_wc_player_id = x.lens_wc_player_id
  join wc_teams t on t.lens_wc_team_id = p.lens_wc_team_id
  group by t.country_name
  order by (sum(s.goals) - sum(s.expected_goals)) desc
  limit 1;

  -- 6. Line Breakers: Midfielder progressive passes leader
  select p.full_name, r.prog_passes
  into v_mid_prog_leader, v_mid_prog_passes
  from mv_wc_player_radar r
  join wc_players p on p.lens_wc_player_id = r.lens_wc_player_id
  where r.pos_cat = 'Midfielder'
  order by r.prog_passes desc
  limit 1;

  -- 7. Hidden Value: Highest xA per 90 (minutes >= 180)
  select p.full_name, round((r.xa::numeric * 90.0 / r.minutes), 2)
  into v_xa_leader, v_xa_per90
  from mv_wc_player_radar r
  join wc_players p on p.lens_wc_player_id = r.lens_wc_player_id
  where r.minutes >= 180
  order by (r.xa::numeric * 90.0 / r.minutes) desc
  limit 1;

  -- 8. Low-Block Slayers: Final third passes leader
  select t.country_name, count(*)::int
  into v_ft_pass_leader, v_ft_passes
  from wc_raw_whoscored_events_players e
  join wc_match_external_ids x on x.provider = 'whoscored' and (x.provider_home = e.team_name_ws or x.provider_away = e.team_name_ws)
  join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
  join wc_teams t on t.lens_wc_team_id = case when e.team_name_ws = x.provider_home then m.home_team_id else m.away_team_id end
  where e.event_type = 'Pass' and e.outcome = 'Successful' and e.end_x >= 66.67
  group by t.country_name
  order by count(*) desc
  limit 1;

  return jsonb_build_object(
    'total_goals', v_total_goals,
    'total_shots', v_total_shots,
    'matches_played', v_matches_played,
    'final_third_recoveries', v_final_third_recoveries,
    'avg_press_height', coalesce(v_avg_press_height, 0),
    'u21_prog_leader', v_u21_prog_leader,
    'u21_prog_passes', coalesce(v_u21_prog_passes, 0),
    'back3_nations', coalesce(v_back3_nations, 0),
    'formations_used', coalesce(v_formations_used, 0),
    'xg_overperformer', v_xg_overperformer,
    'xg_delta', coalesce(v_xg_delta, 0),
    'mid_prog_leader', v_mid_prog_leader,
    'mid_prog_passes', coalesce(v_mid_prog_passes, 0),
    'xa_leader', v_xa_leader,
    'xa_per90', coalesce(v_xa_per90, 0),
    'ft_pass_leader', v_ft_pass_leader,
    'ft_passes', coalesce(v_ft_passes, 0)
  );
end;
$$;

grant execute on function public.get_wc_hero_ticker() to anon, authenticated;
