-- get_team_badges(): every club with its badge AND the names each provider
-- calls it, for resolving opponent names in the player-page charts.
--
-- Two bugs led here:
--
-- 1. getTeamsForBadges() read get_league_standings() with no argument, which
--    defaults to EPL. La Liga player pages therefore looked badges up in a
--    list of 20 Premier League clubs, found nothing, and fell back to a
--    letter for every match chip.
--
-- 2. Even with every club loaded, event rows carry WhoScored / Understat
--    names ("Malaga", "Atletico Madrid", "Athletic Club", "Barcelona") while
--    teams.name is the Transfermarkt form ("Málaga CF", "Atlético de Madrid",
--    "Athletic Bilbao", "FC Barcelona"). The frontend bridged that with
--    substring matching, which both missed real matches and could resolve
--    "Barcelona" to "RCD Espanyol Barcelona". It also decided home/away with
--    an exact string compare, so "FC Barcelona" never equalled "Barcelona"
--    and Raphinha's Last-5 chart listed Barcelona as his opponent.
--
-- The aliases come from team_external_ids -- the same bridge the resolver
-- uses -- so name resolution is an exact lookup rather than a guess.
--
-- SECURITY DEFINER because team_external_ids has RLS on with no policies
-- (service-role only, the raw-layer convention). The function exposes only
-- club names, which are public anyway.

create or replace function public.get_team_badges()
returns table(name text, normalized_name text, badge_url text, aliases text[])
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    t.name,
    t.normalized_name,
    t.badge_url,
    coalesce(
      array_agg(distinct a.alias) filter (where a.alias is not null and a.alias <> ''),
      '{}'
    ) as aliases
  from teams t
  left join team_external_ids e on e.lens_team_id = t.lens_team_id
  left join lateral (
    values (e.provider_name),
           (case when e.provider in ('whoscored', 'understat') then e.external_id end)
  ) as a(alias) on true
  group by t.lens_team_id, t.name, t.normalized_name, t.badge_url;
$function$;

revoke all on function public.get_team_badges() from public;
grant execute on function public.get_team_badges() to anon, authenticated;
