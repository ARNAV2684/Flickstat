-- get_team_analytics: drop the 12-hour TTL on team_analytics_cache.
--
-- The cache is already invalidated EXPLICITLY whenever its inputs change:
-- refresh_team_caches() (pipeline, every run) and
-- scripts/backfill_partial_matches.py both TRUNCATE / delete it. The TTL
-- added nothing on top of that except throwaway recomputes: a row older than
-- 12 hours was treated as a miss and rebuilt from raw events even though no
-- data under it had changed.
--
-- Measured on 12 Sep 2026: of 57 cached rows only 19 were inside the TTL
-- (EPL 2026/27 3 of 20, LALIGA 11 of 20, EPL 2025/26 3 of 17 -- a season
-- that is FINISHED and can never change). Every other row cost a full
-- rebuild on its next read: ~1.07 s each warm, get_team_analytics averaging
-- 2.1 s/call historically with a 51 s worst case.
--
-- Behaviour after this: first read after a pipeline run computes and caches;
-- every later read is a single-row primary-key lookup until the next run
-- truncates it. Same freshness as before, since nothing but a pipeline run
-- changes the underlying data.
--
-- Capture-and-patch (as in 0113): the function is ~8k characters and this
-- change is one line, so the live definition is patched rather than retyped,
-- and the migration refuses to run if the clause it expects is not there.

do $$
declare
  v_def text;
  v_new text;
begin
  select pg_get_functiondef('public.get_team_analytics(uuid, text, integer)'::regprocedure) into v_def;
  v_new := replace(v_def,
    E'    AND season_start_year = v_yr\n    AND refreshed_at > now() - INTERVAL ''12 hours'';',
    E'    AND season_start_year = v_yr;');
  if v_new = v_def then
    raise exception 'get_team_analytics: TTL clause not found, nothing patched';
  end if;
  execute v_new;
end $$;
