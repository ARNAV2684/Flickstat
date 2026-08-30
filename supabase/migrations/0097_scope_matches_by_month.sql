-- Let the matches calendar say which competition it is showing.
--
-- /matches renders a month of fixtures and called get_matches_by_month(yr, mo),
-- which had no competition parameter at all. It returned every match in that
-- month from every competition we hold, merged, with nothing in the row saying
-- which was which — while the page's own heading read "EPL 2025/26 fixture
-- calendar". In August 2026 that is 20 Premier League matches and 30 La Liga
-- ones in one undifferentiated list under an English heading.
--
-- Two additions, both needed before the page can offer a filter:
--
--   p_competition_code   NULL keeps today's behaviour (everything), so the
--                        parameter is additive and the page chooses.
--   competition_code     returned per row, so a combined view can still label
--                        and group what it is showing rather than guessing
--                        from the club names.
--
-- kickoff_utc comes along too (added in 0084) and the ordering now uses it, so
-- a Saturday's fixtures list in the order they kick off rather than
-- alphabetically by home club.
--
-- The competitions join is INNER, not LEFT. Every one of the 1,140 matches has
-- competition_id populated, and a match that somehow lacked one has no
-- business appearing in a competition calendar unlabelled.

drop function if exists public.get_matches_by_month(integer, integer);

create function public.get_matches_by_month(
  yr integer,
  mo integer,
  p_competition_code text default null
)
returns table(lens_match_id uuid, match_date date, kickoff_utc timestamptz, competition_code text, home_team text, away_team text, home_score integer, away_score integer, competition text, home_badge text, away_badge text, home_colour text, away_colour text)
language sql
stable security definer
set search_path to 'public'
set statement_timeout to '15s'
as $function$
  SELECT
    m.lens_match_id,
    m.match_date,
    m.kickoff_utc,
    c.code AS competition_code,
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
  JOIN competitions c ON c.competition_id = m.competition_id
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
    AND (p_competition_code IS NULL OR c.code = p_competition_code)
  ORDER BY m.match_date ASC, m.kickoff_utc ASC NULLS LAST, m.home_team ASC;
$function$;

grant execute on function public.get_matches_by_month(integer, integer, text) to anon, authenticated;
