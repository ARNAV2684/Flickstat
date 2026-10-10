-- 0135: one query for everything the fixtures list expands to show.
--
-- The redesigned Fixtures tab lets you tap a played match and see its
-- goalscorers plus possession, shots and xG. Those three already exist as
-- PER-MATCH functions (get_match_key_events, get_match_team_stats), but a
-- season is up to 38 rows: calling them per tap is a hundred round trips, and
-- prefetching them is worse. Both are exactly the per-request fan-out that had
-- builds timing out in September.
--
-- So this returns the whole season's detail in ONE call, fetched once with the
-- page and cached with it. The tap then opens data already in memory.
--
-- SCOPING MIRRORS get_team_matches EXACTLY (team_default_scope, the provider
-- name array, competitions.code + seasons.start_year), so the detail rows and
-- the fixture rows can never disagree about which matches are in the season.
--
-- OWN GOALS COUNT FOR THE OTHER SIDE. Understat files an OwnGoal under the
-- side of the player who scored it, not the side that benefits: Barcelona
-- 5-2 Rayo has Lejeune's 50th-minute own goal on side 'a', and it is one of
-- Barcelona's five. Attributing it by `side` alone would show 4-3. The same
-- class of bug the WhoScored scraper hit (see is_own_goal in
-- backend/scrapers/whoscored_events.py).
--
-- POSSESSION IS PASS SHARE, which is the house definition already used by
-- get_match_team_stats. It is not ball-time possession and should not be
-- relabelled as if it were.

create or replace function public.get_team_fixture_details(
  p_lens_team_id uuid,
  p_competition_code text default null::text,
  p_season_start_year integer default null::integer
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  v_cc text;
  v_yr integer;
  v_match_names text[];
  v_result jsonb;
begin
  select coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  into v_cc, v_yr
  from team_default_scope(p_lens_team_id) d;

  select array_agg(distinct te.provider_name)
         || array[(select name from teams where lens_team_id = p_lens_team_id)]
  into v_match_names
  from team_external_ids te
  where te.lens_team_id = p_lens_team_id and te.provider_name is not null;

  with md as (
    select
      m.lens_match_id,
      -- Which side is home, so pass share can be split correctly.
      (select te.lens_team_id
         from team_external_ids te
        where te.provider_name = m.home_team
        limit 1) as home_lens,
      max(case when x.provider = 'understat' then x.external_id end) as us_id,
      max(case when x.provider = 'whoscored' then x.external_id end) as ws_id
    from matches m
    join competitions c on c.competition_id = m.competition_id
    join seasons s on s.season_id = m.season_id
    left join match_external_ids x on x.lens_match_id = m.lens_match_id
    where (m.home_team = any(v_match_names) or m.away_team = any(v_match_names))
      and c.code = v_cc
      and s.start_year = v_yr
      -- Unplayed fixtures have nothing to expand.
      and m.home_score is not null
      and m.away_score is not null
    group by m.lens_match_id, m.home_team
  ),
  us as (
    select
      md.lens_match_id,
      count(*) filter (where s.side = 'h') as shots_h,
      count(*) filter (where s.side = 'a') as shots_a,
      round(coalesce(sum(s.xg) filter (where s.side = 'h'), 0)::numeric, 2) as xg_h,
      round(coalesce(sum(s.xg) filter (where s.side = 'a'), 0)::numeric, 2) as xg_a
    from md
    join raw_understat_shots_players s on s.match_id_us = md.us_id
    group by md.lens_match_id
  ),
  goals as (
    select
      md.lens_match_id,
      jsonb_agg(
        jsonb_build_object(
          'minute', s.minute,
          -- See the own-goal note at the top of this migration.
          'side', case
                    when s.result = 'OwnGoal'
                      then case when s.side = 'h' then 'away' else 'home' end
                    else case when s.side = 'h' then 'home' else 'away' end
                  end,
          'player_name', pl.name,
          'is_own_goal', (s.result = 'OwnGoal')
        )
        order by s.minute
      ) as goals
    from md
    join raw_understat_shots_players s
      on s.match_id_us = md.us_id and s.result in ('Goal', 'OwnGoal')
    left join player_external_ids pei
      on pei.provider = 'understat' and pei.external_id = s.player_id_us
    left join players pl on pl.lens_player_id = pei.lens_player_id
    group by md.lens_match_id
  ),
  poss as (
    select
      md.lens_match_id,
      round(
        100.0 * count(*) filter (where e.event_type = 'Pass' and te.lens_team_id = md.home_lens)
        / nullif(count(*) filter (where e.event_type = 'Pass'), 0)
      , 1) as poss_h
    from md
    join raw_whoscored_events_players e on e.match_id_ws = md.ws_id
    left join team_external_ids te
      on te.provider = 'whoscored' and te.provider_name = e.team_name_ws
    group by md.lens_match_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'lens_match_id',    md.lens_match_id,
    'possession_home',  p.poss_h,
    'possession_away',  case when p.poss_h is null then null else round(100 - p.poss_h, 1) end,
    'shots_home',       coalesce(u.shots_h, 0),
    'shots_away',       coalesce(u.shots_a, 0),
    'xg_home',          u.xg_h,
    'xg_away',          u.xg_a,
    'goals',            coalesce(g.goals, '[]'::jsonb)
  )), '[]'::jsonb)
  into v_result
  from md
  left join us   u on u.lens_match_id = md.lens_match_id
  left join goals g on g.lens_match_id = md.lens_match_id
  left join poss p on p.lens_match_id = md.lens_match_id;

  return v_result;
end;
$function$;

grant execute on function public.get_team_fixture_details(uuid, text, integer)
  to anon, authenticated, service_role;
