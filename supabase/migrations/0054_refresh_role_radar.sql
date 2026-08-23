-- Keep the role-pooled percentiles in step with the radar they derive from.
--
-- mv_player_role_radar (0053) re-ranks mv_player_radar's per-90 rates within
-- a fine-grained role. It is downstream, so refreshing it BEFORE its source
-- would rank last scrape's numbers — Flickstat Grades would silently serve a
-- season-old verdict while every other section on the page showed fresh data.
-- The ordering in this function is load-bearing, not cosmetic.
--
-- CONCURRENTLY is safe here because 0053 creates a unique index on
-- (lens_player_id, competition_code, season_start_year), which Postgres
-- requires for a concurrent refresh.

create or replace function public.refresh_all_caches()
returns void
language plpgsql
security definer
as $function$
BEGIN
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
  -- the Supabase 8s statement timeout. Instead, cache is lazily
  -- populated on each team page's first visit (~1-2s one-time cost
  -- per team, then served from cache for 12 hours).
  TRUNCATE TABLE team_analytics_cache;
END;
$function$;
