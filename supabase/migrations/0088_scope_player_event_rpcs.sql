-- Scope the player page's event visualisations to one season.
--
-- Part 1 of 2. These six read raw_whoscored_events_players and had no season
-- filter, so every one of them has been rendering 2025/26 and 2026/27 on the
-- same canvas. See 0087 for the numbers and the reasoning behind
-- player_default_scope().
--
-- THE PATTERN, ONCE, SO THE SIX DIFFS READ THE SAME
--
--   with scope as (
--     select coalesce(p_competition_code,  d.competition_code)  as cc,
--            coalesce(p_season_start_year, d.season_start_year) as yr
--     from (values (1)) v(dummy)
--     left join lateral player_default_scope(p_lens_player_id) d on true
--   )
--
-- The LEFT JOIN LATERAL is load-bearing. A plain `from player_default_scope(...)`
-- returns no rows for a player we hold no events for, the CTE comes back empty,
-- and the cross join below silently drops everything -- including the case
-- where the caller passed an explicit competition and season and deserves a
-- real answer. Joining against a one-row VALUES guarantees exactly one scope
-- row, so explicit arguments always win and only a genuinely unknown scope
-- yields nulls (which then match nothing, correctly).
--
-- Both parameters default to NULL meaning "this player's most recent season",
-- never "all seasons". A caller that forgets them gets the right shape of
-- answer for a possibly-wrong season, which is visible on the page. The
-- alternative -- null meaning unfiltered -- would silently restore the exact
-- bug this migration exists to remove.

-- DROP FIRST, DO NOT RELY ON "OR REPLACE"
--
-- Adding a defaulted argument does NOT replace a function -- it creates a
-- second overload alongside it. get_player_heatmap(uuid) and
-- get_player_heatmap(uuid, text, integer) would then both be candidates for
-- the frontend's single-argument call, and Postgres refuses it outright:
-- "function get_player_heatmap(uuid) is not unique". Every one of these pages
-- would 500 the moment the migration landed.

drop function if exists public.get_player_heatmap(uuid);
drop function if exists public.get_player_touch_events(uuid);
drop function if exists public.get_player_passes(uuid);
drop function if exists public.get_player_defensive_actions(uuid);
drop function if exists public.get_goalkeeper_events(uuid);
drop function if exists public.get_player_long_ball_stats(uuid);

-- --- 1. get_player_heatmap ------------------------------------------------

create or replace function public.get_player_heatmap(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(grid_x integer, grid_y integer, count integer)
language sql
stable security definer
set search_path to 'public'
as $function$
  with scope as (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  )
  SELECT
    (FLOOR(e.x / 5)::int * 5) AS grid_x,
    (FLOOR(e.y / 5)::int * 5) AS grid_y,
    COUNT(*)::int AS count
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.external_id = e.player_id_ws
   AND pei.provider = 'whoscored'
  CROSS JOIN scope s
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr
    AND e.event_type NOT IN (
      'SubstitutionOn','SubstitutionOff',
      'FormationChange','FormationSet',
      'Start','End','Card'
    )
  GROUP BY grid_x, grid_y;
$function$;

-- --- 2. get_player_touch_events -------------------------------------------

create or replace function public.get_player_touch_events(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(x double precision, y double precision, event_type text, outcome text, minute integer, is_key_pass boolean, is_progressive boolean, home_team text, away_team text, match_date date)
language sql
stable security definer
set search_path to 'public'
as $function$
  with scope as (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  )
  SELECT
    e.x, e.y, e.event_type, e.outcome, e.minute,
    e.is_key_pass, e.is_progressive,
    m.home_team, m.away_team, m.match_date
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.external_id = e.player_id_ws
   AND pei.provider = 'whoscored'
  CROSS JOIN scope s
  LEFT JOIN match_external_ids mei
    ON mei.external_id = e.match_id_ws
   AND mei.provider = 'whoscored'
  LEFT JOIN matches m
    ON m.lens_match_id = mei.lens_match_id
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr
    AND e.event_type NOT IN (
      'SubstitutionOn','SubstitutionOff',
      'FormationChange','FormationSet',
      'Start','End','Card',
      'OffsideGiven','OffsidePass','OffsideProvoked'
    )
    AND e.x IS NOT NULL
    AND e.y IS NOT NULL
  ORDER BY e.minute, e.second
  LIMIT 10000;
$function$;

-- --- 3. get_player_passes -------------------------------------------------

create or replace function public.get_player_passes(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(x double precision, y double precision, end_x double precision, end_y double precision, minute integer, outcome text, is_key_pass boolean, is_progressive boolean, home_team text, away_team text, match_date date)
language sql
stable security definer
set search_path to 'public'
as $function$
  with scope as (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  )
  SELECT
    e.x, e.y, e.end_x, e.end_y, e.minute, e.outcome,
    COALESCE(e.is_key_pass, false),
    COALESCE(e.is_progressive, false),
    m.home_team, m.away_team, m.match_date
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.external_id = e.player_id_ws
   AND pei.provider = 'whoscored'
  CROSS JOIN scope s
  JOIN match_external_ids mei
    ON mei.external_id = e.match_id_ws
   AND mei.provider = 'whoscored'
  JOIN matches m
    ON m.lens_match_id = mei.lens_match_id
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr
    AND e.event_type = 'Pass'
    AND e.end_x IS NOT NULL
    AND e.end_y IS NOT NULL
  ORDER BY e.minute ASC
  LIMIT 10000;
$function$;

-- --- 4. get_player_defensive_actions --------------------------------------

create or replace function public.get_player_defensive_actions(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(x double precision, y double precision, event_type text, outcome text, minute integer, home_team text, away_team text, match_date date)
language sql
stable security definer
set search_path to 'public'
as $function$
  with scope as (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  )
  SELECT
    e.x, e.y, e.event_type, e.outcome, e.minute,
    m.home_team, m.away_team, m.match_date
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.provider = 'whoscored'
   AND pei.external_id = e.player_id_ws::TEXT
  CROSS JOIN scope s
  JOIN match_external_ids mei
    ON mei.external_id = e.match_id_ws
   AND mei.provider = 'whoscored'
  JOIN matches m
    ON m.lens_match_id = mei.lens_match_id
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr
    AND e.event_type IN ('Tackle', 'Interception', 'BallRecovery', 'Aerial', 'Clearance')
  ORDER BY e.minute;
$function$;

-- --- 5. get_goalkeeper_events ---------------------------------------------

create or replace function public.get_goalkeeper_events(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(x numeric, y numeric, event_type text, outcome text, minute smallint)
language sql
stable security definer
set search_path to 'public'
as $function$
  with scope as (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  )
  SELECT e.x, e.y, e.event_type, e.outcome, e.minute
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.provider = 'whoscored'
   AND pei.external_id = e.player_id_ws::TEXT
  CROSS JOIN scope s
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr
    AND e.event_type IN ('Save', 'Claim', 'KeeperSweeper', 'Punch', 'KeeperPickup', 'Smother')
  ORDER BY e.minute;
$function$;

-- --- 6. get_player_long_ball_stats ----------------------------------------

create or replace function public.get_player_long_ball_stats(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(total_long_balls integer, successful_long_balls integer)
language sql
stable security definer
set search_path to 'public'
as $function$
  WITH scope AS (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  ),
  pass_events AS (
    SELECT
      ev.outcome,
      SQRT(POWER(ev.end_x - ev.x, 2) + POWER(ev.end_y - ev.y, 2)) AS distance
    FROM raw_whoscored_events_players ev
    JOIN player_external_ids pei
      ON pei.external_id = ev.player_id_ws
     AND pei.provider = 'whoscored'
     AND pei.lens_player_id = p_lens_player_id
    CROSS JOIN scope s
    WHERE ev.event_type = 'Pass'
      AND ev.competition_code = s.cc
      AND ev.season_start_year = s.yr
      AND ev.x IS NOT NULL AND ev.y IS NOT NULL
      AND ev.end_x IS NOT NULL AND ev.end_y IS NOT NULL
  )
  SELECT
    COUNT(*) FILTER (WHERE distance >= 30)::int,
    COUNT(*) FILTER (WHERE distance >= 30 AND outcome = 'Successful')::int
  FROM pass_events;
$function$;

grant execute on function public.get_player_heatmap(uuid, text, integer)            to anon, authenticated;
grant execute on function public.get_player_touch_events(uuid, text, integer)       to anon, authenticated;
grant execute on function public.get_player_passes(uuid, text, integer)             to anon, authenticated;
grant execute on function public.get_player_defensive_actions(uuid, text, integer)  to anon, authenticated;
grant execute on function public.get_goalkeeper_events(uuid, text, integer)         to anon, authenticated;
grant execute on function public.get_player_long_ball_stats(uuid, text, integer)    to anon, authenticated;
