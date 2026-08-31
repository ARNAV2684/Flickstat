-- One dot per player in the season scatter.
--
-- Dropping the scatter's minutes floor (so it renders at all two matchdays
-- into 2026/27) brought two players into the population that the 450'
-- floor had been hiding, and React started warning:
--
--   Encountered two children with the same key
--     055c4a04-...  Isco
--     d1a67866-...  Rodri
--
-- They are not duplicated rows of the same player. They are two players
-- carrying a second, WRONG provider identity:
--
--   Isco   understat 2255  = Isco            whoscored 82989  = Isco
--          understat 12566 = Alberto Risco   whoscored 523331 = Alberto Risco
--   Rodri  understat 2496  = Rodri
--          understat 12180 = Javier Rodriguez
--
-- Alberto Risco plays for Getafe; Isco is Francisco Roman Alarcon Suarez
-- of Real Betis. The resolver matched "Risco" to "Isco" -- one character --
-- and did the same for "Javier Rodriguez" and "Rodri", on both providers
-- in Isco's case. So the function's joins through player_external_ids fan
-- out: 2 understat ids x 2 whoscored ids = four rows for Isco, two for
-- Rodri.
--
-- THIS MIGRATION DOES NOT FIX THAT
--
-- It stops the scatter drawing one player twice. The underlying defect is
-- in the resolver's name matching and needs fixing there:
--
--   * Alberto Risco and Javier Rodriguez have NO canonical players row of
--     their own -- their ids were absorbed into someone else's -- so they
--     render as "Unknown" wherever a name is needed.
--   * Isco's and Rodri's stats can pick up the other player's rows.
--
-- Deleting the two bad mappings here would be undone by the next resolver
-- run, which would re-derive them from the same fuzzy match. Left as a
-- backend follow-up rather than a band-aid that looks like a fix.
--
-- WHICH ROW WINS
--
-- DISTINCT ON the canonical id, ordered by minutes descending, so a player
-- keeps the identity he actually played under: Isco's real profile has
-- 120 minutes against Risco's 22, and Rodri's 23 against Javier
-- Rodriguez's 180 -- which is the case where this picks the WRONG one.
--
-- That is deliberate. The tie-break cannot know which id is the impostor;
-- what it can guarantee is that the chart draws each canonical player once
-- and always picks the same row, so the plot is stable rather than
-- arbitrary. Correct attribution comes from fixing the mapping.
--
-- Two players out of 362. Named here so the follow-up has a starting
-- point rather than a symptom.

create or replace function public.get_season_player_scatter(
  min_minutes integer default 450,
  p_competition_code text default 'EPL'::text
)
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
    ORDER BY p.lens_player_id, us.minutes_us DESC NULLS LAST, us.npxg_us DESC NULLS LAST
  )
  SELECT * FROM ranked
  ORDER BY npxg_us DESC;
$function$;

comment on function public.get_season_player_scatter(integer, text) is
  'Season player scatter population for one competition, one row per canonical player. The DISTINCT ON exists because player_external_ids can hold more than one provider id per player - sometimes legitimately, sometimes because the resolver fuzzy-matched two different people together (Alberto Risco onto Isco, Javier Rodriguez onto Rodri) - and the joins through it otherwise fan a player out into two or four rows, which the scatter drew as duplicate dots with duplicate React keys.';

grant execute on function public.get_season_player_scatter(integer, text) to anon, authenticated;
