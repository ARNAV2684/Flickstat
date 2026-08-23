-- Scope fixtures and results to one competition-season.
--
-- Both read public.matches unfiltered, so "recent results" would show last
-- season's final day next to this season's opener, and "upcoming fixtures"
-- would mix leagues once La Liga lands.
--
-- The old single-argument signatures are DROPPED, not left alongside. A
-- create-or-replace with an extra defaulted argument makes a second
-- overload, and a call supplying only `lim` then matches both — "function
-- is not unique". That is exactly how get_player_radar(uuid) broke in 0050.

drop function if exists public.get_recent_results(integer);
drop function if exists public.get_upcoming_fixtures(integer);

create or replace function public.get_recent_results(
  lim integer default 6,
  p_competition_code text default 'EPL'
)
returns table(lens_match_id uuid, match_date date, home_team text, away_team text,
              home_score integer, away_score integer, competition text,
              home_badge text, away_badge text, home_colour text, away_colour text)
language sql
stable security definer
set search_path = public
as $function$
  SELECT
    m.lens_match_id, m.match_date, m.home_team, m.away_team,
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
  ORDER BY m.match_date DESC
  LIMIT lim;
$function$;

create or replace function public.get_upcoming_fixtures(
  lim integer default 5,
  p_competition_code text default 'EPL'
)
returns table(lens_match_id uuid, match_date date, home_team text, away_team text,
              home_score integer, away_score integer, competition text,
              home_badge text, away_badge text, home_colour text, away_colour text)
language sql
stable security definer
set search_path = public
as $function$
  SELECT
    m.lens_match_id, m.match_date, m.home_team, m.away_team,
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
  ORDER BY m.match_date ASC
  LIMIT lim;
$function$;

grant execute on function public.get_recent_results(integer, text) to anon, authenticated;
grant execute on function public.get_upcoming_fixtures(integer, text) to anon, authenticated;
