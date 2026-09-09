-- Stop the nightly cache refresh timing out, and give back the headroom 0115
-- spent.
--
-- The La Liga pipeline failed on 6 and 7 September, both times identically:
--
--     FAILED Database cache refresh failed:
--       'canceling statement due to statement timeout', code 57014
--
-- It last succeeded on 5 September, hours before 0115 was applied. That is
-- causation, not coincidence, and the fault is 0115's.
--
-- WHAT 0115 DID. It replaced a constant in mv_player_radar's WHERE clause,
--
--     us.minutes_us >= 900
--
-- with a call to percentile_minutes_floor(), so the floor could rise with the
-- season instead of being a number somebody had to remember to change. That
-- part was right and is kept. What was missed is that the function runs an
-- aggregate over raw_understat_player_profiles, and a function in a WHERE
-- clause is evaluated PER ROW — so a filter that used to be an integer
-- comparison became 1,341 aggregate scans, 24,670 shared buffer hits for a
-- single predicate.
--
-- WHY THAT BECAME A FAILURE RATHER THAN A SLOWDOWN. Every supabase.rpc() call
-- runs as the `authenticator` role, which carries statement_timeout=8s, and
-- refresh_all_caches() is ONE statement — four matviews and a truncate share
-- that budget. Eight seconds was always tight for that much work; 0115 ate
-- what slack remained. It is marginal rather than broken, which is why it
-- still succeeds when run by hand and fails inside the pipeline, where the
-- database is busy with the writes the scrape just finished.
--
-- Two fixes, because they address different things:
--
--   1. The floor is now CACHED. percentile_minutes_floor() reads a three-row
--      table instead of aggregating, so the per-row cost collapses to a
--      trivial lookup. This gives the headroom back rather than raising the
--      ceiling.
--
--   2. refresh_all_caches() sets its own statement_timeout. Eight seconds is
--      a sensible cap for a user-facing query and a silly one for a nightly
--      maintenance job that legitimately rebuilds four matviews. This is the
--      part that stops a busy database turning a slow refresh into a red run.
--
-- Deliberately NOT done: patching mv_player_radar's definition again. It is
-- ~19,000 characters and has a dependent; every drop-and-recreate is a chance
-- to lose an index, a grant, or the definition itself. Making the function
-- cheap achieves the same result without touching it.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. The cache
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.percentile_floor_cache (
  competition_code  text    not null,
  season_start_year smallint not null,
  floor_minutes     integer not null,
  computed_at       timestamptz not null default now(),
  primary key (competition_code, season_start_year)
);

comment on table public.percentile_floor_cache is
  'Precomputed output of percentile_minutes_floor() per competition-season. '
  'Exists so the floor can be read as a lookup inside mv_player_radar''s WHERE '
  'clause instead of re-running an aggregate for every row. Rebuilt by '
  'refresh_percentile_floors(), which refresh_all_caches() calls first.';

alter table public.percentile_floor_cache enable row level security;
grant select on public.percentile_floor_cache to anon, authenticated, service_role;

-- Public-read, like the other reference data the frontend reaches through.
-- Both roles, not just anon: granting anon alone is what made signed-in users
-- see zero rows back in migration 0016.
drop policy if exists percentile_floor_cache_read on public.percentile_floor_cache;
create policy percentile_floor_cache_read
  on public.percentile_floor_cache for select
  to anon, authenticated using (true);

-- ─────────────────────────────────────────────────────────────────────────
-- 2. Rebuild function
-- ─────────────────────────────────────────────────────────────────────────
-- One aggregate per competition-season, run once per refresh, instead of one
-- per row of the matview.
create or replace function public.refresh_percentile_floors()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
BEGIN
  INSERT INTO percentile_floor_cache
    (competition_code, season_start_year, floor_minutes, computed_at)
  SELECT u.competition_code,
         u.season_start_year,
         LEAST(900, GREATEST(180, floor(MAX(u.minutes_us) * 0.5)::integer)),
         now()
  FROM raw_understat_player_profiles u
  WHERE u.competition_code IS NOT NULL
    AND u.season_start_year IS NOT NULL
  GROUP BY u.competition_code, u.season_start_year
  ON CONFLICT (competition_code, season_start_year) DO UPDATE
    SET floor_minutes = EXCLUDED.floor_minutes,
        computed_at   = EXCLUDED.computed_at;
END;
$function$;

grant execute on function public.refresh_percentile_floors()
  to service_role;

select public.refresh_percentile_floors();

-- ─────────────────────────────────────────────────────────────────────────
-- 3. The floor becomes a lookup
-- ─────────────────────────────────────────────────────────────────────────
-- Same contract, same numbers, ~24,000 fewer buffer hits per predicate.
--
-- The fallback matters and is not defensive padding: a competition-season the
-- cache has not seen yet — the first scrape of a new season, before the next
-- nightly refresh — must still get a correct floor rather than silently
-- defaulting to the 180 minimum and showing percentiles to everyone. It costs
-- one aggregate for that one competition until the cache catches up, which is
-- the right trade: correct and briefly slow beats fast and wrong.
--
-- SECURITY DEFINER stays load-bearing. raw_understat_player_profiles has RLS
-- on with ZERO policies, and a blocked read there returns no rows rather than
-- an error, so without this the fallback would quietly yield NULL.
create or replace function public.percentile_minutes_floor(
  p_competition_code  text,
  p_season_start_year integer
)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(
    (select c.floor_minutes
       from percentile_floor_cache c
      where c.competition_code  = p_competition_code
        and c.season_start_year = p_season_start_year),
    least(
      900,
      greatest(
        180,
        coalesce(
          (select floor(max(u.minutes_us) * 0.5)::integer
             from raw_understat_player_profiles u
            where u.competition_code  = p_competition_code
              and u.season_start_year = p_season_start_year),
          180
        )
      )
    )
  );
$function$;

-- ─────────────────────────────────────────────────────────────────────────
-- 4. Give the nightly refresh room to breathe
-- ─────────────────────────────────────────────────────────────────────────
-- SET LOCAL scopes the timeout to this function's transaction, so it cannot
-- leak into anything else the connection goes on to do. Floors are rebuilt
-- FIRST — mv_player_radar reads them, so rebuilding after would refresh the
-- view against yesterday's floor and quietly serve a season-old bar for a day.
create or replace function public.refresh_all_caches()
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
BEGIN
  -- 8s is the `authenticator` role's cap and is right for a user query. This
  -- is a maintenance job rebuilding four matviews; it needs a different bar.
  SET LOCAL statement_timeout = '120s';

  -- 0. Floors first: mv_player_radar's WHERE clause reads them.
  PERFORM refresh_percentile_floors();

  -- 1. Refresh player radar materialized view
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_player_radar;

  -- 1b. Role-pooled percentiles are DERIVED from mv_player_radar, so they
  -- must refresh after it or Flickstat Grades serve percentiles computed
  -- from the previous scrape's rates. Ordering here is load-bearing.
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_player_role_radar;

  -- 2. Refresh team press height + foul data MVs
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_team_press_height;
  REFRESH MATERIALIZED VIEW CONCURRENTLY mv_team_foul_data;

  -- 3. Invalidate team analytics cache.
  -- We do NOT re-warm here — re-warming 20 teams in a loop calls
  -- get_team_analytics() (heavy pass-network SQL) per team and blows
  -- the statement timeout. Instead, cache is lazily populated on each
  -- team page's first visit (~1-2s one-time cost per team, then served
  -- from cache for 12 hours).
  TRUNCATE TABLE team_analytics_cache;
END;
$function$;
