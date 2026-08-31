-- Stop a Premier League club being ranked against La Liga.
--
-- The team analytics tab has two league-wide comparison panels -- Press
-- Height and Foul DNA. On Manchester City's page, Press Height read:
--
--   LEAGUE PRESSING TABLE - 2025/26
--   Avg x of successful defensive actions - All 37 teams
--     1  Arsenal          41.6
--     2  Elche CF         40.9
--     3  Manchester City  40.9
--
-- Elche are in La Liga. Hull City, Malaga CF and Coventry City were
-- further down -- clubs that are not in either competition this season.
-- Foul DNA was captioned "Every EPL team" while plotting Barcelona,
-- Sevilla and Real Betis.
--
-- THREE WRONG NUMBERS, NOT ONE
--
-- mv_team_press_height and mv_team_foul_data carry no competition or
-- season columns at all. They aggregate every WhoScored event we hold,
-- for every club, across every season, into one row per club. So:
--
--   the ROSTER is wrong   37 clubs from two leagues and past seasons
--   the VALUES are wrong  each club's avg_x blends 2025/26 with 2026/27
--   the RANK is wrong     rk is a row_number over that mixed pool
--
-- Only the first is visible in a screenshot. The second is the one that
-- quietly makes the panel dishonest: a club's own bar is not the number
-- the caption claims it is, even when you ignore the foreign clubs.
--
-- 0095 scoped the other seven reads in get_team_analytics and left these
-- two alone, reasoning they were "cross-team league leaderboards ... not
-- one of the 7 team-specific reads, and out of scope here". A leaderboard
-- needs scoping more than a team-specific read does, not less -- it is
-- the panel whose entire content is other clubs. Same shape as 0083
-- deferring the scatter's dribble CTE, which turned out to be 92% of the
-- home page's load time (0096).
--
-- THE FIX
--
-- Both views group by (competition_code, season_start_year) alongside the
-- club, and press height's rank becomes a PARTITION over that pair rather
-- than a global row_number. get_team_analytics then filters both to the
-- scope it has already resolved for every other panel, and reads the rank
-- from the same partitioned row.
--
-- The unique index moves to the full key. A club now has one row per
-- competition-season it has played in, so lens_team_id alone is no longer
-- unique -- and REFRESH MATERIALIZED VIEW CONCURRENTLY requires a unique
-- index to exist, so it has to be replaced rather than dropped.
--
-- Both views are refreshed by refresh_all_caches() in the daily pipeline;
-- that call site does not change.
--
-- TWO UNSCOPED JOINS IN THE PASS NETWORK, WHILE HERE
--
-- The pass network's LEFT JOINs onto v_display_us_profiles (for minutes,
-- which pick the top 11) and v_display_ws_profiles (for names) matched on
-- player id alone. A player with a profile row in two competitions -- any
-- summer move between the leagues we cover -- matched both, duplicating
-- him in the CTE and letting the wrong competition's minutes decide who
-- makes the XI. Both now filter on the resolved competition. Not what the
-- screenshots showed, but the same defect in the same function.
--
-- team_analytics_cache is truncated at the end. It stores the rendered
-- JSONB per team, so every cached row still holds the 37-club table --
-- the fix would otherwise not appear until each entry aged past its
-- 12-hour TTL. It is a cache; it repopulates on first request.

-- ── press height ────────────────────────────────────────────────────────

drop materialized view if exists public.mv_team_press_height cascade;

create materialized view public.mv_team_press_height as
with all_teams_ws as (
  select t.lens_team_id,
         t.name as team_name,
         t.badge_url,
         array_agg(distinct te.provider_name)
           filter (where te.provider = 'whoscored' and te.provider_name is not null)
           as ws_names
  from teams t
  left join team_external_ids te on te.lens_team_id = t.lens_team_id
  group by t.lens_team_id, t.name, t.badge_url
),
press as (
  select atw.lens_team_id,
         atw.team_name,
         atw.badge_url,
         e.competition_code,
         e.season_start_year,
         avg(e.x) as avg_x
  from all_teams_ws atw
  join raw_whoscored_events_players e on e.team_name_ws = any(atw.ws_names)
  where e.event_type in ('Tackle', 'Interception', 'BallRecovery')
    and e.outcome = 'Successful'
    and e.competition_code is not null
    and e.season_start_year is not null
  group by atw.lens_team_id, atw.team_name, atw.badge_url,
           e.competition_code, e.season_start_year
)
select lens_team_id,
       team_name,
       badge_url,
       competition_code,
       season_start_year,
       round(avg_x::numeric, 1) as avg_x,
       row_number() over (
         partition by competition_code, season_start_year
         order by avg_x desc
       ) as rk
from press;

create unique index idx_mv_press_height_team
  on public.mv_team_press_height (lens_team_id, competition_code, season_start_year);

comment on materialized view public.mv_team_press_height is
  'Average x of successful defensive actions per club, per competition-season, with rank within that competition-season. Scoped in 0100: it previously blended every competition and season into one row per club, so a Premier League page ranked itself against La Liga clubs and relegated sides, and each club''s own average mixed seasons together.';

-- ── foul data ───────────────────────────────────────────────────────────

drop materialized view if exists public.mv_team_foul_data cascade;

create materialized view public.mv_team_foul_data as
with all_teams_ws as (
  select t.lens_team_id,
         t.name as team_name,
         t.badge_url,
         array_agg(distinct te.provider_name)
           filter (where te.provider = 'whoscored' and te.provider_name is not null)
           as ws_names
  from teams t
  left join team_external_ids te on te.lens_team_id = t.lens_team_id
  group by t.lens_team_id, t.name, t.badge_url
),
fouls as (
  select atw.lens_team_id,
         atw.team_name,
         atw.badge_url,
         e.competition_code,
         e.season_start_year,
         count(*) as fouls,
         avg(e.x) as avg_x
  from all_teams_ws atw
  join raw_whoscored_events_players e on e.team_name_ws = any(atw.ws_names)
  where e.event_type = 'Foul'
    and e.competition_code is not null
    and e.season_start_year is not null
  group by atw.lens_team_id, atw.team_name, atw.badge_url,
           e.competition_code, e.season_start_year
)
select lens_team_id,
       team_name,
       badge_url,
       competition_code,
       season_start_year,
       fouls,
       round(avg_x::numeric, 1) as avg_x
from fouls;

create unique index idx_mv_foul_data_team
  on public.mv_team_foul_data (lens_team_id, competition_code, season_start_year);

comment on materialized view public.mv_team_foul_data is
  'Foul volume and average foul height per club, per competition-season. Scoped in 0100 for the same reason as mv_team_press_height: the Foul DNA scatter was captioned "Every EPL team" while plotting Barcelona, Sevilla and Real Betis.';

grant select on public.mv_team_press_height to anon, authenticated;
grant select on public.mv_team_foul_data to anon, authenticated;

-- ── read them scoped ────────────────────────────────────────────────────

create or replace function public.get_team_analytics(
  p_lens_team_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns jsonb
language plpgsql
security definer
set statement_timeout to '90s'
as $function$
DECLARE
  v_ws_names TEXT[];
  v_team_name TEXT;
  v_chance JSONB;
  v_goal_timing JSONB;
  v_press JSONB;
  v_foul JSONB;
  v_pass_net JSONB;
  v_pressing_zones JSONB;
  v_press_rank INT;
  v_cached JSONB;
  v_cc text;
  v_yr integer;
BEGIN
  SELECT coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  INTO v_cc, v_yr
  FROM team_default_scope(p_lens_team_id) d;

  SELECT analytics INTO v_cached
  FROM team_analytics_cache
  WHERE lens_team_id = p_lens_team_id
    AND competition_code = v_cc
    AND season_start_year = v_yr
    AND refreshed_at > now() - INTERVAL '12 hours';

  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  SELECT t.name INTO v_team_name FROM teams t WHERE t.lens_team_id = p_lens_team_id;

  SELECT ARRAY_AGG(DISTINCT te.provider_name)
  INTO v_ws_names
  FROM team_external_ids te
  WHERE te.lens_team_id = p_lens_team_id AND te.provider = 'whoscored' AND te.provider_name IS NOT NULL;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'x', e.x, 'y', e.y,
    'event_type', CASE WHEN e.is_shot_assist THEN 'shot_assist' ELSE 'key_pass' END
  )), '[]'::jsonb)
  INTO v_chance
  FROM raw_whoscored_events_players e
  WHERE e.team_name_ws = ANY(v_ws_names)
    AND e.competition_code = v_cc AND e.season_start_year = v_yr
    AND (e.is_key_pass = true OR e.is_shot_assist = true)
    AND e.x IS NOT NULL AND e.y IS NOT NULL;

  WITH goal_bands AS (
    SELECT
      CASE
        WHEN m_goal.minute <= 15 THEN '0-15'
        WHEN m_goal.minute <= 30 THEN '15-30'
        WHEN m_goal.minute <= 45 THEN '30-45'
        WHEN m_goal.minute <= 60 THEN '45-60'
        WHEN m_goal.minute <= 75 THEN '60-75'
        WHEN m_goal.minute <= 90 THEN '75-90'
        ELSE '90+'
      END AS band,
      CASE WHEN m_goal.team_name_ws = ANY(v_ws_names) THEN 'for' ELSE 'against' END AS side
    FROM raw_whoscored_events_players m_goal
    WHERE m_goal.is_goal = true
      AND m_goal.competition_code = v_cc AND m_goal.season_start_year = v_yr
      AND m_goal.match_id_ws IN (
        SELECT DISTINCT e2.match_id_ws FROM raw_whoscored_events_players e2
        WHERE e2.team_name_ws = ANY(v_ws_names)
          AND e2.competition_code = v_cc AND e2.season_start_year = v_yr
      )
  ),
  bands_agg AS (
    SELECT band,
      COUNT(*) FILTER (WHERE side = 'for') AS goals_for,
      COUNT(*) FILTER (WHERE side = 'against') AS goals_against
    FROM goal_bands
    GROUP BY band
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'band', b.band, 'goals_for', b.goals_for, 'goals_against', b.goals_against
  ) ORDER BY CASE b.band
    WHEN '0-15' THEN 1 WHEN '15-30' THEN 2 WHEN '30-45' THEN 3
    WHEN '45-60' THEN 4 WHEN '60-75' THEN 5 WHEN '75-90' THEN 6 ELSE 7 END
  ), '[]'::jsonb)
  INTO v_goal_timing
  FROM bands_agg b;

  -- Scoped in 0100: both of these are league-wide comparison panels, so
  -- an unscoped read put other competitions' clubs in the table.
  SELECT
    COALESCE(jsonb_agg(jsonb_build_object(
      'team_name', ph.team_name, 'avg_x', ph.avg_x, 'badge_url', ph.badge_url
    ) ORDER BY ph.avg_x DESC), '[]'::jsonb),
    (SELECT ph2.rk FROM mv_team_press_height ph2
      WHERE ph2.lens_team_id = p_lens_team_id
        AND ph2.competition_code = v_cc
        AND ph2.season_start_year = v_yr)
  INTO v_press, v_press_rank
  FROM mv_team_press_height ph
  WHERE ph.competition_code = v_cc AND ph.season_start_year = v_yr;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'team_name', fd.team_name, 'fouls', fd.fouls, 'avg_x', fd.avg_x, 'badge_url', fd.badge_url
  ) ORDER BY fd.fouls DESC), '[]'::jsonb)
  INTO v_foul
  FROM mv_team_foul_data fd
  WHERE fd.competition_code = v_cc AND fd.season_start_year = v_yr;

  WITH player_passes AS (
    SELECT e.player_id_ws,
      AVG(e.x) AS avg_x, AVG(e.y) AS avg_y,
      COUNT(*) AS passes
    FROM raw_whoscored_events_players e
    WHERE e.team_name_ws = ANY(v_ws_names) AND e.event_type = 'Pass'
      AND e.competition_code = v_cc AND e.season_start_year = v_yr
      AND e.x IS NOT NULL AND e.y IS NOT NULL
    GROUP BY e.player_id_ws
    HAVING COUNT(*) >= 30
  ),
  player_minutes AS (
    SELECT
      pp.player_id_ws, pp.avg_x, pp.avg_y, pp.passes,
      COALESCE(us.minutes_us, 0) AS minutes
    FROM player_passes pp
    LEFT JOIN player_external_ids pe_ws
      ON pe_ws.provider = 'whoscored' AND pe_ws.external_id = pp.player_id_ws
    LEFT JOIN player_external_ids pe_us
      ON pe_us.provider = 'understat' AND pe_us.lens_player_id = pe_ws.lens_player_id
    LEFT JOIN v_display_us_profiles us
      ON us.player_id_us = pe_us.external_id
     AND us.competition_code = v_cc
  ),
  top_passers AS (
    SELECT * FROM player_minutes ORDER BY minutes DESC, passes DESC LIMIT 11
  ),
  pass_pairs AS (
    SELECT e1.player_id_ws AS from_id, e2.player_id_ws AS to_id, COUNT(*) AS cnt
    FROM raw_whoscored_events_players e1
    JOIN raw_whoscored_events_players e2
      ON e1.match_id_ws = e2.match_id_ws
      AND e1.event_type = 'Pass' AND e1.outcome = 'Successful'
      AND e2.event_type IN ('Pass', 'BallTouch', 'TakeOn', 'Goal', 'SavedShot', 'MissedShots', 'ShotOnPost')
      AND e2.team_name_ws = e1.team_name_ws
      AND e2.player_id_ws != e1.player_id_ws
      AND e2.minute = e1.minute
      AND ABS(COALESCE(e2.second,0) - COALESCE(e1.second,0)) <= 5
      AND ABS(e2.x - e1.end_x) < 10 AND ABS(e2.y - e1.end_y) < 10
    WHERE e1.team_name_ws = ANY(v_ws_names)
      AND e1.competition_code = v_cc AND e1.season_start_year = v_yr
      AND e2.competition_code = v_cc AND e2.season_start_year = v_yr
      AND e1.player_id_ws IN (SELECT player_id_ws FROM top_passers)
      AND e2.player_id_ws IN (SELECT player_id_ws FROM top_passers)
    GROUP BY e1.player_id_ws, e2.player_id_ws
    HAVING COUNT(*) >= 5
  ),
  enriched_players AS (
    SELECT
      tp.player_id_ws,
      COALESCE(p.name, ws.name_ws, tp.player_id_ws) AS name,
      COALESCE(p.last_name, SPLIT_PART(COALESCE(p.name, ws.name_ws), ' ', 2)) AS short_name,
      ROUND(tp.avg_x::numeric, 1) AS avg_x,
      ROUND(tp.avg_y::numeric, 1) AS avg_y,
      tp.passes
    FROM top_passers tp
    LEFT JOIN player_external_ids pe ON pe.provider = 'whoscored' AND pe.external_id = tp.player_id_ws
    LEFT JOIN players p ON p.lens_player_id = pe.lens_player_id
    LEFT JOIN v_display_ws_profiles ws ON ws.player_id_ws = tp.player_id_ws
     AND ws.competition_code = v_cc
  )
  SELECT jsonb_build_object(
    'players', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'player_id', ep.player_id_ws, 'name', ep.name, 'short_name', ep.short_name,
      'avg_x', ep.avg_x, 'avg_y', ep.avg_y, 'passes', ep.passes
    )) FROM enriched_players ep), '[]'::jsonb),
    'connections', COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'from_id', pp.from_id, 'to_id', pp.to_id, 'count', pp.cnt
    )) FROM pass_pairs pp), '[]'::jsonb)
  ) INTO v_pass_net;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'x', e.x, 'y', e.y, 'event_type', e.event_type
  )), '[]'::jsonb)
  INTO v_pressing_zones
  FROM raw_whoscored_events_players e
  WHERE e.team_name_ws = ANY(v_ws_names)
    AND e.competition_code = v_cc AND e.season_start_year = v_yr
    AND e.event_type IN ('Tackle', 'Interception', 'BallRecovery')
    AND e.outcome = 'Successful'
    AND e.x IS NOT NULL AND e.y IS NOT NULL;

  v_cached := jsonb_build_object(
    'chance_creation', v_chance,
    'goal_timing', v_goal_timing,
    'press_height', v_press,
    'foul_data', v_foul,
    'pass_network', v_pass_net,
    'pressing_zones', v_pressing_zones,
    'press_rank', COALESCE(v_press_rank, 0)
  );

  INSERT INTO team_analytics_cache (lens_team_id, competition_code, season_start_year, analytics, refreshed_at)
  VALUES (p_lens_team_id, v_cc, v_yr, v_cached, now())
  ON CONFLICT (lens_team_id, competition_code, season_start_year) DO UPDATE
    SET analytics = EXCLUDED.analytics, refreshed_at = now();

  RETURN v_cached;
END;
$function$;

grant execute on function public.get_team_analytics(uuid, text, integer) to anon, authenticated;

-- Every cached row still holds the unscoped 37-club table.
truncate table team_analytics_cache;
