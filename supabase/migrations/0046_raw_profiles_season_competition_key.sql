-- Sprint 0 / 3 of N — make the season-aggregated profile tables
-- multi-season and multi-competition safe.
--
-- THIS ONE IS BLOCKING. `raw_understat_player_profiles` and
-- `raw_whoscored_player_profiles` hold SEASON-AGGREGATED stats (games,
-- minutes, goals, xG, xGChain...) keyed on the provider's GLOBAL player id
-- and nothing else:
--
--     PRIMARY KEY (player_id_us)
--     PRIMARY KEY (player_id_ws)
--
-- One row per player, forever. Running the 2026/27 scrape against these as
-- they stand would UPSERT straight over 2025/26 — silently destroying the
-- season we've committed to keeping browseable. It also can't represent a
-- player who appears in two covered competitions in the same season (a
-- January move between covered leagues, or a club's league + Champions
-- League records).
--
-- Fix: widen the grain to (player, season, competition).
--
-- Only these two tables need it. The other raw tables key on globally
-- unique provider MATCH or EVENT ids (whoscored_event_id, bsd_event_id,
-- match_id_us), which don't collide across seasons or competitions.
--
-- competition_code is FK'd to competitions(code) on purpose: a typo in the
-- scraper's league config ('LIGUE_1' instead of 'LIGUE1') would otherwise
-- create a phantom partition that looks perfectly healthy. Better to fail
-- the insert.

/* ── Understat ─────────────────────────────────────────────────────────── */
alter table public.raw_understat_player_profiles
  add column if not exists season_start_year smallint,
  add column if not exists competition_code  text;

-- Everything currently in here is Premier League 2025/26.
update public.raw_understat_player_profiles
set season_start_year = coalesce(season_start_year, 2025),
    competition_code  = coalesce(competition_code, 'EPL');

alter table public.raw_understat_player_profiles
  alter column season_start_year set not null,
  alter column competition_code  set not null;

alter table public.raw_understat_player_profiles
  drop constraint if exists raw_understat_player_profiles_competition_code_fkey;
alter table public.raw_understat_player_profiles
  add constraint raw_understat_player_profiles_competition_code_fkey
  foreign key (competition_code) references public.competitions(code);

alter table public.raw_understat_player_profiles
  drop constraint if exists raw_understat_player_profiles_pkey;
alter table public.raw_understat_player_profiles
  add primary key (player_id_us, season_start_year, competition_code);

/* ── WhoScored ─────────────────────────────────────────────────────────── */
alter table public.raw_whoscored_player_profiles
  add column if not exists season_start_year smallint,
  add column if not exists competition_code  text;

update public.raw_whoscored_player_profiles
set season_start_year = coalesce(season_start_year, 2025),
    competition_code  = coalesce(competition_code, 'EPL');

alter table public.raw_whoscored_player_profiles
  alter column season_start_year set not null,
  alter column competition_code  set not null;

alter table public.raw_whoscored_player_profiles
  drop constraint if exists raw_whoscored_player_profiles_competition_code_fkey;
alter table public.raw_whoscored_player_profiles
  add constraint raw_whoscored_player_profiles_competition_code_fkey
  foreign key (competition_code) references public.competitions(code);

alter table public.raw_whoscored_player_profiles
  drop constraint if exists raw_whoscored_player_profiles_pkey;
alter table public.raw_whoscored_player_profiles
  add primary key (player_id_ws, season_start_year, competition_code);

/* ── Lookup paths the resolver + readers will use ──────────────────────── */
create index if not exists rupp_season_comp_idx
  on public.raw_understat_player_profiles (season_start_year, competition_code);
create index if not exists rwpp_season_comp_idx
  on public.raw_whoscored_player_profiles (season_start_year, competition_code);

comment on column public.raw_understat_player_profiles.season_start_year is
  'Starting calendar year of the season these aggregates cover (2025 = 2025/26). Part of the primary key — without it a new season''s scrape overwrites the previous one.';
comment on column public.raw_whoscored_player_profiles.season_start_year is
  'Starting calendar year of the season these aggregates cover (2025 = 2025/26). Part of the primary key — without it a new season''s scrape overwrites the previous one.';
