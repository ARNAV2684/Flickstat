-- Scope the xG table to one competition-season.
--
-- Same unscoped read of `matches` as the standings and form guide: with two
-- seasons present, xG for and against would accumulate across both, so a
-- team's over/underperformance would be measured over 76 games.
--
-- Only the `linked` CTE changes — it now reads v_display_matches and filters
-- on competition_code. The Understat shot aggregation above it needs no
-- season filter of its own, because it is joined through match_external_ids
-- to matches that are already scoped.

drop function if exists public.get_team_xg_table();

create or replace function public.get_team_xg_table(
  p_competition_code text default 'EPL'
)
returns jsonb
language plpgsql
stable security definer
set search_path = public
as $function$
DECLARE
  v_result JSONB;
BEGIN
  WITH team_match_names AS (
    SELECT t.lens_team_id, t.name AS team_name, t.normalized_name,
           t.badge_url, t.colour_primary,
           ARRAY_AGG(DISTINCT te.provider_name)
             FILTER (WHERE te.provider_name IS NOT NULL) || ARRAY[t.name] AS match_names
    FROM teams t
    LEFT JOIN team_external_ids te ON te.lens_team_id = t.lens_team_id
    GROUP BY t.lens_team_id, t.name, t.normalized_name, t.badge_url, t.colour_primary
  ),
  match_xg AS (
    SELECT
      s.match_id_us,
      COALESCE(SUM(s.xg) FILTER (WHERE s.side = 'h'), 0) AS home_xg,
      COALESCE(SUM(s.xg) FILTER (WHERE s.side = 'a'), 0) AS away_xg
    FROM raw_understat_shots_players s
    GROUP BY s.match_id_us
  ),
  linked AS (
    SELECT
      m.home_team, m.away_team,
      m.home_score, m.away_score,
      mx.home_xg, mx.away_xg
    FROM v_display_matches m
    JOIN match_external_ids mei
      ON mei.lens_match_id = m.lens_match_id AND mei.provider = 'understat'
    JOIN match_xg mx ON mx.match_id_us = mei.external_id
    WHERE m.home_score IS NOT NULL
      AND m.competition_code = p_competition_code
  ),
  team_xg AS (
    SELECT
      tmn.lens_team_id,
      ROUND(SUM(CASE
        WHEN l.home_team = ANY(tmn.match_names) THEN l.home_xg
        WHEN l.away_team = ANY(tmn.match_names) THEN l.away_xg
        ELSE 0 END)::numeric, 2) AS xg_for,
      ROUND(SUM(CASE
        WHEN l.home_team = ANY(tmn.match_names) THEN l.away_xg
        WHEN l.away_team = ANY(tmn.match_names) THEN l.home_xg
        ELSE 0 END)::numeric, 2) AS xg_against,
      SUM(CASE
        WHEN l.home_team = ANY(tmn.match_names) THEN l.home_score
        WHEN l.away_team = ANY(tmn.match_names) THEN l.away_score
        ELSE 0 END)::int AS goals_for,
      SUM(CASE
        WHEN l.home_team = ANY(tmn.match_names) THEN l.away_score
        WHEN l.away_team = ANY(tmn.match_names) THEN l.home_score
        ELSE 0 END)::int AS goals_against,
      COUNT(*)::int AS matches_played
    FROM team_match_names tmn
    JOIN linked l ON (l.home_team = ANY(tmn.match_names) OR l.away_team = ANY(tmn.match_names))
    GROUP BY tmn.lens_team_id
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'team_name', tmn.team_name, 'lens_team_id', tmn.lens_team_id,
      'badge_url', tmn.badge_url, 'colour_primary', tmn.colour_primary,
      'normalized_name', tmn.normalized_name,
      'xg_for', tx.xg_for, 'xg_against', tx.xg_against,
      'xg_diff', tx.xg_for - tx.xg_against,
      'goals_for', tx.goals_for, 'goals_against', tx.goals_against,
      'goals_diff', tx.goals_for - tx.goals_against,
      'matches_played', tx.matches_played
    ) ORDER BY (tx.xg_for - tx.xg_against) DESC
  ) INTO v_result
  FROM team_match_names tmn
  JOIN team_xg tx ON tx.lens_team_id = tmn.lens_team_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$function$;

grant execute on function public.get_team_xg_table(text) to anon, authenticated;
