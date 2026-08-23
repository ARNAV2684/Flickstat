-- Make the league-wide leaderboards selectable by competition.
--
-- 0061/0062 scoped these to a SEASON, which stopped the fan-out. They were
-- still not scoped to a COMPETITION: they read v_display_us_profiles, which
-- carries every competition's display season. Today that is one league and
-- the answer is right by accident. The moment La Liga has data, "top
-- scorers" silently becomes top scorers across two leagues — a superlative
-- about a league, computed over two.
--
-- LIMIT is applied in SQL, so this cannot be fixed by filtering in the
-- frontend: "top 20" would be the top 20 of the combined pool before any
-- filter ran, and a league's real 20th-best player would never be returned.
--
-- Each old signature is DROPPED before the new one is created. Adding a
-- defaulted argument with create-or-replace makes an overload, not a
-- replacement, and existing calls then match both — the "function is not
-- unique" failure from 0058b and, before that, get_player_radar(uuid) in
-- 0050. Definitions are captured BEFORE the drops, because dropping first
-- would destroy the source being rewritten.
--
-- The default stays 'EPL' so every existing frontend call keeps working
-- untouched; the hub passes a real code.
--
-- Rewritten in place from the live definitions rather than restated: these
-- functions were never in migration files (they live in backend/db/
-- schemas.sql and ad-hoc changes), so the database is their source of truth.

do $$
declare
  names  text[] := array[
    'get_top_scorers','get_top_creators','get_top_dribblers',
    'get_top_defensive_workhorses','get_season_player_scatter',
    'get_season_xg_overperformers','get_season_xg_underperformers',
    'get_compare_candidates'];
  oldsigs text[];
  newdefs text[];
  i int;
begin
  select array_agg('public.' || p.proname || '(' ||
                   pg_get_function_identity_arguments(p.oid) || ')'
                   order by p.proname),
         array_agg(
           regexp_replace(
             regexp_replace(pg_get_functiondef(p.oid),
               '(CREATE OR REPLACE FUNCTION public\.' || p.proname || '\([^)]*)\)',
               '\1, p_competition_code text DEFAULT ''EPL'')'),
             '(JOIN\s+v_display_us_profiles\s+(\w+)\s+ON\s+\2\.player_id_us\s*=\s*pei_us\.external_id)',
             '\1 AND \2.competition_code = p_competition_code')
           order by p.proname)
    into oldsigs, newdefs
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = any(names);

  if oldsigs is null then
    raise exception 'no target functions found';
  end if;

  for i in 1 .. array_length(oldsigs, 1) loop
    execute 'drop function if exists ' || oldsigs[i];
  end loop;

  for i in 1 .. array_length(newdefs, 1) loop
    execute newdefs[i];
  end loop;

  raise notice 'rescoped % leaderboard function(s)', array_length(newdefs, 1);
end $$;

grant execute on function public.get_top_scorers(integer, text) to anon, authenticated;
grant execute on function public.get_top_creators(integer, text) to anon, authenticated;
grant execute on function public.get_top_dribblers(integer, integer, text) to anon, authenticated;
grant execute on function public.get_top_defensive_workhorses(integer, integer, text) to anon, authenticated;
grant execute on function public.get_season_player_scatter(integer, text) to anon, authenticated;
grant execute on function public.get_season_xg_overperformers(integer, numeric, integer, text) to anon, authenticated;
grant execute on function public.get_season_xg_underperformers(integer, numeric, integer, text) to anon, authenticated;
grant execute on function public.get_compare_candidates(text, text) to anon, authenticated;
