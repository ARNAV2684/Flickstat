-- Give the World Cup team analytics the same protections the club version has.
--
-- SYMPTOM
--
-- Every `npm run build` logged this, seven or eight times:
--
--   getWcTeamAnalytics RPC failed for <uuid>: canceling statement due to
--   statement timeout. Returning null to prevent build failure.
--
-- Those nations' pages have been shipping with no press map, no pass network
-- and no PPDA board. It is caught and nulled, so nothing goes red -- it just
-- silently renders less than it should. It also contributed to the database
-- saturation that made unrelated queries time out and broke CI.
--
-- CAUSE
--
-- The `anon` role has statement_timeout=3s (authenticated gets 8s). The
-- function needs ~600ms warm on its own, which is fine in isolation and not
-- fine when `next build` runs it for 48 nations across 7 parallel workers
-- while every other page is querying too. Repeated builds exhausted the
-- connection pool outright.
--
-- The club-side twin, get_team_analytics(), has never had this problem
-- because it carries three defences this one was never given:
--
--   SET statement_timeout   an explicit per-function ceiling, so the caller's
--                           3s limit cannot kill a known-heavy analytics call
--   a cache table           12h TTL, lazily populated on first view
--   materialized views      for the league-wide parts
--
-- This adds the first two. The third is deliberately skipped: measured, the
-- three tournament-wide blocks (press height, fouls, PPDA) total ~120ms of the
-- ~600ms, so a materialized view would add moving parts to refresh for a fifth
-- of the cost. The cache removes all of it anyway.
--
-- WHY 60s AND NOT THE CLUB'S 90s
--
-- The timeout is a ceiling, not a target -- 60s is still 100x the typical
-- 600ms. It is lower than the club's because this one is called for 48 nations
-- rather than 20 clubs, and a stampede of long-held connections is the exact
-- failure being fixed. The cache is what actually prevents the pile-up.

create table if not exists public.wc_team_analytics_cache (
  lens_wc_team_id uuid primary key
    references public.wc_teams(lens_wc_team_id) on delete cascade,
  analytics    jsonb       not null,
  refreshed_at timestamptz not null default now()
);

-- RLS on with NO policy, for the same reason as team_analytics_cache in 0080:
-- the only reader is a SECURITY DEFINER function, which bypasses RLS. A policy
-- would grant public access nothing asks for. Without this the table would be
-- writable by anyone holding the anon key, which ships in the website.
alter table public.wc_team_analytics_cache enable row level security;

comment on table public.wc_team_analytics_cache is
  'Derived per-nation World Cup analytics, 12h TTL, populated lazily by get_wc_team_analytics(). RLS enabled with NO policy on purpose: the only reader is that function, which is SECURITY DEFINER and bypasses RLS. Mirrors team_analytics_cache.';

create or replace function public.get_wc_team_analytics(p_lens_team_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
set statement_timeout to '60s'
as $function$
declare
  v_ws_names text[];
  v_ws_matches text[];
  v_press jsonb;
  v_foul jsonb;
  v_press_rank int;
  v_ppda_board jsonb;
  v_ppda_rank int;
  v_ppda numeric;
  v_cached jsonb;
  v_result jsonb;
begin
  select analytics into v_cached
  from wc_team_analytics_cache
  where lens_wc_team_id = p_lens_team_id
    and refreshed_at > now() - interval '12 hours';

  if v_cached is not null then
    return v_cached;
  end if;

  select array_agg(distinct nm) into v_ws_names from (
    select case when m.home_team_id = p_lens_team_id then x.provider_home else x.provider_away end as nm
    from wc_matches m
    join wc_match_external_ids x on x.lens_wc_match_id = m.lens_wc_match_id and x.provider = 'whoscored'
    where m.home_team_id = p_lens_team_id or m.away_team_id = p_lens_team_id
  ) s where nm is not null;

  -- Deliberately NOT cached: a nation with no scraped matches yet should light
  -- up as soon as its first one lands, not 12 hours later.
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

  v_result := jsonb_build_object(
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

  insert into wc_team_analytics_cache (lens_wc_team_id, analytics, refreshed_at)
  values (p_lens_team_id, v_result, now())
  on conflict (lens_wc_team_id) do update
    set analytics = excluded.analytics, refreshed_at = now();

  return v_result;
end;
$function$;
