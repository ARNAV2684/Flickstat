-- Scope the WhoScored profile join to the competition being asked about.
--
-- SYMPTOM
--
-- CI and `npm run build` both died prerendering a league hub:
--
--   getTopScorers RPC failed: canceling statement due to statement timeout
--   getGameweekTopGoalkeeper RPC failed: canceling statement due to ...
--   Error occurred prerendering page "/leagues/premier-league"
--
-- CAUSE
--
-- Every one of these functions takes p_competition_code, applies it to the
-- Understat profile join, and then joins the WhoScored profiles with no
-- competition filter at all:
--
--   JOIN      v_display_us_profiles us ON ... AND us.competition_code = p_competition_code
--   LEFT JOIN v_display_ws_profiles ws ON ws.player_id_ws = pei_ws.external_id
--
-- Both views are the same shape: raw profiles joined to each competition's
-- display season. With a constant competition code the planner turns that into
-- an index condition on (season_start_year, competition_code). Without one it
-- can only use the leading column, so it walks every competition's profiles
-- for that season and discards the rest as a join filter -- once per outer
-- row.
--
-- Measured on get_top_scorers('LALIGA'):
--
--   before   752ms   392,646 shared buffers   187,552 rows removed by filter
--   after    137ms   106,971 shared buffers    96,877 rows removed by filter
--
-- 5.5x, and the remaining cost is the same shape one league smaller. On its
-- own that is merely slow. Under `next build`, which prerenders 320 pages
-- across 7 workers against a role with statement_timeout=3s, it is the
-- difference between a green build and a red one.
--
-- ALSO A LATENT CORRECTNESS BUG
--
-- Today no player has a WhoScored profile in two covered competitions in the
-- same season, so the unscoped join happens to pick the right row. That holds
-- only by luck. The moment one does -- a January move between the Premier
-- League and La Liga, or simply Bundesliga/Serie A/Ligue 1 landing -- the join
-- starts returning two rows per player, duplicating them in the list and
-- attaching whichever rating sorted first. Scoping it fixes that before it
-- can happen rather than after someone notices a duplicate in the top ten.
--
-- WHAT IS NOT TOUCHED
--
-- Six other functions join this view unscoped too: get_player_by_slug,
-- get_team_analytics, get_team_formation, get_team_latest_formation,
-- get_team_squad and search_players. None of them takes a competition
-- argument -- they are cross-competition by design, since a player page should
-- find the player wherever they played. Adding a scope there would change
-- behaviour, not fix it, so they are deliberately left alone.

-- --- 1. get_top_scorers --------------------------------------------------
--
-- Also gains an explicit statement_timeout. It is the single heaviest query on
-- the league hub and it is the one that has actually failed CI; a ceiling well
-- above its real cost stops an unrelated traffic spike from taking the build
-- down again. 15s against a 137ms query is insurance, not headroom to grow
-- into.

create or replace function public.get_top_scorers(lim integer default 20, p_competition_code text default 'EPL'::text)
returns table(lens_player_id uuid, name text, normalized_name text, "position" text, nationality text, photo_url text, player_id_us text, player_id_ws text, positions_ws text, team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text, goals_us integer, npg_us integer, assists_us integer, npxg_us numeric, xa_us numeric, key_passes_us integer, xg_chain_us numeric, xg_buildup_us numeric, minutes_us integer, overall_rating_ws numeric, market_value_tm text)
language sql
stable security definer
set statement_timeout to '15s'
as $function$
  SELECT p.lens_player_id, p.name, p.normalized_name, p."position", p.nationality, p.photo_url,
    pei_us.external_id AS player_id_us, pei_ws.external_id AS player_id_ws, ws.positions_ws,
    t.name AS team_name, t.badge_url, t.logo_url, t.colour_primary, t.colour_secondary,
    us.goals_us::int, us.npg_us::int, us.assists_us::int,
    us.npxg_us::numeric, us.xa_us::numeric,
    us.key_passes_us::int, us.xg_chain_us::numeric, us.xg_buildup_us::numeric,
    us.minutes_us::int, ws.overall_rating_ws::numeric, tm.market_value_tm
  FROM players p
  JOIN player_external_ids pei_us ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  JOIN v_display_us_profiles us ON us.player_id_us = pei_us.external_id AND us.competition_code = p_competition_code
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_ws ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  LEFT JOIN v_display_ws_profiles ws ON ws.player_id_ws = pei_ws.external_id
    AND ws.competition_code = p_competition_code
  LEFT JOIN player_external_ids pei_tm ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  WHERE us.goals_us IS NOT NULL
  ORDER BY us.goals_us DESC, us.npxg_us DESC LIMIT lim;
$function$;

-- --- 2. get_top_creators -------------------------------------------------

create or replace function public.get_top_creators(lim integer default 5, p_competition_code text default 'EPL'::text)
returns table(lens_player_id uuid, name text, normalized_name text, "position" text, nationality text, photo_url text, player_id_us text, player_id_ws text, positions_ws text, team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text, goals_us integer, npg_us integer, assists_us integer, npxg_us numeric, xa_us numeric, key_passes_us integer, xg_chain_us numeric, xg_buildup_us numeric, minutes_us integer, overall_rating_ws numeric, market_value_tm text)
language sql
stable security definer
set statement_timeout to '15s'
as $function$
  SELECT p.lens_player_id, p.name, p.normalized_name, p."position", p.nationality, p.photo_url,
    pei_us.external_id AS player_id_us, pei_ws.external_id AS player_id_ws, ws.positions_ws,
    t.name AS team_name, t.badge_url, t.logo_url, t.colour_primary, t.colour_secondary,
    us.goals_us::int, us.npg_us::int, us.assists_us::int,
    us.npxg_us::numeric, us.xa_us::numeric,
    us.key_passes_us::int, us.xg_chain_us::numeric, us.xg_buildup_us::numeric,
    us.minutes_us::int, ws.overall_rating_ws::numeric, tm.market_value_tm
  FROM players p
  JOIN player_external_ids pei_us ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  JOIN v_display_us_profiles us ON us.player_id_us = pei_us.external_id AND us.competition_code = p_competition_code
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_ws ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  LEFT JOIN v_display_ws_profiles ws ON ws.player_id_ws = pei_ws.external_id
    AND ws.competition_code = p_competition_code
  LEFT JOIN player_external_ids pei_tm ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  WHERE us.xa_us IS NOT NULL
  ORDER BY us.xa_us DESC LIMIT lim;
$function$;

-- --- 3. get_top_dribblers ------------------------------------------------
--
-- The dribble_counts CTE is left tournament-wide on purpose: it aggregates
-- TakeOn events, which carry no competition column of their own. Reaching one
-- means joining events -> matches -> season, which is a bigger change than
-- this migration should make while CI is red. Noted as follow-up.

create or replace function public.get_top_dribblers(lim integer default 5, min_minutes integer default 900, p_competition_code text default 'EPL'::text)
returns table(lens_player_id uuid, name text, normalized_name text, "position" text, nationality text, photo_url text, player_id_us text, player_id_ws text, positions_ws text, team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text, goals_us integer, assists_us integer, minutes_us integer, overall_rating_ws numeric, market_value_tm text, dribbles_successful integer, dribbles_attempted integer, dribbles_success_pct numeric)
language sql
stable security definer
set statement_timeout to '15s'
as $function$
  WITH dribble_counts AS (
    SELECT ev.player_id_ws,
      COUNT(*) FILTER (WHERE ev.outcome = 'Successful')::int AS dribbles_successful,
      COUNT(*)::int AS dribbles_attempted
    FROM raw_whoscored_events_players ev WHERE ev.event_type = 'TakeOn' GROUP BY ev.player_id_ws
  )
  SELECT p.lens_player_id, p.name, p.normalized_name, p."position", p.nationality, p.photo_url,
    pei_us.external_id, pei_ws.external_id, ws.positions_ws,
    t.name, t.badge_url, t.logo_url, t.colour_primary, t.colour_secondary,
    us.goals_us::int, us.assists_us::int, us.minutes_us::int,
    ws.overall_rating_ws::numeric, tm.market_value_tm,
    dc.dribbles_successful, dc.dribbles_attempted,
    CASE WHEN dc.dribbles_attempted > 0
      THEN ROUND((dc.dribbles_successful::numeric / dc.dribbles_attempted::numeric) * 100, 1) ELSE 0 END
  FROM players p
  JOIN player_external_ids pei_ws ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  JOIN dribble_counts dc ON dc.player_id_ws = pei_ws.external_id
  LEFT JOIN player_external_ids pei_us ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  LEFT JOIN v_display_us_profiles us ON us.player_id_us = pei_us.external_id AND us.competition_code = p_competition_code
  LEFT JOIN v_display_ws_profiles ws ON ws.player_id_ws = pei_ws.external_id
    AND ws.competition_code = p_competition_code
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_tm ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  WHERE COALESCE(us.minutes_us, 0) >= min_minutes
  ORDER BY dc.dribbles_successful DESC, dc.dribbles_attempted DESC LIMIT lim;
$function$;

-- --- 4. get_top_defensive_workhorses -------------------------------------
--
-- Same note as dribblers: def_counts stays tournament-wide for now.

create or replace function public.get_top_defensive_workhorses(lim integer default 5, min_minutes integer default 1200, p_competition_code text default 'EPL'::text)
returns table(lens_player_id uuid, name text, normalized_name text, "position" text, nationality text, photo_url text, player_id_us text, player_id_ws text, positions_ws text, team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text, goals_us integer, assists_us integer, minutes_us integer, overall_rating_ws numeric, market_value_tm text, def_actions_total integer, tackles integer, interceptions integer, ball_recoveries integer, clearances integer, blocks integer, aerials_won integer)
language sql
stable security definer
set statement_timeout to '15s'
as $function$
  WITH def_counts AS (
    SELECT ev.player_id_ws,
      COUNT(*) FILTER (WHERE ev.event_type = 'Tackle' AND ev.outcome = 'Successful')::int AS tackles,
      COUNT(*) FILTER (WHERE ev.event_type = 'Interception')::int AS interceptions,
      COUNT(*) FILTER (WHERE ev.event_type = 'BallRecovery')::int AS ball_recoveries,
      COUNT(*) FILTER (WHERE ev.event_type = 'Clearance')::int AS clearances,
      COUNT(*) FILTER (WHERE ev.event_type = 'BlockedPass')::int AS blocks,
      COUNT(*) FILTER (WHERE ev.event_type = 'Aerial' AND ev.outcome = 'Successful')::int AS aerials_won
    FROM raw_whoscored_events_players ev
    WHERE ev.event_type IN ('Tackle','Interception','BallRecovery','Clearance','BlockedPass','Aerial')
    GROUP BY ev.player_id_ws
  )
  SELECT p.lens_player_id, p.name, p.normalized_name, p."position", p.nationality, p.photo_url,
    pei_us.external_id, pei_ws.external_id, ws.positions_ws,
    t.name, t.badge_url, t.logo_url, t.colour_primary, t.colour_secondary,
    us.goals_us::int, us.assists_us::int, us.minutes_us::int,
    ws.overall_rating_ws::numeric, tm.market_value_tm,
    (dc.tackles + dc.interceptions + dc.ball_recoveries + dc.clearances + dc.blocks)::int,
    dc.tackles, dc.interceptions, dc.ball_recoveries, dc.clearances, dc.blocks, dc.aerials_won
  FROM players p
  JOIN player_external_ids pei_ws ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  JOIN def_counts dc ON dc.player_id_ws = pei_ws.external_id
  LEFT JOIN player_external_ids pei_us ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  LEFT JOIN v_display_us_profiles us ON us.player_id_us = pei_us.external_id AND us.competition_code = p_competition_code
  LEFT JOIN v_display_ws_profiles ws ON ws.player_id_ws = pei_ws.external_id
    AND ws.competition_code = p_competition_code
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_tm ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  WHERE COALESCE(us.minutes_us, 0) >= min_minutes
  ORDER BY (dc.tackles + dc.interceptions + dc.ball_recoveries + dc.clearances + dc.blocks) DESC LIMIT lim;
$function$;

-- --- 5. get_season_player_scatter ----------------------------------------
--
-- Already had a 60s ceiling, so it was never the one that failed -- but it
-- carried the same unscoped join, and it runs on the same page as the ones
-- that did.

create or replace function public.get_season_player_scatter(min_minutes integer default 450, p_competition_code text default 'EPL'::text)
returns table(lens_player_id uuid, name text, photo_url text, cutout_url text, position_raw text, position_cat text, team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text, market_value_eur integer, games_us integer, minutes_us integer, goals_us integer, npg_us integer, assists_us integer, npxg_us double precision, xa_us double precision, key_passes_us integer, xg_chain_us double precision, xg_buildup_us double precision, yellow_cards_us integer, red_cards_us integer, overall_rating_ws numeric, successful_take_ons integer)
language sql
stable security definer
set statement_timeout to '60s'
as $function$
  WITH dribble_counts AS (
    SELECT
      player_id_ws,
      COUNT(*)::integer AS successful_take_ons
    FROM raw_whoscored_events_players
    WHERE event_type = 'TakeOn' AND outcome = 'Successful'
    GROUP BY player_id_ws
  )
  SELECT
    p.lens_player_id,
    p.name,
    p.photo_url,
    p.cutout_url,
    p."position" AS position_raw,
    normalize_position(p."position") AS position_cat,
    t.name AS team_name,
    t.badge_url,
    t.logo_url,
    t.colour_primary,
    t.colour_secondary,
    (REPLACE(REPLACE(REPLACE(COALESCE(tm.market_value_tm, '0'), '€', ''), 'm', ''), 'k', '')::numeric *
     CASE
      WHEN tm.market_value_tm ILIKE '%m' THEN 1000000
      WHEN tm.market_value_tm ILIKE '%k' THEN 1000
      ELSE 1
     END)::integer AS market_value_eur,
    us.games_us,
    us.minutes_us,
    us.goals_us,
    us.npg_us,
    us.assists_us,
    us.npxg_us,
    us.xa_us,
    us.key_passes_us,
    us.xg_chain_us,
    us.xg_buildup_us,
    us.yellow_cards_us,
    us.red_cards_us,
    ws.overall_rating_ws,
    COALESCE(dc.successful_take_ons, 0)::integer AS successful_take_ons
  FROM players p
  JOIN teams t ON t.lens_team_id = p.current_team_id
  JOIN player_external_ids pei_us
    ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  JOIN v_display_us_profiles us
    ON us.player_id_us = pei_us.external_id AND us.competition_code = p_competition_code
  LEFT JOIN player_external_ids pei_ws
    ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  LEFT JOIN v_display_ws_profiles ws
    ON ws.player_id_ws = pei_ws.external_id
   AND ws.competition_code = p_competition_code
  LEFT JOIN dribble_counts dc
    ON dc.player_id_ws = pei_ws.external_id
  LEFT JOIN player_external_ids pei_tm
    ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm
    ON tm.player_id_tm = pei_tm.external_id
  WHERE us.minutes_us >= min_minutes
    AND normalize_position(p."position") IS NOT NULL
  ORDER BY us.npxg_us DESC;
$function$;

-- --- 6. get_gameweek_top_goalkeeper --------------------------------------
--
-- This one is the worst placed of the six: the unscoped view join sits inside
-- `evs`, so it is evaluated against every Save event in the window rather than
-- once per returned row. It is the other function that failed CI by name.

create or replace function public.get_gameweek_top_goalkeeper(lookback_days integer default 7, p_competition_code text default 'EPL'::text)
returns table(lens_player_id uuid, name text, normalized_name text, "position" text, photo_url text, player_id_us text, player_id_ws text, team_name text, badge_url text, colour_primary text, colour_secondary text, market_value_tm text, saves integer, match_home text, match_away text, match_date date, match_count integer, window_start date, window_end date)
language sql
stable security definer
set statement_timeout to '15s'
as $function$
  WITH win AS (SELECT MAX(m.match_date) AS d FROM (SELECT * FROM v_display_matches WHERE competition_code = p_competition_code) m WHERE m.home_score IS NOT NULL),
  wm AS (
    SELECT m.lens_match_id, m.home_team, m.away_team, m.match_date
    FROM (SELECT * FROM v_display_matches WHERE competition_code = p_competition_code) m, win
    WHERE m.match_date BETWEEN (win.d - (lookback_days * INTERVAL '1 day'))::date AND win.d
      AND m.home_score IS NOT NULL
  ),
  evs AS (
    SELECT e.player_id_ws, e.match_id_ws,
           wm.home_team, wm.away_team, wm.match_date
    FROM raw_whoscored_events_players e
    JOIN match_external_ids mei ON mei.external_id = e.match_id_ws AND mei.provider = 'whoscored'
    JOIN wm ON wm.lens_match_id = mei.lens_match_id
    -- Only count Saves by actual goalkeepers. Save events from outfielders
    -- are defensive shot-blocks, not keeper saves.
    JOIN player_external_ids pei_ws
      ON pei_ws.external_id = e.player_id_ws AND pei_ws.provider = 'whoscored'
    JOIN players pl ON pl.lens_player_id = pei_ws.lens_player_id
    LEFT JOIN v_display_ws_profiles ws ON ws.player_id_ws = e.player_id_ws
      AND ws.competition_code = p_competition_code
    WHERE e.event_type = 'Save'
      AND lower(COALESCE(pl."position", ws.positions_ws, '')) ~ 'goalkeeper'
  ),
  tot AS (
    SELECT player_id_ws,
           COUNT(*)::int AS saves,
           COUNT(DISTINCT match_id_ws)::int AS match_count,
           (array_agg(home_team ORDER BY match_date DESC))[1] AS match_home,
           (array_agg(away_team ORDER BY match_date DESC))[1] AS match_away,
           MAX(match_date) AS match_date
    FROM evs
    GROUP BY player_id_ws
  ),
  top1 AS (SELECT * FROM tot ORDER BY saves DESC LIMIT 1)
  SELECT
    p.lens_player_id, p.name, p.normalized_name, p."position", p.photo_url,
    pei_us.external_id, t1.player_id_ws,
    t.name, t.badge_url, t.colour_primary, t.colour_secondary,
    tm.market_value_tm,
    t1.saves,
    t1.match_home, t1.match_away, t1.match_date, t1.match_count,
    ((SELECT d FROM win) - (lookback_days * INTERVAL '1 day'))::date,
    (SELECT d FROM win)
  FROM top1 t1
  LEFT JOIN player_external_ids pei_ws ON pei_ws.external_id = t1.player_id_ws AND pei_ws.provider = 'whoscored'
  LEFT JOIN players p ON p.lens_player_id = pei_ws.lens_player_id
  LEFT JOIN player_external_ids pei_us ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_tm ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id;
$function$;
