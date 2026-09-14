-- get_top_scorers + get_season_player_scatter: join the raw profile tables
-- directly on their primary key instead of through v_display_*_profiles.
--
-- Output is unchanged. Verified with EXCEPT ALL in both directions against
-- the previous definitions, for EPL and LALIGA: 0 rows differ.
--
-- WHY THE VIEWS WERE SLOW HERE. v_display_ws_profiles resolves "the display
-- season" through display_season_id(), a function the planner cannot see
-- into, so it estimates the view returns ONE row. On that estimate it chose a
-- nested loop that re-evaluates the whole view for every outer player row:
-- 387 loops, each scanning ~387 profiles, 149,383 rows discarded by the join
-- filter, for a 20-row result.
--
-- Resolving the season ONCE in a MATERIALIZED CTE and joining
-- raw_*_player_profiles on (player_id, season_start_year, competition_code)
-- hands the planner a primary-key lookup instead. Same season, same rows.
--
-- Measured (EPL, warm):
--
--   get_top_scorers              213 ms  ->  24 ms
--   get_season_player_scatter  5,264 ms  ->  48 ms   (full 2025/26 season;
--                                                     also needs 0125's index)
--
-- Historical cost since 8 June 2026: get_season_player_scatter averaged
-- 5.3 s/call (max 50 s) and get_top_scorers 662 ms/call. Both are only
-- reached on a Next.js cache miss (deploy, CI build, pipeline revalidate),
-- so this is what makes those rebuilds cheap.
--
-- The views themselves are left alone: other RPCs read them in shapes the
-- planner handles fine, and this change is scoped to the two measured
-- offenders.

CREATE OR REPLACE FUNCTION public.get_top_scorers(lim integer DEFAULT 20, p_competition_code text DEFAULT 'EPL'::text)
 RETURNS TABLE(lens_player_id uuid, name text, normalized_name text, "position" text, nationality text, photo_url text, player_id_us text, player_id_ws text, positions_ws text, team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text, goals_us integer, npg_us integer, assists_us integer, npxg_us numeric, xa_us numeric, key_passes_us integer, xg_chain_us numeric, xg_buildup_us numeric, minutes_us integer, overall_rating_ws numeric, market_value_tm text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET statement_timeout TO '15s'
AS $function$
  WITH season AS MATERIALIZED (
    SELECT s.start_year
    FROM competitions c
    JOIN seasons s ON s.season_id = display_season_id(c.competition_id)
    WHERE c.code = p_competition_code
  )
  SELECT p.lens_player_id, p.name, p.normalized_name, p."position", p.nationality, p.photo_url,
    pei_us.external_id AS player_id_us, pei_ws.external_id AS player_id_ws, ws.positions_ws,
    t.name AS team_name, t.badge_url, t.logo_url, t.colour_primary, t.colour_secondary,
    us.goals_us::int, us.npg_us::int, us.assists_us::int,
    us.npxg_us::numeric, us.xa_us::numeric,
    us.key_passes_us::int, us.xg_chain_us::numeric, us.xg_buildup_us::numeric,
    us.minutes_us::int, ws.overall_rating_ws::numeric, tm.market_value_tm
  FROM season se
  JOIN raw_understat_player_profiles us
    ON us.competition_code = p_competition_code AND us.season_start_year = se.start_year
  JOIN player_external_ids pei_us ON pei_us.provider = 'understat' AND pei_us.external_id = us.player_id_us
  JOIN players p ON p.lens_player_id = pei_us.lens_player_id
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_ws ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  LEFT JOIN raw_whoscored_player_profiles ws
    ON ws.player_id_ws = pei_ws.external_id
   AND ws.season_start_year = se.start_year
   AND ws.competition_code = p_competition_code
  LEFT JOIN player_external_ids pei_tm ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  WHERE us.goals_us IS NOT NULL
  ORDER BY us.goals_us DESC, us.npxg_us DESC LIMIT lim;
$function$;

CREATE OR REPLACE FUNCTION public.get_season_player_scatter(min_minutes integer DEFAULT 450, p_competition_code text DEFAULT 'EPL'::text)
 RETURNS TABLE(lens_player_id uuid, name text, photo_url text, cutout_url text, position_raw text, position_cat text, team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text, market_value_eur integer, games_us integer, minutes_us integer, goals_us integer, npg_us integer, assists_us integer, npxg_us double precision, xa_us double precision, key_passes_us integer, xg_chain_us double precision, xg_buildup_us double precision, yellow_cards_us integer, red_cards_us integer, overall_rating_ws numeric, successful_take_ons integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
 SET statement_timeout TO '60s'
AS $function$
  WITH season AS MATERIALIZED (
    SELECT s.start_year
    FROM competitions c
    JOIN seasons s ON s.season_id = display_season_id(c.competition_id)
    WHERE c.code = p_competition_code
  ),
  dribble_counts AS (
    SELECT
      ev.player_id_ws,
      COUNT(*)::integer AS successful_take_ons
    FROM raw_whoscored_events_players ev, season se
    WHERE ev.event_type = 'TakeOn'
      AND ev.outcome = 'Successful'
      AND ev.competition_code = p_competition_code
      AND ev.season_start_year = se.start_year
    GROUP BY ev.player_id_ws
  ),
  ranked AS (
    SELECT DISTINCT ON (p.lens_player_id)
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
    FROM season se
    JOIN raw_understat_player_profiles us
      ON us.competition_code = p_competition_code AND us.season_start_year = se.start_year
    JOIN player_external_ids pei_us
      ON pei_us.provider = 'understat' AND pei_us.external_id = us.player_id_us
    JOIN players p ON p.lens_player_id = pei_us.lens_player_id
    JOIN teams t ON t.lens_team_id = p.current_team_id
    LEFT JOIN player_external_ids pei_ws
      ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
    LEFT JOIN raw_whoscored_player_profiles ws
      ON ws.player_id_ws = pei_ws.external_id
     AND ws.season_start_year = se.start_year
     AND ws.competition_code = p_competition_code
    LEFT JOIN dribble_counts dc
      ON dc.player_id_ws = pei_ws.external_id
    LEFT JOIN player_external_ids pei_tm
      ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
    LEFT JOIN raw_transfermarkt_players tm
      ON tm.player_id_tm = pei_tm.external_id
    WHERE us.minutes_us >= min_minutes
      AND normalize_position(p."position") IS NOT NULL
    ORDER BY p.lens_player_id, us.minutes_us DESC NULLS LAST, us.npxg_us DESC NULLS LAST
  )
  SELECT * FROM ranked
  ORDER BY npxg_us DESC;
$function$;
