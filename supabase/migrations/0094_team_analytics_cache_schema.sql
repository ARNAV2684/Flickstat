-- ============================================================
-- Widen team_analytics_cache to a per-season key (PR #190 §3)
--
-- get_team_analytics is about to gain a season argument (0095). Its
-- cache was keyed on lens_team_id alone (PRIMARY KEY (lens_team_id)),
-- which means once seasons are switchable, a request for one season
-- would serve another season's cached blob for up to 12 hours -- a new
-- correctness bug on the exact feature this PR adds, not something the
-- PR body itself called out. Fixed by widening the key before the
-- function that reads/writes it changes.
--
-- Existing rows carry no season value and cannot be safely reinterpreted
-- as belonging to any particular season, so they're truncated here --
-- this is a one-time truncate distinct from (and in addition to) the
-- routine truncate refresh_all_caches() already does every deploy.
-- ============================================================

alter table public.team_analytics_cache
  add column if not exists competition_code text,
  add column if not exists season_start_year integer;

alter table public.team_analytics_cache
  drop constraint if exists team_analytics_cache_pkey;

truncate table public.team_analytics_cache;

alter table public.team_analytics_cache
  alter column competition_code set not null,
  alter column season_start_year set not null,
  add primary key (lens_team_id, competition_code, season_start_year);
