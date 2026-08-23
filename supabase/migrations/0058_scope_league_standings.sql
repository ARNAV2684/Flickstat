-- Scope the league table to one competition-season, and to teams that
-- actually played in it.
--
-- ALREADY LIVE BUG: the standings iterated every row in `teams` and LEFT
-- JOINed results, so any canonical team with no matches appeared on zero
-- points. When the resolver created Ipswich, Coventry and Hull for 2026/27,
-- the 2025/26 Premier League table grew to 23 rows — the page offered
-- "Show All 23 Teams" for a 20-team league.
--
-- ABOUT TO BE LIVE: no season filter, so the first 2026/27 match would add
-- this season's points to last season's totals in a single table.
--
-- Reading v_display_matches fixes the season. Deriving the team list from
-- the matches in scope fixes the membership — a club is in the table if and
-- only if it played, which is also correct pre-season (empty table, not
-- twenty teams on nil).

create or replace function public.get_league_standings(
  p_competition_code text default 'EPL'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
DECLARE
  v_result JSONB;
BEGIN
  WITH scoped AS (
    SELECT * FROM v_display_matches m
    WHERE m.competition_code = p_competition_code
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

grant execute on function public.get_league_standings(text) to anon, authenticated;
