-- BSD shots fallback — dump every live reader of the Understat shot tables.
--
-- Input for migration 0157 (docs/BSD_SHOTS_FALLBACK_PLAN.md section 5.3).
-- Twelve of the readers predate supabase/migrations/, and 0067 rewrote
-- function bodies in place with a regex over pg_get_functiondef, so the
-- migration text cannot be trusted as the current definition. This reads the
-- definitions from the database itself.
--
-- Read-only. It returns ONE row with ONE text cell, saved as
-- docs/bsd_shots_fallback_dump.txt (last run 18 Nov 2026 UTC: 19 functions,
-- 0 views). Either paste it into the Supabase SQL editor (project Lens_EU), or,
-- from a folder linked to the project with the Supabase CLI:
--   npx supabase db query --remote --read-only --output-format json -f <this file>
-- (the CLI turns a multi-line inline query into an empty one on Windows; use -f).
--
-- It finds readers by searching function source, rather than trusting the
-- plan's list of 19, so a reader the plan missed shows up too.

with readers as (
  select p.oid,
         p.proname,
         pg_get_function_identity_arguments(p.oid) as args,
         p.prosecdef                               as security_definer,
         p.provolatile::text                       as volatility,
         coalesce(array_to_string(p.proacl, ' '), '(default)') as acl,
         p.prosrc ilike '%raw_understat_shots_players%' as reads_shots,
         p.prosrc ilike '%raw_understat_matches%'       as reads_us_matches
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and (p.prosrc ilike '%raw_understat_shots_players%'
         or p.prosrc ilike '%raw_understat_matches%')
),
views as (
  select c.relname,
         case c.relkind when 'v' then 'view' when 'm' then 'materialized view' end as kind,
         pg_get_viewdef(c.oid, true) as def
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind in ('v', 'm')
    and (pg_get_viewdef(c.oid, true) ilike '%raw_understat_shots_players%'
         or pg_get_viewdef(c.oid, true) ilike '%raw_understat_matches%')
)
select
  '-- dumped ' || now()::text || E'\n'
  || '-- functions: ' || (select count(*) from readers)
  || ', views: '      || (select count(*) from views) || E'\n\n'
  || coalesce((
       select string_agg(
                '-- ==== ' || proname || '(' || args || ')' || E'\n'
                || '-- security_definer=' || security_definer
                || ' volatility=' || volatility
                || ' reads_shots=' || reads_shots
                || ' reads_us_matches=' || reads_us_matches || E'\n'
                || '-- acl: ' || acl || E'\n'
                || pg_get_functiondef(oid) || E';\n',
                E'\n' order by proname, args)
       from readers), '')
  || E'\n'
  || coalesce((
       select string_agg(
                '-- ==== ' || kind || ' ' || relname || E'\n'
                || 'create or replace view public.' || relname || ' as' || E'\n' || def,
                E'\n\n' order by relname)
       from views), '')
  as dump;

-- Also useful for 0157: how each column the frontend reads is shaped today.
-- select * from pg_indexes where tablename in
--   ('raw_understat_shots_players', 'match_external_ids', 'player_external_ids');
