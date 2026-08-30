-- Carry kickoff_utc out to the fixture and result lists.
--
-- 0084 added the column and the scraper fills it. This is the read path: the
-- display view, then the two RPCs the home page's Matchweek section calls.
--
-- ORDERING NOW HAS A REAL ANSWER
--
-- Both functions ordered by match_date alone, so the four fixtures on a
-- Saturday came back in whatever order the scan produced -- a 12:30 kickoff
-- could sit below a 20:00 one. There was no way to do better, because the
-- times did not exist. They do now, so kickoff is the tiebreak within a day.
--
-- NULLS LAST on the ascending list and NULLS LAST on the descending one both
-- mean the same thing: a row we could not establish a kickoff for sorts to the
-- end of its own day rather than jumping to the front of it. Nothing is
-- dropped or hidden for want of a time.
--
-- WHAT IS DELIBERATELY NOT CHANGED
--
-- get_upcoming_fixtures still filters on `match_date >= CURRENT_DATE` rather
-- than `kickoff_utc >= now()`. The precise version looks obviously better and
-- is a behaviour change: a match that kicked off an hour ago and has no score
-- yet would disappear from "Coming up" mid-game instead of sitting there. That
-- is a product call about what an in-progress match should do, not a
-- correctness fix, so it is left for a decision rather than smuggled in here.

create or replace view public.v_display_matches as
 WITH ds AS (
         SELECT c.competition_id,
            c.code AS competition_code,
            display_season_id(c.competition_id) AS season_id
           FROM competitions c
        )
 SELECT m.lens_match_id,
    m.match_date,
    m.home_team,
    m.away_team,
    m.competition,
    m.season,
    m.home_score,
    m.away_score,
    m.created_at,
    m.updated_at,
    m.competition_id,
    m.season_id,
    ds.competition_code,
    -- Appended rather than placed next to match_date: CREATE OR REPLACE VIEW
    -- can only add columns at the end, and dropping this view would cascade
    -- to every RPC below it.
    m.kickoff_utc
   FROM (matches m
     JOIN ds ON (((ds.competition_id = m.competition_id) AND (ds.season_id = m.season_id))));

-- Adding a column to a RETURNS TABLE is not a replace, it is a new signature,
-- so both functions must be dropped first.
drop function if exists public.get_upcoming_fixtures(integer, text);
drop function if exists public.get_recent_results(integer, text);

create function public.get_upcoming_fixtures(lim integer default 5, p_competition_code text default 'EPL'::text)
returns table(lens_match_id uuid, match_date date, kickoff_utc timestamptz, home_team text, away_team text, home_score integer, away_score integer, competition text, home_badge text, away_badge text, home_colour text, away_colour text)
language sql
stable security definer
set search_path to 'public'
as $function$
  SELECT
    m.lens_match_id, m.match_date, m.kickoff_utc, m.home_team, m.away_team,
    m.home_score, m.away_score, m.competition,
    ht_data.badge_url AS home_badge,
    at_data.badge_url AS away_badge,
    ht_data.colour_primary AS home_colour,
    at_data.colour_primary AS away_colour
  FROM v_display_matches m
  LEFT JOIN teams ht ON lower(replace(ht.name, ' FC', '')) = lower(m.home_team)
    OR ht.normalized_name = lower(replace(m.home_team, ' ', '-'))
  LEFT JOIN teams ht_data ON ht_data.lens_team_id = COALESCE(ht.lens_team_id,
    (SELECT tei.lens_team_id FROM team_external_ids tei WHERE tei.external_id = m.home_team LIMIT 1))
  LEFT JOIN teams at ON lower(replace(at.name, ' FC', '')) = lower(m.away_team)
    OR at.normalized_name = lower(replace(m.away_team, ' ', '-'))
  LEFT JOIN teams at_data ON at_data.lens_team_id = COALESCE(at.lens_team_id,
    (SELECT tei2.lens_team_id FROM team_external_ids tei2 WHERE tei2.external_id = m.away_team LIMIT 1))
  WHERE m.home_score IS NULL
    AND m.match_date >= CURRENT_DATE
    AND m.competition_code = p_competition_code
  ORDER BY m.match_date ASC, m.kickoff_utc ASC NULLS LAST
  LIMIT lim;
$function$;

create function public.get_recent_results(lim integer default 6, p_competition_code text default 'EPL'::text)
returns table(lens_match_id uuid, match_date date, kickoff_utc timestamptz, home_team text, away_team text, home_score integer, away_score integer, competition text, home_badge text, away_badge text, home_colour text, away_colour text)
language sql
stable security definer
set search_path to 'public'
as $function$
  SELECT
    m.lens_match_id, m.match_date, m.kickoff_utc, m.home_team, m.away_team,
    m.home_score, m.away_score, m.competition,
    ht_data.badge_url AS home_badge,
    at_data.badge_url AS away_badge,
    ht_data.colour_primary AS home_colour,
    at_data.colour_primary AS away_colour
  FROM v_display_matches m
  LEFT JOIN teams ht ON lower(replace(ht.name, ' FC', '')) = lower(m.home_team)
    OR ht.normalized_name = lower(replace(m.home_team, ' ', '-'))
  LEFT JOIN teams ht_data ON ht_data.lens_team_id = COALESCE(ht.lens_team_id,
    (SELECT tei.lens_team_id FROM team_external_ids tei WHERE tei.external_id = m.home_team LIMIT 1))
  LEFT JOIN teams at ON lower(replace(at.name, ' FC', '')) = lower(m.away_team)
    OR at.normalized_name = lower(replace(m.away_team, ' ', '-'))
  LEFT JOIN teams at_data ON at_data.lens_team_id = COALESCE(at.lens_team_id,
    (SELECT tei2.lens_team_id FROM team_external_ids tei2 WHERE tei2.external_id = m.away_team LIMIT 1))
  WHERE m.home_score IS NOT NULL
    AND m.competition_code = p_competition_code
  ORDER BY m.match_date DESC, m.kickoff_utc DESC NULLS LAST
  LIMIT lim;
$function$;

-- Dropping a function drops its grants with it.
grant execute on function public.get_upcoming_fixtures(integer, text) to anon, authenticated;
grant execute on function public.get_recent_results(integer, text)   to anon, authenticated;
