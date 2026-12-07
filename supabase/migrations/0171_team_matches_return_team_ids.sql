-- 0171: return each side's lens_team_id from get_team_matches, so the team
-- page can decide which side a club played on by identity instead of by name.
--
-- ─────────────────────────────────────────────────────────────────────────
-- SYMPTOM
--
-- The team header's "Last 5" form strip was missing entirely on Brighton,
-- Hull City, Brentford, Barcelona and Celta Vigo, and their "Clean sheets"
-- tile read 0. Every other tab on the same pages showed the fixtures fine.
--
-- CAUSE
--
-- The header (lastFive / cleanSheets in team-header-model.ts) kept a match
-- only when home_team or away_team equalled teams.name. The two are spelled
-- by different providers:
--
--   matches.home_team   WhoScored       "Brighton"     "Hull"       "Celta Vigo"
--   teams.name          Transfermarkt   "Brighton & Hove Albion"
--                                       "Hull City"    "Celta de Vigo"
--
-- So every match was filtered out and the strip rendered nothing. The same
-- bug 0147 fixed on the home page's fixture cards, in a different place.
--
-- MatchWithTeams in types/team.ts already declares home_lens_team_id /
-- away_lens_team_id, but only get_upcoming_fixtures and get_recent_results
-- (0147) ever returned them. On the team page they were undefined at runtime,
-- so a client-side switch to ids alone would have failed exactly as silently.
--
-- FIX
--
-- get_team_matches already resolves both sides to a canonical club through
-- team_name_map to fetch badge and colour. It just never returned the id.
-- lens_team_id is added to that map and emitted for both sides. Scoping, the
-- name resolution and the ordering are unchanged; only the two keys are new.
--
-- Checked against live data when written: no match_name in team_name_map
-- resolves to more than one lens_team_id (so the join cannot fan out or pick
-- the wrong club), and every home_team / away_team in matches resolves to one.
--
-- The return type is still jsonb and the signature is unchanged, so CREATE OR
-- REPLACE is enough and existing grants carry over (unlike 0147, which changed
-- a RETURNS TABLE and had to drop and re-grant).

create or replace function public.get_team_matches(
  p_lens_team_id uuid,
  p_competition_code text default null::text,
  p_season_start_year integer default null::integer
)
returns jsonb
language plpgsql
security definer
as $function$
DECLARE
  v_result JSONB;
  v_match_names TEXT[];
  v_cc text;
  v_yr integer;
BEGIN
  SELECT coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  INTO v_cc, v_yr
  FROM team_default_scope(p_lens_team_id) d;

  SELECT ARRAY_AGG(DISTINCT te.provider_name) || ARRAY[(SELECT name FROM teams WHERE lens_team_id = p_lens_team_id)]
  INTO v_match_names
  FROM team_external_ids te
  WHERE te.lens_team_id = p_lens_team_id AND te.provider_name IS NOT NULL;

  WITH team_name_map AS (
    SELECT DISTINCT te.provider_name AS match_name, t.lens_team_id, t.badge_url, t.colour_primary, t.name AS canonical_name
    FROM teams t
    JOIN team_external_ids te ON te.lens_team_id = t.lens_team_id
    WHERE te.provider_name IS NOT NULL
    UNION
    SELECT t.name AS match_name, t.lens_team_id, t.badge_url, t.colour_primary, t.name AS canonical_name
    FROM teams t
  ),
  match_data AS (
    SELECT
      m.lens_match_id,
      m.match_date,
      m.kickoff_utc,
      m.home_team,
      m.away_team,
      m.home_score,
      m.away_score,
      m.competition,
      hm.badge_url AS home_badge,
      am.badge_url AS away_badge,
      hm.colour_primary AS home_colour,
      am.colour_primary AS away_colour,
      hm.lens_team_id AS home_lens_team_id,
      am.lens_team_id AS away_lens_team_id
    FROM matches m
    JOIN competitions c ON c.competition_id = m.competition_id
    JOIN seasons s ON s.season_id = m.season_id
    LEFT JOIN team_name_map hm ON hm.match_name = m.home_team
    LEFT JOIN team_name_map am ON am.match_name = m.away_team
    WHERE (m.home_team = ANY(v_match_names) OR m.away_team = ANY(v_match_names))
      AND c.code = v_cc
      AND s.start_year = v_yr
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'lens_match_id', md.lens_match_id,
    'match_date', md.match_date,
    'kickoff_utc', md.kickoff_utc,
    'home_team', md.home_team,
    'away_team', md.away_team,
    'home_score', md.home_score,
    'away_score', md.away_score,
    'competition', md.competition,
    'home_badge', md.home_badge,
    'away_badge', md.away_badge,
    'home_colour', md.home_colour,
    'away_colour', md.away_colour,
    'home_lens_team_id', md.home_lens_team_id,
    'away_lens_team_id', md.away_lens_team_id
  ) ORDER BY md.match_date DESC, md.kickoff_utc DESC NULLS LAST), '[]'::jsonb)
  INTO v_result FROM match_data md;

  RETURN v_result;
END;
$function$;
