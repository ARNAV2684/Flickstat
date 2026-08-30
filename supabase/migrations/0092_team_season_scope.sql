-- ============================================================
-- Team-page season scope (PR #190 §3 follow-up)
--
-- Same pattern as 0087_player_season_scope.sql, for teams. NULL always
-- means "most recent season with data", never "all seasons" -- see that
-- migration's comment for why this direction is deliberate (fail-safe:
-- a forgetful caller gets the right shape of answer for a possibly-wrong
-- season, which is visible, never a silent multi-season blend, which
-- looks like working code).
--
-- Team identity is bridged from lens_team_id to the free-text
-- matches.home_team/away_team via team_external_ids.provider_name +
-- teams.name -- the same team_match_names shape already used by
-- get_league_standings, get_team_form_table, get_team_xg_table and
-- get_team_matches.
--
-- No events/has_events columns here (unlike get_player_seasons): that
-- distinction exists on the player side because a player can have
-- WhoScored event coverage without Understat coverage. Teams don't have
-- an analogous per-source gap, so it isn't reproduced here.
-- ============================================================

create or replace function public.get_team_seasons(p_lens_team_id uuid)
returns table(
  competition_code text,
  competition_name text,
  season_start_year integer,
  season_label text,
  matches integer
)
language sql
stable security definer
set search_path to 'public'
as $function$
  with team_match_names as (
    select
      array_agg(distinct te.provider_name) filter (where te.provider_name is not null) || array[t.name] as names
    from teams t
    left join team_external_ids te on te.lens_team_id = t.lens_team_id
    where t.lens_team_id = p_lens_team_id
    group by t.lens_team_id, t.name
  ),
  played as (
    select m.competition_id, m.season_id, count(*)::int as matches
    from matches m, team_match_names tmn
    where (m.home_team = any(tmn.names) or m.away_team = any(tmn.names))
      and m.home_score is not null
      and m.away_score is not null
    group by m.competition_id, m.season_id
  )
  select
    c.code as competition_code,
    c.name as competition_name,
    s.start_year as season_start_year,
    s.start_year || '/' || right((s.start_year + 1)::text, 2) as season_label,
    p.matches
  from played p
  join competitions c on c.competition_id = p.competition_id
  join seasons s on s.season_id = p.season_id
  order by s.start_year desc, p.matches desc;
$function$;

create or replace function public.team_default_scope(p_lens_team_id uuid)
returns table(competition_code text, season_start_year integer)
language sql
stable security definer
set search_path to 'public'
as $function$
  select s.competition_code, s.season_start_year
  from get_team_seasons(p_lens_team_id) s
  order by s.season_start_year desc, s.matches desc
  limit 1;
$function$;

grant execute on function public.get_team_seasons(uuid) to anon, authenticated;
grant execute on function public.team_default_scope(uuid) to anon, authenticated;
