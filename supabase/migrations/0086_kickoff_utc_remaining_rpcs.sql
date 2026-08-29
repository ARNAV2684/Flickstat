-- Finish carrying kickoff_utc to every producer of MatchWithTeams.
--
-- 0085 widened get_upcoming_fixtures and get_recent_results, which are what the
-- home page's Matchweek section calls. But the frontend type they populate --
-- types/team.ts MatchWithTeams -- is shared with two more RPCs that were left
-- behind:
--
--   get_team_matches      the team page's results + Upcoming Fixtures list
--   get_matches_by_month  the /matches calendar
--
-- A partly-widened shared type is worse than an un-widened one. TypeScript
-- says every MatchWithTeams carries a kickoff_utc; two of the four producers
-- silently returned undefined. Nothing crashed -- <LocalTime> renders nothing
-- when the value is absent -- so the only symptom was a team page showing
-- fixtures with no times next to a home page showing them with times, which
-- reads as a display bug rather than as missing data.
--
-- ORDERING, WHILE WE ARE HERE
--
-- get_team_matches ORDERs BY inside a CTE and then jsonb_agg()s it. That
-- ordering is not guaranteed to survive the aggregate -- SQL only promises it
-- if the ORDER BY is on the aggregate itself. It happens to have worked, and
-- the frontend re-sorts anyway, but since the aggregate is being touched the
-- ordering moves to where it is actually binding, with kickoff as the
-- within-day tiebreak that 0085 introduced.

-- --- get_team_matches ----------------------------------------------------
-- Returns jsonb, so adding a key is not a signature change.

create or replace function public.get_team_matches(p_lens_team_id uuid)
returns jsonb
language plpgsql
security definer
as $function$
DECLARE
  v_result JSONB;
  v_match_names TEXT[];
BEGIN
  -- Get all names this team appears as in matches
  SELECT ARRAY_AGG(DISTINCT te.provider_name) || ARRAY[(SELECT name FROM teams WHERE lens_team_id = p_lens_team_id)]
  INTO v_match_names
  FROM team_external_ids te
  WHERE te.lens_team_id = p_lens_team_id AND te.provider_name IS NOT NULL;

  WITH team_name_map AS (
    -- Map match-level team names to canonical teams for badge lookup
    SELECT DISTINCT te.provider_name AS match_name, t.badge_url, t.colour_primary, t.name AS canonical_name
    FROM teams t
    JOIN team_external_ids te ON te.lens_team_id = t.lens_team_id
    WHERE te.provider_name IS NOT NULL
    UNION
    SELECT t.name AS match_name, t.badge_url, t.colour_primary, t.name AS canonical_name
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
      am.colour_primary AS away_colour
    FROM matches m
    LEFT JOIN team_name_map hm ON hm.match_name = m.home_team
    LEFT JOIN team_name_map am ON am.match_name = m.away_team
    WHERE m.home_team = ANY(v_match_names) OR m.away_team = ANY(v_match_names)
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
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
      'away_colour', md.away_colour
    )
    ORDER BY md.match_date DESC, md.kickoff_utc DESC NULLS LAST
  ), '[]'::jsonb) INTO v_result
  FROM match_data md;

  RETURN v_result;
END;
$function$;

-- --- get_matches_by_month ------------------------------------------------
-- RETURNS TABLE, so the added column is a new signature and needs a drop.

drop function if exists public.get_matches_by_month(integer, integer);

create function public.get_matches_by_month(yr integer, mo integer)
returns table(lens_match_id uuid, match_date date, kickoff_utc timestamptz, home_team text, away_team text, home_score integer, away_score integer, competition text, home_badge text, away_badge text, home_colour text, away_colour text)
language sql
stable security definer
as $function$
  SELECT
    m.lens_match_id,
    m.match_date,
    m.kickoff_utc,
    m.home_team,
    m.away_team,
    m.home_score,
    m.away_score,
    m.competition,
    ht_data.badge_url AS home_badge,
    at_data.badge_url AS away_badge,
    ht_data.colour_primary AS home_colour,
    at_data.colour_primary AS away_colour
  FROM matches m
  LEFT JOIN teams ht ON lower(replace(ht.name, ' FC', '')) = lower(m.home_team)
    OR ht.normalized_name = lower(replace(m.home_team, ' ', '-'))
  LEFT JOIN teams ht_data ON ht_data.lens_team_id = COALESCE(ht.lens_team_id,
    (SELECT tei.lens_team_id FROM team_external_ids tei WHERE tei.external_id = m.home_team LIMIT 1))
  LEFT JOIN teams at ON lower(replace(at.name, ' FC', '')) = lower(m.away_team)
    OR at.normalized_name = lower(replace(m.away_team, ' ', '-'))
  LEFT JOIN teams at_data ON at_data.lens_team_id = COALESCE(at.lens_team_id,
    (SELECT tei2.lens_team_id FROM team_external_ids tei2 WHERE tei2.external_id = m.away_team LIMIT 1))
  WHERE m.match_date >= make_date(yr, mo, 1)
    AND m.match_date < (make_date(yr, mo, 1) + INTERVAL '1 month')
  ORDER BY m.match_date ASC, m.kickoff_utc ASC NULLS LAST, m.home_team ASC;
$function$;

grant execute on function public.get_matches_by_month(integer, integer) to anon, authenticated;
