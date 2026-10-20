-- 0143: return each side's lens_team_id from get_upcoming_fixtures and
-- get_recent_results, so callers can join on identity instead of on name.
--
-- ─────────────────────────────────────────────────────────────────────────
-- SYMPTOM
--
-- The "Coming up" fixture cards on the league home page showed no last-5 form
-- dots for Brighton, Coventry and Ipswich, while every other club in the next
-- five fixtures had them.
--
-- CAUSE
--
-- The fixtures section joins get_upcoming_fixtures to get_team_form_table in
-- TypeScript, by lowercased name. The two sides spell clubs differently:
--
--   get_upcoming_fixtures.home_team    WhoScored      "Brighton"
--   get_team_form_table.team_name      Transfermarkt  "Brighton & Hove Albion"
--   get_team_form_table.normalized_name               "brighton hove albion"
--
-- The form row existed (Brighton WWWWD, Coventry LWWLL, Ipswich LWLWL); the
-- lookup just never found it. Any club whose WhoScored name differs from its
-- Transfermarkt one is affected whenever it appears in the next five fixtures,
-- so the set of blank clubs changes week to week. Arsenal, Fulham and Everton
-- are spelled identically in both systems, which is why they always worked.
--
-- FIX
--
-- Both functions already resolve each side to a canonical club to fetch its
-- badge and colour (ht_data / at_data, falling back to team_external_ids). They
-- just never returned the id. Returning it lets the frontend join on
-- lens_team_id, the key get_team_form_table already carries, and no name
-- matching is needed on the client at all.
--
-- The resolution logic is unchanged; only the two id columns are new.
-- get_recent_results gets them too because both feed the same MatchWithTeams
-- type, and a type that holds the ids for one source and not the other would
-- be lying.
--
-- Changing a RETURNS TABLE signature cannot be done with CREATE OR REPLACE,
-- so both functions are dropped first, as in 0085.

drop function if exists public.get_upcoming_fixtures(integer, text);
drop function if exists public.get_recent_results(integer, text);

create function public.get_upcoming_fixtures(lim integer default 5, p_competition_code text default 'EPL'::text)
returns table(lens_match_id uuid, match_date date, kickoff_utc timestamptz, home_team text, away_team text, home_score integer, away_score integer, competition text, home_badge text, away_badge text, home_colour text, away_colour text, home_lens_team_id uuid, away_lens_team_id uuid)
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
    at_data.colour_primary AS away_colour,
    ht_data.lens_team_id AS home_lens_team_id,
    at_data.lens_team_id AS away_lens_team_id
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
returns table(lens_match_id uuid, match_date date, kickoff_utc timestamptz, home_team text, away_team text, home_score integer, away_score integer, competition text, home_badge text, away_badge text, home_colour text, away_colour text, home_lens_team_id uuid, away_lens_team_id uuid)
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
    at_data.colour_primary AS away_colour,
    ht_data.lens_team_id AS home_lens_team_id,
    at_data.lens_team_id AS away_lens_team_id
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
