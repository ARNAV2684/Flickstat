-- Scope the goalkeeper card's match stats to one season.
--
-- Part 3 of 3 for the event-driven RPCs. Same scope CTE as 0088/0089; see 0087
-- for why NULL resolves to the player's most recent season rather than to
-- every season at once.
--
-- Unscoped, a keeper's clean-sheet count was a career-to-date total across
-- every season we hold, printed on a page that says nothing about which season
-- it means. The scope goes in gk_matches, the CTE that decides which matches
-- the keeper appeared in; everything downstream derives from that set, so
-- filtering once there is enough.

drop function if exists public.get_goalkeeper_match_stats(uuid);

create or replace function public.get_goalkeeper_match_stats(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(matches_played integer, goals_conceded integer, clean_sheets integer, penalties_faced integer, penalties_saved integer)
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
  gk_matches AS (
    SELECT DISTINCT
      ev.match_id_ws,
      ev.team_name_ws AS gk_team_ws,
      CASE
        WHEN wsm.home_team = ev.team_name_ws THEN 'h'
        WHEN wsm.away_team = ev.team_name_ws THEN 'a'
        ELSE NULL
      END AS gk_side
    FROM raw_whoscored_events_players ev
    JOIN player_external_ids pei
      ON pei.external_id = ev.player_id_ws
      AND pei.provider = 'whoscored'
      AND pei.lens_player_id = p_lens_player_id
    CROSS JOIN scope s
    LEFT JOIN raw_whoscored_matches wsm
      ON wsm.whoscored_match_id::text = ev.match_id_ws
    WHERE ev.match_id_ws IS NOT NULL
      AND ev.competition_code = s.cc
      AND ev.season_start_year = s.yr
  ),
  match_scores AS (
    SELECT
      gm.match_id_ws,
      gm.gk_side,
      CASE
        WHEN gm.gk_side = 'h' THEN m.away_score
        WHEN gm.gk_side = 'a' THEN m.home_score
        ELSE NULL
      END AS goals_conceded
    FROM gk_matches gm
    LEFT JOIN match_external_ids mei
      ON mei.external_id = gm.match_id_ws
      AND mei.provider = 'whoscored'
    LEFT JOIN matches m
      ON m.lens_match_id = mei.lens_match_id
  ),
  match_penalties AS (
    SELECT
      gm.match_id_ws,
      COUNT(*) FILTER (
        WHERE us_shots.situation = 'Penalty'
          AND us_shots.side IS NOT NULL
          AND us_shots.side <> gm.gk_side
      )::int AS penalties_faced,
      COUNT(*) FILTER (
        WHERE us_shots.situation = 'Penalty'
          AND us_shots.side IS NOT NULL
          AND us_shots.side <> gm.gk_side
          AND us_shots.result = 'SavedShot'
      )::int AS penalties_saved
    FROM gk_matches gm
    JOIN match_external_ids mei_ws
      ON mei_ws.external_id = gm.match_id_ws
      AND mei_ws.provider = 'whoscored'
    JOIN match_external_ids mei_us
      ON mei_us.lens_match_id = mei_ws.lens_match_id
      AND mei_us.provider = 'understat'
    LEFT JOIN raw_understat_shots_players us_shots
      ON us_shots.match_id_us = mei_us.external_id
    WHERE gm.gk_side IS NOT NULL
    GROUP BY gm.match_id_ws
  )
  SELECT
    COUNT(DISTINCT ms.match_id_ws)::int,
    COALESCE(SUM(ms.goals_conceded), 0)::int,
    COUNT(*) FILTER (WHERE ms.goals_conceded = 0)::int,
    COALESCE(SUM(mp.penalties_faced), 0)::int,
    COALESCE(SUM(mp.penalties_saved), 0)::int
  FROM match_scores ms
  LEFT JOIN match_penalties mp ON mp.match_id_ws = ms.match_id_ws;
$function$;

grant execute on function public.get_goalkeeper_match_stats(uuid, text, integer) to anon, authenticated;
