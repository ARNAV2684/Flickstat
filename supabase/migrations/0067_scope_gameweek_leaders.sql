-- Scope the gameweek leaders to one competition.
--
-- All five read public.matches unfiltered, twice: once in a `win` CTE that
-- takes MAX(match_date) to find the latest matchday, and once for the
-- matches inside that window.
--
-- The date window made this look safe — a lookback naturally lands on recent
-- fixtures — but the CTE is the problem. With two leagues in the table,
-- MAX(match_date) is the latest match ANYWHERE, so a league that played on
-- Saturday would have its "gameweek" defined by another league's Sunday
-- fixture, and the leaders computed across both.
--
-- Substituted as a subquery rather than a bare table swap, because the
-- filter has to apply in both places and the second usage
-- ("FROM matches m, win") has its WHERE clause further down. Wrapping the
-- source guarantees the scope regardless of the surrounding predicate.
--
-- Old signatures dropped before creation — a defaulted argument added via
-- create-or-replace makes an overload, not a replacement (see 0058b).

do $$
declare
  oldsigs text[];
  newdefs text[];
  i int;
begin
  select array_agg('public.' || p.proname || '(' ||
                   pg_get_function_identity_arguments(p.oid) || ')' order by p.proname),
         array_agg(
           regexp_replace(
             regexp_replace(pg_get_functiondef(p.oid),
               '(CREATE OR REPLACE FUNCTION public\.' || p.proname || '\([^)]*)\)',
               '\1, p_competition_code text DEFAULT ''EPL'')'),
             '\mFROM matches m\M',
             'FROM (SELECT * FROM v_display_matches WHERE competition_code = p_competition_code) m',
             'g') order by p.proname)
    into oldsigs, newdefs
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname like 'get\_gameweek\_%';

  if oldsigs is null then
    raise exception 'no gameweek functions found';
  end if;

  for i in 1 .. array_length(oldsigs, 1) loop
    execute 'drop function if exists ' || oldsigs[i];
  end loop;

  for i in 1 .. array_length(newdefs, 1) loop
    execute newdefs[i];
  end loop;

  raise notice 'rescoped % gameweek function(s)', array_length(newdefs, 1);
end $$;

grant execute on function public.get_gameweek_top_shooter(integer, text) to anon, authenticated;
grant execute on function public.get_gameweek_top_creator(integer, text) to anon, authenticated;
grant execute on function public.get_gameweek_top_dribbler(integer, text) to anon, authenticated;
grant execute on function public.get_gameweek_top_defender(integer, text) to anon, authenticated;
grant execute on function public.get_gameweek_top_goalkeeper(integer, text) to anon, authenticated;
