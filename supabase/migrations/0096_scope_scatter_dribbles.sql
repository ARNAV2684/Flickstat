-- Make switching league on the home page fast.
--
-- Toggling between the Premier League and La Liga took several seconds on
-- desktop and mobile. It looked like "the home page does a lot of work", which
-- would point at caching. It is not: of the nine RPCs the hub calls, ONE
-- accounts for 92% of the time.
--
--   get_season_player_scatter    5,503 ms
--   get_team_xg_table              135 ms
--   get_top_scorers                123 ms
--   get_top_creators                93 ms
--   get_gameweek_top_goalkeeper     79 ms
--   get_upcoming_fixtures           66 ms
--   get_league_standings            14 ms
--   get_recent_results               4 ms
--   get_team_form_table              4 ms
--
-- THE CAUSE
--
-- Its dribble_counts CTE counts successful take-ons across the WHOLE events
-- table — every competition, every season we hold — and then joins the result
-- to players who are already filtered to one competition-season. So the scan
-- grows with total history while the answer it feeds does not, and it is
-- repeated on every league switch.
--
-- 0083 scoped this function's WhoScored PROFILE join to the competition and
-- explicitly left this CTE alone, on the grounds that events carry no
-- competition of their own. That was wrong: raw_whoscored_events_players has
-- had competition_code and season_start_year denormalised onto it since
-- 20260817125225, and there is already an index on the pair
-- (rwep_competition_season_idx). The note in 0083 said "noted as follow-up";
-- this is that follow-up, and it turned out to be the whole bottleneck.
--
--   before   5,503 ms   full scan of every TakeOn ever recorded
--   after       36 ms   index scan, 127 rows
--
-- Nothing else about the function changes. The season is resolved the same way
-- the v_display_* views resolve it, so the scatter's dribble numbers now come
-- from the same competition-season as every other column in the same row --
-- which they did not before.

create or replace function public.get_season_player_scatter(min_minutes integer default 450, p_competition_code text default 'EPL'::text)
returns table(lens_player_id uuid, name text, photo_url text, cutout_url text, position_raw text, position_cat text, team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text, market_value_eur integer, games_us integer, minutes_us integer, goals_us integer, npg_us integer, assists_us integer, npxg_us double precision, xa_us double precision, key_passes_us integer, xg_chain_us double precision, xg_buildup_us double precision, yellow_cards_us integer, red_cards_us integer, overall_rating_ws numeric, successful_take_ons integer)
language sql
stable security definer
set search_path to 'public'
set statement_timeout to '60s'
as $function$
  WITH season AS (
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

grant execute on function public.get_season_player_scatter(integer, text) to anon, authenticated;
