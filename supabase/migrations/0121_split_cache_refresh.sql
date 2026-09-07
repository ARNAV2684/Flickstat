-- Split the cache refresh so each step gets its own statement timeout.
--
-- 0120 cached the percentile floor and cut the per-row aggregate out of
-- mv_player_radar's WHERE clause — 24,670 buffer hits down to 2,991, 148ms to
-- 25ms. That was necessary and not sufficient: refresh_all_caches() still
-- takes 5.88s against the 8s cap on an IDLE database, and the pipeline calls
-- it on a database that has just absorbed a full scrape. Two seconds of
-- margin is not margin.
--
-- 0120 also tried to fix this by setting statement_timeout inside the
-- function. THAT DOES NOT WORK, and it is worth writing down because it looks
-- like it should. PostgreSQL arms the statement timer when the top-level
-- statement begins; changing the GUC from inside a function the statement is
-- already executing does not re-arm it. Tested directly:
--
--     set local statement_timeout = '1s';
--     select refresh_all_caches();      -- function sets 120s internally
--     ERROR:  57014: canceling statement due to statement timeout
--     CONTEXT: SQL statement "REFRESH MATERIALIZED VIEW CONCURRENTLY
--              mv_player_radar", PL/pgSQL function refresh_all_caches()
--
-- So the timeout cannot be widened from the inside. It can only be avoided by
-- not asking for so much inside one statement.
--
-- Every supabase.rpc() call is its own statement under the `authenticator`
-- role's 8s cap, so three calls get 8s EACH rather than 8s between them.
-- Measured per step, warm:
--
--     floors        0.00s
--     radar         1.27s
--     role_radar    0.18s
--     press height  0.77s
--     foul data     0.27s
--     truncate      0.00s
--
-- The largest single step is 1.27s against 8s. That is margin.
--
-- refresh_all_caches() is KEPT, because it is the right thing to call by hand
-- from the SQL editor or psql where no 8s cap applies, and because deleting a
-- function other things may call is not something to do casually. Its
-- misleading SET LOCAL is removed and replaced with a comment saying why.

-- ─── Radar pair — ordered, and that ordering is load-bearing ─────────────
create or replace function public.refresh_radar_caches()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
BEGIN
  -- mv_player_role_radar is DERIVED from mv_player_radar, so refreshing it
  -- first would re-rank the previous scrape's rates and serve Flickstat
  -- Grades computed from stale percentiles. They stay in one function
  -- precisely so a caller cannot get the order wrong.
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_player_radar;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_player_role_radar;
END;
$function$;

-- ─── Team-level caches ──────────────────────────────────────────────────
create or replace function public.refresh_team_caches()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_team_press_height;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_team_foul_data;

  -- Not re-warmed here: re-warming 20 teams calls get_team_analytics() (heavy
  -- pass-network SQL) per team and would blow the timeout on its own. The
  -- cache repopulates lazily on each team page's first visit.
  TRUNCATE TABLE team_analytics_cache;
END;
$function$;

grant execute on function public.refresh_radar_caches() to service_role;
grant execute on function public.refresh_team_caches()  to service_role;

-- ─── The all-in-one, honest about its constraint ────────────────────────
create or replace function public.refresh_all_caches()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
BEGIN
  -- NO statement_timeout is set here on purpose. An earlier version set one
  -- and it did nothing: the timer is armed when the calling statement starts,
  -- so a function cannot widen its own budget from the inside.
  --
  -- This therefore needs a caller that already allows ~10s. That is true of
  -- the SQL editor and psql, and NOT true of supabase.rpc(), which runs as
  -- `authenticator` with an 8s cap. The pipeline calls refresh_percentile_
  -- floors / refresh_radar_caches / refresh_team_caches separately so each
  -- gets its own 8s.
  PERFORM refresh_percentile_floors();
  PERFORM refresh_radar_caches();
  PERFORM refresh_team_caches();
END;
$function$;
