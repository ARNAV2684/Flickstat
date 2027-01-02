-- 0182: league tables for any season, not only the one under way.
--
-- get_league_standings and get_team_form_table read v_display_matches, which
-- holds the display season only, so a team page for a PAST season (e.g.
-- Manchester City 2025/26) showed this season's table under last season's
-- name, and the header's league position with it. Both now take an optional
-- p_season_start_year: null keeps today's behaviour exactly (the display
-- season); a year reads that season's matches. Everything else, the table
-- maths included, is unchanged.
--
-- The one-argument versions are dropped, not kept beside the new ones: a call
-- naming only p_competition_code would match both and PostgREST could not
-- choose. The new default keeps every existing call working.

drop function if exists public.get_league_standings(text);
drop function if exists public.get_team_form_table(text);

create or replace function public.get_league_standings(
  p_competition_code text default 'EPL',
  p_season_start_year integer default null
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
DECLARE
  v_result JSONB;
BEGIN
  WITH scoped AS (
    -- No season: the display season, as before (v_display_matches).
    SELECT * FROM v_display_matches m
    WHERE p_season_start_year IS NULL
      AND m.competition_code = p_competition_code
    UNION ALL
    -- A season: that season's matches.
    SELECT m.lens_match_id, m.match_date, m.home_team, m.away_team, m.competition, m.season,
           m.home_score, m.away_score, m.created_at, m.updated_at, m.competition_id, m.season_id,
           c.code, m.kickoff_utc
    FROM matches m
    JOIN competitions c ON c.competition_id = m.competition_id
    JOIN seasons s ON s.season_id = m.season_id
    WHERE p_season_start_year IS NOT NULL
      AND c.code = p_competition_code
      AND s.start_year = p_season_start_year
  ),
  team_match_names AS (
    SELECT t.lens_team_id, t.name AS team_name, t.normalized_name,
           t.badge_url, t.colour_primary,
           ARRAY_AGG(DISTINCT te.provider_name)
             FILTER (WHERE te.provider_name IS NOT NULL) || ARRAY[t.name] AS match_names
    FROM teams t
    LEFT JOIN team_external_ids te ON te.lens_team_id = t.lens_team_id
    GROUP BY t.lens_team_id, t.name, t.normalized_name, t.badge_url, t.colour_primary
  ),
  results AS (
    SELECT tmn.lens_team_id,
      COUNT(*) FILTER (WHERE m.home_score IS NOT NULL) AS played,
      COUNT(*) FILTER (WHERE
        (m.home_team = ANY(tmn.match_names) AND m.home_score > m.away_score) OR
        (m.away_team = ANY(tmn.match_names) AND m.away_score > m.home_score)
      ) AS won,
      COUNT(*) FILTER (WHERE m.home_score = m.away_score AND m.home_score IS NOT NULL) AS drawn,
      COUNT(*) FILTER (WHERE
        (m.home_team = ANY(tmn.match_names) AND m.home_score < m.away_score) OR
        (m.away_team = ANY(tmn.match_names) AND m.away_score < m.home_score)
      ) AS lost,
      COALESCE(SUM(CASE WHEN m.home_team = ANY(tmn.match_names) THEN m.home_score
                        WHEN m.away_team = ANY(tmn.match_names) THEN m.away_score END), 0) AS gf,
      COALESCE(SUM(CASE WHEN m.home_team = ANY(tmn.match_names) THEN m.away_score
                        WHEN m.away_team = ANY(tmn.match_names) THEN m.home_score END), 0) AS ga
    FROM team_match_names tmn
    JOIN scoped m ON (m.home_team = ANY(tmn.match_names) OR m.away_team = ANY(tmn.match_names))
    GROUP BY tmn.lens_team_id
  ),
  standings AS (
    SELECT
      tmn.team_name, tmn.lens_team_id, tmn.badge_url, tmn.colour_primary,
      tmn.normalized_name,
      r.played, r.won, r.drawn, r.lost, r.gf, r.ga,
      r.gf - r.ga AS gd,
      r.won * 3 + r.drawn AS points,
      ROW_NUMBER() OVER (
        ORDER BY r.won * 3 + r.drawn DESC, r.gf - r.ga DESC, r.gf DESC
      ) AS position
    -- INNER JOIN, not LEFT: a club belongs in the table only if it played in
    -- this competition-season. Otherwise every canonical team ever created
    -- shows up on nil points.
    FROM team_match_names tmn
    JOIN results r ON r.lens_team_id = tmn.lens_team_id
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'team_name', s.team_name, 'lens_team_id', s.lens_team_id,
      'badge_url', s.badge_url, 'colour_primary', s.colour_primary,
      'normalized_name', s.normalized_name,
      'played', s.played, 'won', s.won, 'drawn', s.drawn, 'lost', s.lost,
      'gf', s.gf, 'ga', s.ga, 'gd', s.gd, 'points', s.points,
      'position', s.position
    ) ORDER BY s.position
  ) INTO v_result
  FROM standings s;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$function$;

create or replace function public.get_team_form_table(
  p_competition_code text default 'EPL',
  p_season_start_year integer default null
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
DECLARE
  v_result JSONB;
BEGIN
  WITH scoped AS (
    SELECT * FROM v_display_matches m
    WHERE p_season_start_year IS NULL
      AND m.competition_code = p_competition_code
    UNION ALL
    SELECT m.lens_match_id, m.match_date, m.home_team, m.away_team, m.competition, m.season,
           m.home_score, m.away_score, m.created_at, m.updated_at, m.competition_id, m.season_id,
           c.code, m.kickoff_utc
    FROM matches m
    JOIN competitions c ON c.competition_id = m.competition_id
    JOIN seasons s ON s.season_id = m.season_id
    WHERE p_season_start_year IS NOT NULL
      AND c.code = p_competition_code
      AND s.start_year = p_season_start_year
  ),
  team_match_names AS (
    SELECT t.lens_team_id, t.name AS team_name, t.normalized_name,
           t.badge_url, t.colour_primary,
           ARRAY_AGG(DISTINCT te.provider_name)
             FILTER (WHERE te.provider_name IS NOT NULL) || ARRAY[t.name] AS match_names
    FROM teams t
    LEFT JOIN team_external_ids te ON te.lens_team_id = t.lens_team_id
    GROUP BY t.lens_team_id, t.name, t.normalized_name, t.badge_url, t.colour_primary
  ),
  team_matches AS (
    SELECT
      tmn.lens_team_id,
      m.match_date,
      CASE
        WHEN (m.home_team = ANY(tmn.match_names) AND m.home_score > m.away_score)
          OR (m.away_team = ANY(tmn.match_names) AND m.away_score > m.home_score) THEN 'W'
        WHEN m.home_score = m.away_score THEN 'D'
        ELSE 'L'
      END AS result,
      ROW_NUMBER() OVER (PARTITION BY tmn.lens_team_id ORDER BY m.match_date DESC) AS rn
    FROM team_match_names tmn
    JOIN scoped m ON (m.home_team = ANY(tmn.match_names) OR m.away_team = ANY(tmn.match_names))
    WHERE m.home_score IS NOT NULL
  ),
  form_agg AS (
    SELECT
      tm.lens_team_id,
      STRING_AGG(tm.result, '' ORDER BY tm.rn ASC) AS form,
      SUM(CASE WHEN tm.result = 'W' THEN 3 WHEN tm.result = 'D' THEN 1 ELSE 0 END)::int AS form_points
    FROM team_matches tm
    WHERE tm.rn <= 5
    GROUP BY tm.lens_team_id
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'team_name', tmn.team_name, 'lens_team_id', tmn.lens_team_id,
      'badge_url', tmn.badge_url, 'colour_primary', tmn.colour_primary,
      'normalized_name', tmn.normalized_name,
      'form', fa.form, 'form_points', fa.form_points
    ) ORDER BY fa.form_points DESC, tmn.team_name
  ) INTO v_result
  FROM team_match_names tmn
  JOIN form_agg fa ON fa.lens_team_id = tmn.lens_team_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$function$;

grant execute on function public.get_league_standings(text, integer) to anon, authenticated, service_role;
grant execute on function public.get_team_form_table(text, integer) to anon, authenticated, service_role;
