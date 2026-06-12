-- World Cup 2026 — nation/team analytics RPC. Ports the team-specific parts of
-- the EPL get_team_analytics onto the wc_ raw layer (WhoScored events aggregated
-- across the nation's tournament matches): chance creation, goal timing, pass
-- network, pressing zones. The EPL press-height / foul-matrix panels are
-- league-wide COMPARISON tables (rank vs every other team) — deferred for WC
-- like the player radar, since they're noisy until many nations have played.
--
-- Keyed by lens_wc_team_id. Resolves the nation's WhoScored team name(s) from
-- wc_match_external_ids(provider_home/away) for its fixtures. SECURITY INVOKER +
-- pinned search_path; granted anon + authenticated.

create or replace function public.get_wc_team_analytics(p_lens_team_id uuid)
returns jsonb language plpgsql security invoker stable set search_path = public
as $$
declare
  v_ws_names text[];
  v_ws_matches text[];
begin
  -- WhoScored team name(s) for this nation, across its fixtures.
  select array_agg(distinct nm) into v_ws_names from (
    select case when m.home_team_id = p_lens_team_id then x.provider_home else x.provider_away end as nm
    from wc_matches m
    join wc_match_external_ids x on x.lens_wc_match_id = m.lens_wc_match_id and x.provider = 'whoscored'
    where m.home_team_id = p_lens_team_id or m.away_team_id = p_lens_team_id
  ) s where nm is not null;

  if v_ws_names is null then
    return jsonb_build_object('chance_creation','[]'::jsonb,'goal_timing','[]'::jsonb,
      'pass_network', jsonb_build_object('players','[]'::jsonb,'connections','[]'::jsonb),
      'pressing_zones','[]'::jsonb,'press_rank',0,'press_height','[]'::jsonb,'foul_data','[]'::jsonb);
  end if;

  select array_agg(x.external_id) into v_ws_matches
  from wc_match_external_ids x
  join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
  where x.provider = 'whoscored' and (m.home_team_id = p_lens_team_id or m.away_team_id = p_lens_team_id);

  return jsonb_build_object(
    -- 1. Chance creation: key passes + shot assists locations
    'chance_creation', coalesce((
      select jsonb_agg(jsonb_build_object('x', e.x, 'y', e.y,
        'event_type', case when e.is_shot_assist then 'shot_assist' else 'key_pass' end))
      from wc_raw_whoscored_events_players e
      where e.team_name_ws = any(v_ws_names)
        and (e.is_key_pass = true or e.is_shot_assist = true)
        and e.x is not null and e.y is not null
    ), '[]'::jsonb),

    -- 2. Goal timing: for/against by 15-min band across the nation's matches
    'goal_timing', coalesce((
      select jsonb_agg(jsonb_build_object('band', band, 'goals_for', gf, 'goals_against', ga)
        order by case band when '0-15' then 1 when '15-30' then 2 when '30-45' then 3
          when '45-60' then 4 when '60-75' then 5 when '75-90' then 6 else 7 end)
      from (
        select case when minute <= 15 then '0-15' when minute <= 30 then '15-30'
          when minute <= 45 then '30-45' when minute <= 60 then '45-60'
          when minute <= 75 then '60-75' when minute <= 90 then '75-90' else '90+' end as band,
          count(*) filter (where team_name_ws = any(v_ws_names)) as gf,
          count(*) filter (where team_name_ws <> all(v_ws_names)) as ga
        from wc_raw_whoscored_events_players
        where is_goal = true and match_id_ws = any(v_ws_matches)
        group by 1
      ) b
    ), '[]'::jsonb),

    -- 3. Pass network: top passers (by volume) + their link-up
    'pass_network', (
      with pp as (
        select e.player_id_ws,
          round(avg(e.x)::numeric, 1) as avg_x, round(avg(e.y)::numeric, 1) as avg_y, count(*) as passes
        from wc_raw_whoscored_events_players e
        where e.team_name_ws = any(v_ws_names) and e.event_type = 'Pass'
          and e.x is not null and e.y is not null
        group by e.player_id_ws having count(*) >= 20
      ),
      top as (select * from pp order by passes desc limit 11),
      pairs as (
        select e1.player_id_ws as from_id, e2.player_id_ws as to_id, count(*) as cnt
        from wc_raw_whoscored_events_players e1
        join wc_raw_whoscored_events_players e2
          on e2.match_id_ws = e1.match_id_ws and e2.team_name_ws = e1.team_name_ws
          and e2.player_id_ws != e1.player_id_ws and e2.minute = e1.minute
          and e2.second between e1.second and e1.second + 4
          and e2.event_type in ('Pass','BallTouch','TakeOn','SavedShot','MissedShots','Goal','ShotOnPost')
        where e1.team_name_ws = any(v_ws_names) and e1.event_type = 'Pass' and e1.outcome = 'Successful'
          and e1.player_id_ws in (select player_id_ws from top)
          and e2.player_id_ws in (select player_id_ws from top)
        group by 1, 2 having count(*) >= 3
      ),
      named as (
        select t.player_id_ws, t.avg_x, t.avg_y, t.passes,
          coalesce(pei.provider_player_name, ln.player_name_ws, 'Unknown') as name
        from top t
        left join wc_player_external_ids pei on pei.provider = 'whoscored' and pei.external_id = t.player_id_ws
        left join lateral (
          select player_name_ws from wc_raw_whoscored_lineups l
          where l.player_id_ws = t.player_id_ws and l.player_name_ws is not null limit 1
        ) ln on true
      )
      select jsonb_build_object(
        'players', coalesce((select jsonb_agg(jsonb_build_object(
          'player_id', n.player_id_ws, 'name', n.name,
          'short_name', case when n.name like '% %' then split_part(n.name, ' ', -1) else n.name end,
          'avg_x', n.avg_x, 'avg_y', n.avg_y, 'passes', n.passes)) from named n), '[]'::jsonb),
        'connections', coalesce((select jsonb_agg(jsonb_build_object(
          'from_id', p.from_id, 'to_id', p.to_id, 'count', p.cnt)) from pairs p), '[]'::jsonb)
      )
    ),

    -- 4. Pressing zones: successful ball-winning actions
    'pressing_zones', coalesce((
      select jsonb_agg(jsonb_build_object('x', e.x, 'y', e.y, 'event_type', e.event_type))
      from wc_raw_whoscored_events_players e
      where e.team_name_ws = any(v_ws_names)
        and e.event_type in ('Tackle', 'Interception', 'BallRecovery')
        and e.outcome = 'Successful' and e.x is not null and e.y is not null
    ), '[]'::jsonb),

    -- Deferred league-wide comparison panels
    'press_rank', 0,
    'press_height', '[]'::jsonb,
    'foul_data', '[]'::jsonb
  );
end;
$$;

grant execute on function public.get_wc_team_analytics(uuid) to anon, authenticated;
