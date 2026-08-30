-- ============================================================
-- Scope get_team_analytics and get_team_formation (PR #190 §3)
--
-- get_team_analytics referenced raw_whoscored_events_players 7 times
-- with no season/competition filter: chance creation (1), goal timing
-- (2: the goal-band query + its own match-id subquery), pass network
-- (3: player_passes + pass_pairs' two sides), pressing zones (1).
-- get_team_formation had the same problem (1 reference, in its
-- player_positions CTE). Both already carry competition_code/
-- season_start_year directly on raw_whoscored_events_players (the same
-- columns get_player_seasons and the player-scoped RPCs filter on), so
-- this is a straight column filter -- no join through matches needed.
--
-- mv_team_press_height / mv_team_foul_data are untouched: those are
-- cross-team league leaderboards (refreshed by refresh_all_caches()),
-- not one of the 7 team-specific reads, and out of scope here.
--
-- get_team_analytics' cache read/write now keys on the composite
-- (lens_team_id, competition_code, season_start_year) added in 0094.
--
-- get_team_formation has no live frontend caller today (confirmed: not
-- referenced anywhere in frontend/ or backend/ -- the frontend's
-- getTeamFormation() wrapper actually calls a different function,
-- get_team_latest_formation, which stays untouched since "latest match"
-- is inherently single-season). Fixed here anyway per the PR's explicit
-- ask; no frontend wiring added for it since nothing calls it.
-- ============================================================

drop function if exists public.get_team_analytics(uuid);
drop function if exists public.get_team_formation(uuid);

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

  -- Check cache first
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

  -- 1. CHANCE CREATION (team-specific, uses index)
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

  -- 2. GOAL TIMING (team-specific)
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

  -- 3. PRESS HEIGHT — reads from the pre-computed materialized view
  -- (cross-team leaderboard, not part of the 7 scoped reads above)
  SELECT
    COALESCE(jsonb_agg(jsonb_build_object(
      'team_name', ph.team_name, 'avg_x', ph.avg_x, 'badge_url', ph.badge_url
    ) ORDER BY ph.avg_x DESC), '[]'::jsonb),
    (SELECT ph2.rk FROM mv_team_press_height ph2 WHERE ph2.lens_team_id = p_lens_team_id)
  INTO v_press, v_press_rank
  FROM mv_team_press_height ph;

  -- 4. FOUL DATA — reads from the pre-computed materialized view
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'team_name', fd.team_name, 'fouls', fd.fouls, 'avg_x', fd.avg_x, 'badge_url', fd.badge_url
  ) ORDER BY fd.fouls DESC), '[]'::jsonb)
  INTO v_foul
  FROM mv_team_foul_data fd;

  -- 5. PASS NETWORK (team-specific, expensive self-join — kept as-is)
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

  -- 6. PRESSING ZONES (team-specific)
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

  -- Build result
  v_cached := jsonb_build_object(
    'chance_creation', v_chance,
    'goal_timing', v_goal_timing,
    'press_height', v_press,
    'foul_data', v_foul,
    'pass_network', v_pass_net,
    'pressing_zones', v_pressing_zones,
    'press_rank', COALESCE(v_press_rank, 0)
  );

  -- Store in cache for next call
  INSERT INTO team_analytics_cache (lens_team_id, competition_code, season_start_year, analytics, refreshed_at)
  VALUES (p_lens_team_id, v_cc, v_yr, v_cached, now())
  ON CONFLICT (lens_team_id, competition_code, season_start_year) DO UPDATE
    SET analytics = EXCLUDED.analytics, refreshed_at = now();

  RETURN v_cached;
END;
$function$;

create or replace function public.get_team_formation(
  p_lens_team_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns jsonb
language plpgsql
security definer
as $function$
DECLARE
  v_result JSONB;
  v_ws_names TEXT[];
  v_cc text;
  v_yr integer;
BEGIN
  SELECT coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  INTO v_cc, v_yr
  FROM team_default_scope(p_lens_team_id) d;

  -- Get all WhoScored team names for this team
  SELECT ARRAY_AGG(DISTINCT te.provider_name)
  INTO v_ws_names
  FROM team_external_ids te
  WHERE te.lens_team_id = p_lens_team_id
    AND te.provider = 'whoscored'
    AND te.provider_name IS NOT NULL;

  IF v_ws_names IS NULL THEN RETURN '[]'::jsonb; END IF;

  WITH player_positions AS (
    -- Average position per player from all events (only pass/touch type events to get positional data)
    SELECT
      e.player_id_ws,
      AVG(e.x) AS avg_x,
      AVG(e.y) AS avg_y,
      COUNT(*) AS event_count,
      COUNT(*) FILTER (WHERE e.is_goal) AS goals,
      COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.is_key_pass) AS assists_approx
    FROM raw_whoscored_events_players e
    WHERE e.team_name_ws = ANY(v_ws_names)
      AND e.competition_code = v_cc AND e.season_start_year = v_yr
      AND e.x IS NOT NULL AND e.y IS NOT NULL
      AND e.event_type IN ('Pass', 'BallTouch', 'TakeOn', 'Tackle', 'Aerial', 'Clearance', 'Interception', 'MissedShots', 'SavedShot', 'ShotOnPost', 'Goal')
    GROUP BY e.player_id_ws
    HAVING COUNT(*) >= 50  -- minimum events threshold
  ),
  top11 AS (
    SELECT pp.*
    FROM player_positions pp
    ORDER BY pp.event_count DESC
    LIMIT 11
  ),
  enriched AS (
    SELECT
      p.lens_player_id,
      p.name,
      COALESCE(p.last_name, SPLIT_PART(p.name, ' ', 2), p.name) AS short_name,
      COALESCE(p.position, ws.positions_ws, 'Unknown') AS position_tag,
      t.avg_x,
      t.avg_y,
      p.photo_url,
      p.cutout_url,
      COALESCE(us.goals_us, 0) AS goals,
      COALESCE(us.assists_us, 0) AS assists,
      ws.overall_rating_ws AS rating
    FROM top11 t
    JOIN player_external_ids pe ON pe.provider = 'whoscored' AND pe.external_id = t.player_id_ws
    JOIN players p ON p.lens_player_id = pe.lens_player_id
    LEFT JOIN v_display_ws_profiles ws ON ws.player_id_ws = t.player_id_ws
    LEFT JOIN player_external_ids pe_us ON pe_us.lens_player_id = p.lens_player_id AND pe_us.provider = 'understat'
    LEFT JOIN v_display_us_profiles us ON us.player_id_us = pe_us.external_id
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'lens_player_id', e.lens_player_id,
      'name', e.name,
      'short_name', e.short_name,
      'position_tag', e.position_tag,
      'avg_x', ROUND(e.avg_x::numeric, 1),
      'avg_y', ROUND(e.avg_y::numeric, 1),
      'photo_url', e.photo_url,
      'cutout_url', e.cutout_url,
      'goals', e.goals,
      'assists', e.assists,
      'rating', e.rating
    )
  ), '[]'::jsonb) INTO v_result
  FROM enriched e;

  RETURN v_result;
END;
$function$;

grant execute on function public.get_team_analytics(uuid, text, integer) to anon, authenticated;
grant execute on function public.get_team_formation(uuid, text, integer) to anon, authenticated;
