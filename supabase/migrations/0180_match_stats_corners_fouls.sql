-- 0180: match team stats count each corner and each foul once.
--
-- WhoScored records both sides of a corner and of a foul: a CornerAwarded
-- event for the team that wins the corner (outcome Successful) AND one for
-- the team that concedes it (Unsuccessful); a Foul event for the player who
-- fouls (Unsuccessful) AND one for the player fouled (Successful). Counting
-- every event gave each team the total of both, so every match page showed
-- the same corners and fouls for both sides: Manchester City 3-3 Chelsea
-- (2026-12-12) read "corners 18-18, fouls 23-23" against the real 13-5 and
-- 14-9.
--
-- Now a corner counts for the team awarded it (Successful) and a foul for
-- the team that committed it (Unsuccessful). Everything else is unchanged:
-- aerials already count the won side only; tackles, interceptions and
-- clearances are recorded for the team making them.

create or replace function public.get_match_team_stats(p_ws_match_id text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_home_team_match TEXT;
  v_home_ws TEXT;
  v_lens_match_id UUID;
  v_result JSONB;
BEGIN
  SELECT m.home_team, m.lens_match_id INTO v_home_team_match, v_lens_match_id
  FROM match_external_ids ws
  JOIN matches m ON m.lens_match_id = ws.lens_match_id
  WHERE ws.provider = 'whoscored' AND ws.external_id = p_ws_match_id;

  SELECT e.team_name_ws INTO v_home_ws
  FROM (SELECT DISTINCT team_name_ws FROM raw_whoscored_events_players WHERE match_id_ws = p_ws_match_id) e
  JOIN team_external_ids te ON te.provider_name = e.team_name_ws AND te.provider = 'whoscored'
  JOIN teams t ON t.lens_team_id = te.lens_team_id
  WHERE EXISTS (
    SELECT 1 FROM team_external_ids te2
    WHERE te2.lens_team_id = t.lens_team_id AND te2.provider_name = v_home_team_match
  )
  LIMIT 1;

  IF v_home_ws IS NULL THEN
    SELECT e.team_name_ws INTO v_home_ws
    FROM (SELECT DISTINCT team_name_ws FROM raw_whoscored_events_players WHERE match_id_ws = p_ws_match_id) e
    WHERE e.team_name_ws = v_home_team_match
    LIMIT 1;
  END IF;

  WITH
  ws_events AS (
    SELECT
      event_type,
      outcome,
      is_key_pass,
      CASE WHEN team_name_ws = v_home_ws THEN 'home' ELSE 'away' END AS side
    FROM raw_whoscored_events_players
    WHERE match_id_ws = p_ws_match_id
  ),
  ws_agg AS (
    SELECT
      COUNT(*) FILTER (WHERE event_type = 'Pass' AND side = 'home') AS home_passes,
      COUNT(*) FILTER (WHERE event_type = 'Pass' AND side = 'away') AS away_passes,
      COUNT(*) FILTER (WHERE event_type = 'Pass' AND side = 'home' AND outcome = 'Successful') AS home_passes_acc,
      COUNT(*) FILTER (WHERE event_type = 'Pass' AND side = 'away' AND outcome = 'Successful') AS away_passes_acc,
      COUNT(*) FILTER (WHERE is_key_pass = true AND side = 'home') AS home_key_passes,
      COUNT(*) FILTER (WHERE is_key_pass = true AND side = 'away') AS away_key_passes,
      -- The team awarded the corner; the conceding team's twin event is Unsuccessful.
      COUNT(*) FILTER (WHERE event_type = 'CornerAwarded' AND outcome = 'Successful' AND side = 'home') AS home_corners,
      COUNT(*) FILTER (WHERE event_type = 'CornerAwarded' AND outcome = 'Successful' AND side = 'away') AS away_corners,
      COUNT(*) FILTER (WHERE event_type = 'Tackle' AND side = 'home') AS home_tackles,
      COUNT(*) FILTER (WHERE event_type = 'Tackle' AND side = 'away') AS away_tackles,
      COUNT(*) FILTER (WHERE event_type = 'Interception' AND side = 'home') AS home_interceptions,
      COUNT(*) FILTER (WHERE event_type = 'Interception' AND side = 'away') AS away_interceptions,
      -- The team that committed the foul; the fouled player's twin event is Successful.
      COUNT(*) FILTER (WHERE event_type = 'Foul' AND outcome = 'Unsuccessful' AND side = 'home') AS home_fouls,
      COUNT(*) FILTER (WHERE event_type = 'Foul' AND outcome = 'Unsuccessful' AND side = 'away') AS away_fouls,
      COUNT(*) FILTER (WHERE event_type = 'Aerial' AND outcome = 'Successful' AND side = 'home') AS home_aerials,
      COUNT(*) FILTER (WHERE event_type = 'Aerial' AND outcome = 'Successful' AND side = 'away') AS away_aerials,
      COUNT(*) FILTER (WHERE event_type = 'Clearance' AND side = 'home') AS home_clearances,
      COUNT(*) FILTER (WHERE event_type = 'Clearance' AND side = 'away') AS away_clearances
    FROM ws_events
  ),
  us_agg AS (
    SELECT
      COUNT(*) FILTER (WHERE side = 'h') AS home_shots,
      COUNT(*) FILTER (WHERE side = 'a') AS away_shots,
      COUNT(*) FILTER (WHERE side = 'h' AND result IN ('Goal', 'SavedShot')) AS home_sot,
      COUNT(*) FILTER (WHERE side = 'a' AND result IN ('Goal', 'SavedShot')) AS away_sot
    FROM club_shots
    WHERE lens_match_id = v_lens_match_id AND NOT is_own_goal
  )
  SELECT jsonb_build_object(
    'possession_home', ROUND(ws.home_passes::numeric / NULLIF(ws.home_passes + ws.away_passes, 0) * 100, 1),
    'possession_away', ROUND(ws.away_passes::numeric / NULLIF(ws.home_passes + ws.away_passes, 0) * 100, 1),
    'shots_home', COALESCE(us.home_shots, 0),
    'shots_away', COALESCE(us.away_shots, 0),
    'shots_on_target_home', COALESCE(us.home_sot, 0),
    'shots_on_target_away', COALESCE(us.away_sot, 0),
    'passes_home', ws.home_passes,
    'passes_away', ws.away_passes,
    'pass_accuracy_home', ROUND(ws.home_passes_acc::numeric / NULLIF(ws.home_passes, 0) * 100, 1),
    'pass_accuracy_away', ROUND(ws.away_passes_acc::numeric / NULLIF(ws.away_passes, 0) * 100, 1),
    'key_passes_home', ws.home_key_passes,
    'key_passes_away', ws.away_key_passes,
    'corners_home', ws.home_corners,
    'corners_away', ws.away_corners,
    'tackles_home', ws.home_tackles,
    'tackles_away', ws.away_tackles,
    'interceptions_home', ws.home_interceptions,
    'interceptions_away', ws.away_interceptions,
    'fouls_home', ws.home_fouls,
    'fouls_away', ws.away_fouls,
    'aerials_won_home', ws.home_aerials,
    'aerials_won_away', ws.away_aerials,
    'clearances_home', ws.home_clearances,
    'clearances_away', ws.away_clearances
  ) INTO v_result
  FROM ws_agg ws, us_agg us;

  RETURN COALESCE(v_result, '{}'::jsonb);
END;
$function$;

-- create or replace keeps the grants; restated so a fresh database matches.
grant execute on function public.get_match_team_stats(text) to anon, authenticated, service_role;
