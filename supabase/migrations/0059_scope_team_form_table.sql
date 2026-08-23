-- Scope the form guide to one competition-season.
--
-- "Last five" was computed across every match in the table, so with two
-- seasons present a team's form would run backwards from this season's
-- opener into last season's run-in — the W-D-L string silently spanning a
-- summer. Reading v_display_matches confines it to the season on screen.
--
-- The old zero-argument signature is dropped explicitly: adding a defaulted
-- argument creates an overload rather than replacing (see 0058b).

drop function if exists public.get_team_form_table();

create or replace function public.get_team_form_table(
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

grant execute on function public.get_team_form_table(text) to anon, authenticated;
