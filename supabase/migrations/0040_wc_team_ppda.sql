-- World Cup 2026 — add PPDA (Passes Per Defensive Action) to get_wc_team_analytics.
-- PPDA measures pressing intensity, distinct from press_height (WHERE a team wins
-- the ball back): it's how many passes the opponent is allowed to complete in
-- their own defensive+middle two-thirds before this team commits a defensive
-- action there. Lower = more aggressive pressing.
--
-- Zone convention matches the existing press_height block: WhoScored x is
-- normalised per-team-attacking-direction, so "pressing zone" for the defending
-- team is x >= 40 in their own frame; the same physical zone in the opponent's
-- frame (attacking the opposite way) is x <= 60. Denominator events: Tackle,
-- Interception, Foul, Challenge (standard PPDA action set) — counted regardless
-- of outcome, since an attempted press still reflects pressing intent.
--
-- Recreates the function in full (adds ppda/ppda_rank/ppda_board; every other
-- field is unchanged from 0021).

create or replace function public.get_wc_team_analytics(p_lens_team_id uuid)
returns jsonb language plpgsql security invoker stable set search_path = public
as $$
declare
  v_ws_names text[];
  v_ws_matches text[];
  v_press jsonb;
  v_foul jsonb;
  v_press_rank int;
  v_ppda_board jsonb;
  v_ppda_rank int;
  v_ppda numeric;
begin
  select array_agg(distinct nm) into v_ws_names from (
    select case when m.home_team_id = p_lens_team_id then x.provider_home else x.provider_away end as nm
    from wc_matches m
    join wc_match_external_ids x on x.lens_wc_match_id = m.lens_wc_match_id and x.provider = 'whoscored'
    where m.home_team_id = p_lens_team_id or m.away_team_id = p_lens_team_id
  ) s where nm is not null;

  if v_ws_names is null then
    return jsonb_build_object('chance_creation','[]'::jsonb,'goal_timing','[]'::jsonb,
      'pass_network', jsonb_build_object('players','[]'::jsonb,'connections','[]'::jsonb),
      'pressing_zones','[]'::jsonb,'press_rank',0,'press_height','[]'::jsonb,'foul_data','[]'::jsonb,
      'ppda', null, 'ppda_rank', 0, 'ppda_board', '[]'::jsonb);
  end if;

  select array_agg(x.external_id) into v_ws_matches
  from wc_match_external_ids x
  join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
  where x.provider = 'whoscored' and (m.home_team_id = p_lens_team_id or m.away_team_id = p_lens_team_id);

  -- League-wide press height (avg ball-winning x per nation) + this nation's rank
  with ws_map as (
    select provider_home as ws_name, home_team_id as tid
      from wc_match_external_ids x join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
      where x.provider = 'whoscored' and provider_home is not null and home_team_id is not null
    union
    select provider_away, away_team_id
      from wc_match_external_ids x join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
      where x.provider = 'whoscored' and provider_away is not null and away_team_id is not null
  ),
  tl as (select distinct wm.ws_name, t.lens_wc_team_id as tid, t.country_name, t.badge_url
         from ws_map wm join wc_teams t on t.lens_wc_team_id = wm.tid),
  ph as (
    select tl.tid, tl.country_name, tl.badge_url, round(avg(e.x)::numeric, 1) as avg_x
    from wc_raw_whoscored_events_players e
    join tl on tl.ws_name = e.team_name_ws
    where e.event_type in ('Tackle','Interception','BallRecovery') and e.x is not null
    group by tl.tid, tl.country_name, tl.badge_url
  ),
  ranked as (select *, rank() over (order by avg_x desc) as rk from ph)
  select
    coalesce(jsonb_agg(jsonb_build_object('team_name', country_name, 'avg_x', avg_x, 'badge_url', badge_url)
      order by avg_x desc), '[]'::jsonb),
    (select rk from ranked where tid = p_lens_team_id)
  into v_press, v_press_rank
  from ranked;

  -- League-wide foul counts + avg location per nation
  with ws_map as (
    select provider_home as ws_name, home_team_id as tid
      from wc_match_external_ids x join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
      where x.provider = 'whoscored' and provider_home is not null and home_team_id is not null
    union
    select provider_away, away_team_id
      from wc_match_external_ids x join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
      where x.provider = 'whoscored' and provider_away is not null and away_team_id is not null
  ),
  tl as (select distinct wm.ws_name, t.country_name, t.badge_url
         from ws_map wm join wc_teams t on t.lens_wc_team_id = wm.tid)
  select coalesce(jsonb_agg(jsonb_build_object('team_name', country_name, 'fouls', fouls,
    'avg_x', avg_x, 'badge_url', badge_url) order by fouls desc), '[]'::jsonb)
  into v_foul
  from (
    select tl.country_name, tl.badge_url, count(*) as fouls, round(avg(e.x)::numeric, 1) as avg_x
    from wc_raw_whoscored_events_players e
    join tl on tl.ws_name = e.team_name_ws
    where e.event_type = 'Foul'
    group by tl.country_name, tl.badge_url
  ) fd;

  -- League-wide PPDA (opponent passes allowed in press zone / own defensive
  -- actions in press zone) + this nation's rank. Built per (match, team) so
  -- "opponent" always resolves to whoever that nation actually played.
  with match_pairs as (
    select x.external_id as ws_match_id,
      x.provider_home as home_ws, m.home_team_id as home_tid,
      x.provider_away as away_ws, m.away_team_id as away_tid
    from wc_match_external_ids x
    join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
    where x.provider = 'whoscored' and x.provider_home is not null and x.provider_away is not null
      and m.home_team_id is not null and m.away_team_id is not null
  ),
  per_match_team as (
    select ws_match_id, home_tid as tid, home_ws as own_ws, away_ws as opp_ws from match_pairs
    union all
    select ws_match_id, away_tid, away_ws, home_ws from match_pairs
  ),
  ppda_raw as (
    select pmt.tid,
      count(*) filter (
        where e.team_name_ws = pmt.opp_ws and e.event_type = 'Pass' and e.x <= 60
      ) as opp_passes,
      count(*) filter (
        where e.team_name_ws = pmt.own_ws
          and e.event_type in ('Tackle','Interception','Foul','Challenge') and e.x >= 40
      ) as own_actions
    from per_match_team pmt
    join wc_raw_whoscored_events_players e
      on e.match_id_ws = pmt.ws_match_id and e.team_name_ws in (pmt.own_ws, pmt.opp_ws)
    group by pmt.tid
  ),
  pr as (
    select tid, sum(opp_passes) as opp_passes, sum(own_actions) as own_actions
    from ppda_raw group by tid
  ),
  tl as (select lens_wc_team_id as tid, country_name, badge_url from wc_teams),
  ranked_ppda as (
    select pr.tid, tl.country_name, tl.badge_url,
      round(pr.opp_passes::numeric / pr.own_actions, 2) as ppda,
      rank() over (order by pr.opp_passes::numeric / pr.own_actions asc) as rk
    from pr join tl on tl.tid = pr.tid
    where pr.own_actions > 0
  )
  select
    coalesce(jsonb_agg(jsonb_build_object('team_name', country_name, 'ppda', ppda, 'badge_url', badge_url)
      order by ppda asc), '[]'::jsonb),
    (select rk from ranked_ppda where tid = p_lens_team_id),
    (select ppda from ranked_ppda where tid = p_lens_team_id)
  into v_ppda_board, v_ppda_rank, v_ppda
  from ranked_ppda;

  return jsonb_build_object(
    'chance_creation', coalesce((
      select jsonb_agg(jsonb_build_object('x', e.x, 'y', e.y,
        'event_type', case when e.is_shot_assist then 'shot_assist' else 'key_pass' end))
      from wc_raw_whoscored_events_players e
      where e.team_name_ws = any(v_ws_names)
        and (e.is_key_pass = true or e.is_shot_assist = true)
        and e.x is not null and e.y is not null
    ), '[]'::jsonb),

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

    'pressing_zones', coalesce((
      select jsonb_agg(jsonb_build_object('x', e.x, 'y', e.y, 'event_type', e.event_type))
      from wc_raw_whoscored_events_players e
      where e.team_name_ws = any(v_ws_names)
        and e.event_type in ('Tackle', 'Interception', 'BallRecovery')
        and e.outcome = 'Successful' and e.x is not null and e.y is not null
    ), '[]'::jsonb),

    'press_rank', coalesce(v_press_rank, 0),
    'press_height', v_press,
    'foul_data', v_foul,

    'ppda', v_ppda,
    'ppda_rank', coalesce(v_ppda_rank, 0),
    'ppda_board', v_ppda_board
  );
end;
$$;

grant execute on function public.get_wc_team_analytics(uuid) to anon, authenticated;
