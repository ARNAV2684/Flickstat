-- Scope the player page's shot map, filtered heatmap and appearance counts.
--
-- Part 2 of 3. Same scope CTE and the same reasoning as 0088; see 0087 for why
-- NULL means "this player's most recent season" rather than "all seasons".
--
-- TWO TABLES HERE CANNOT BE SCOPED DIRECTLY
--
-- raw_understat_shots_players carries only match_id_us, and
-- raw_whoscored_lineups carries neither a competition nor a season. Both are
-- the same missing-attribute problem: a raw table that does not record which
-- competition-season produced its rows, so anything downstream has to guess or
-- join for it.
--
-- Neither is widened here. The canonical match already knows -- matches has
-- competition_id and season_id, populated on all 1,140 rows -- so the scope is
-- applied by joining through it. That is one join rather than a schema change
-- plus a backfill plus a scraper change, and it cannot drift, because it reads
-- the same row the rest of the app treats as authoritative.
--
-- get_player_shots HAS TWO OVERLOADS
--
-- One takes the Understat id (what the player page calls), one takes the
-- canonical uuid. Both are dropped and recreated: leaving either behind with
-- its old arity would make the frontend's single-argument call ambiguous, and
-- Postgres rejects an ambiguous call outright rather than picking one.

drop function if exists public.get_player_heatmap_filtered(uuid, text);
drop function if exists public.get_player_appearance_stats(uuid);
drop function if exists public.get_player_shots(text);
drop function if exists public.get_player_shots(uuid);

create or replace function public.get_player_heatmap_filtered(
  p_lens_player_id uuid,
  p_filter text default 'all'::text,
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
    AND e.x IS NOT NULL
    AND e.y IS NOT NULL
    AND e.event_type NOT IN (
      'SubstitutionOn','SubstitutionOff',
      'FormationChange','FormationSet',
      'Start','End','Card',
      'OffsideGiven','OffsidePass','OffsideProvoked'
    )
    AND (
      p_filter = 'all'
      OR (p_filter = 'pass' AND e.event_type = 'Pass')
      OR (p_filter = 'carry' AND e.event_type IN ('BallTouch','Carry','BallRecovery'))
      OR (p_filter = 'shot' AND e.event_type IN ('SavedShot','MissedShots','Goal','ShotOnPost'))
      OR (p_filter = 'dribble' AND e.event_type = 'TakeOn')
      OR (p_filter = 'defensive' AND e.event_type IN ('Tackle','Interception','Clearance','Aerial','Challenge'))
    )
  GROUP BY grid_x, grid_y;
$function$;

create or replace function public.get_player_appearance_stats(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(matches_played integer, goals_conceded integer, clean_sheets integer)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $function$
  WITH scope AS (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  ),
  apps AS (
    SELECT DISTINCT
      l.match_id_ws,
      tei.lens_team_id AS player_team_id,
      l.is_starter,
      CASE WHEN l.is_starter THEN 0
           ELSE (
             SELECT MIN(e.minute)
             FROM raw_whoscored_events_players e
             WHERE e.match_id_ws = l.match_id_ws
               AND e.player_id_ws = l.player_id_ws
               AND e.event_type = 'SubstitutionOn'
           )
      END AS on_min,
      COALESCE(
        (
          SELECT MIN(e.minute)
          FROM raw_whoscored_events_players e
          WHERE e.match_id_ws = l.match_id_ws
            AND e.player_id_ws = l.player_id_ws
            AND e.event_type = 'SubstitutionOff'
        ),
        90
      ) AS off_min
    FROM raw_whoscored_lineups l
    JOIN player_external_ids pei
      ON pei.external_id = l.player_id_ws
      AND pei.provider = 'whoscored'
    JOIN team_external_ids tei
      ON tei.external_id = l.team_name_ws
      AND tei.provider = 'whoscored'
    -- raw_whoscored_lineups carries no competition or season of its own, so
    -- the scope is applied through the canonical match it belongs to.
    JOIN match_external_ids smei
      ON smei.external_id = l.match_id_ws
     AND smei.provider = 'whoscored'
    JOIN matches sm ON sm.lens_match_id = smei.lens_match_id
    JOIN competitions sc ON sc.competition_id = sm.competition_id
    JOIN seasons sse ON sse.season_id = sm.season_id
    CROSS JOIN scope s
    WHERE pei.lens_player_id = p_lens_player_id
      AND sc.code = s.cc
      AND sse.start_year = s.yr
  ),
  per_match AS (
    SELECT
      a.on_min,
      a.off_min,
      CASE
        WHEN tei_h.lens_team_id = a.player_team_id THEN m.away_score
        WHEN tei_a.lens_team_id = a.player_team_id THEN m.home_score
      END AS opp_score
    FROM apps a
    LEFT JOIN raw_whoscored_matches wsm
      ON wsm.whoscored_match_id::text = a.match_id_ws
    LEFT JOIN team_external_ids tei_h
      ON tei_h.external_id = wsm.home_team AND tei_h.provider = 'whoscored'
    LEFT JOIN team_external_ids tei_a
      ON tei_a.external_id = wsm.away_team AND tei_a.provider = 'whoscored'
    LEFT JOIN match_external_ids mei
      ON mei.external_id = a.match_id_ws
      AND mei.provider = 'whoscored'
    LEFT JOIN matches m
      ON m.lens_match_id = mei.lens_match_id
  )
  SELECT
    COUNT(*)::int,
    COALESCE(SUM(opp_score), 0)::int,
    COUNT(*) FILTER (
      WHERE opp_score = 0
        AND (off_min - COALESCE(on_min, 0)) >= 60
    )::int
  FROM per_match;
$function$;

create or replace function public.get_player_shots(
  p_player_id_us text,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(x double precision, y double precision, xg double precision, result text, situation text, shot_type text, last_action text, minute integer, player_id_us text, home_team text, away_team text, match_date date)
language sql
stable security definer
set search_path to 'public'
as $function$
  -- raw_understat_shots_players carries only match_id_us, so the scope is
  -- applied through the canonical match rather than on the shots table.
  with scope as (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(
      (select pe.lens_player_id from player_external_ids pe
        where pe.provider = 'understat' and pe.external_id = p_player_id_us
        limit 1)
    ) d on true
  )
  SELECT
    s.x, s.y, s.xg, s.result, s.situation, s.shot_type, s.last_action,
    s.minute, s.player_id_us, m.home_team, m.away_team, m.match_date
  FROM raw_understat_shots_players s
  JOIN match_external_ids mei
    ON mei.external_id = s.match_id_us
   AND mei.provider = 'understat'
  JOIN matches m ON m.lens_match_id = mei.lens_match_id
  JOIN competitions c ON c.competition_id = m.competition_id
  JOIN seasons se ON se.season_id = m.season_id
  CROSS JOIN scope sc
  WHERE s.player_id_us = p_player_id_us
    AND c.code = sc.cc
    AND se.start_year = sc.yr
  ORDER BY s.minute ASC;
$function$;

create or replace function public.get_player_shots(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(understat_shot_id text, match_id_us text, player_id_us text, assisted_by_id_us text, minute integer, x double precision, y double precision, xg double precision, result text, situation text, shot_type text, last_action text, side text)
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
    s.understat_shot_id, s.match_id_us, s.player_id_us, s.assisted_by_id_us,
    s.minute, s.x, s.y, s.xg, s.result, s.situation, s.shot_type,
    s.last_action, s.side
  FROM raw_understat_shots_players s
  JOIN player_external_ids pei
    ON pei.external_id = s.player_id_us
   AND pei.provider = 'understat'
  JOIN match_external_ids mei
    ON mei.external_id = s.match_id_us
   AND mei.provider = 'understat'
  JOIN matches m ON m.lens_match_id = mei.lens_match_id
  JOIN competitions c ON c.competition_id = m.competition_id
  JOIN seasons se ON se.season_id = m.season_id
  CROSS JOIN scope sc
  WHERE pei.lens_player_id = p_lens_player_id
    AND c.code = sc.cc
    AND se.start_year = sc.yr
  ORDER BY s.minute;
$function$;

grant execute on function public.get_player_heatmap_filtered(uuid, text, text, integer) to anon, authenticated;
grant execute on function public.get_player_appearance_stats(uuid, text, integer)       to anon, authenticated;
grant execute on function public.get_player_shots(text, text, integer)                  to anon, authenticated;
grant execute on function public.get_player_shots(uuid, text, integer)                  to anon, authenticated;
