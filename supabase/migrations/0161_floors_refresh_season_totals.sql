-- 0161: the percentile floor refresh brings the season totals up to date first.
--
-- The floors read mv_player_season_totals since 0159, and so does the radar
-- refreshed after them, so the totals have to be current before either runs.
-- Every version of the pipeline, including the one on main before 0159
-- merges, calls refresh_percentile_floors() first in its cache refresh. Doing
-- the totals here means no pipeline change is needed and no run can refresh
-- the floors from stale totals.
--
-- Cost: about one second (measured 0.9 s on 19 Nov 2026), inside the
-- service role's 60 s.

create or replace function public.refresh_percentile_floors()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
BEGIN
  PERFORM public.refresh_player_season_totals();

  INSERT INTO percentile_floor_cache
    (competition_code, season_start_year, floor_minutes, computed_at)
  SELECT u.competition_code,
         u.season_start_year,
         LEAST(900, GREATEST(180, floor(MAX(u.minutes_us) * 0.5)::integer)),
         now()
  FROM mv_player_season_totals u
  WHERE u.competition_code IS NOT NULL
    AND u.season_start_year IS NOT NULL
  GROUP BY u.competition_code, u.season_start_year
  ON CONFLICT (competition_code, season_start_year) DO UPDATE
    SET floor_minutes = EXCLUDED.floor_minutes,
        computed_at   = EXCLUDED.computed_at;
END;
$function$;

-- Only the pipeline (service role) runs this. anon and authenticated could
-- call it before, which mattered little for a 2 ms floor refresh; it now
-- rebuilds the season totals too, so the public key should not be able to
-- trigger that on demand.
revoke all on function public.refresh_percentile_floors() from public, anon, authenticated;
grant execute on function public.refresh_percentile_floors() to service_role;

-- The other two cache refreshes had the same open grant. The radar refresh
-- alone is ~1.7 s of work, so they get the same treatment. The pipeline runs
-- as service_role (0150), so nothing that should call them loses access.
revoke all on function public.refresh_radar_caches() from public, anon, authenticated;
grant execute on function public.refresh_radar_caches() to service_role;
revoke all on function public.refresh_team_caches() from public, anon, authenticated;
grant execute on function public.refresh_team_caches() to service_role;
