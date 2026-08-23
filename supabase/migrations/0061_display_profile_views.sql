-- Season-scoped reads of the raw player-profile tables.
--
-- Migration 0046 re-keyed both profile tables by (player, season,
-- competition) — correctly, so a player can have a row per season. Sixteen
-- reader functions were never updated: they still join on player id alone.
--
--   JOIN raw_understat_player_profiles us ON us.player_id_us = pei.external_id
--
-- Today that returns one row because the table holds one season. On the
-- first 2026/27 scrape it returns two for every returning player, and the
-- join fans out: players listed twice in the golden boot, squads duplicated,
-- player pages returning two records, team analytics double-counting every
-- aggregate.
--
-- That is not a multi-league problem. It fires on the first 2026/27 scrape
-- of the Premier League by itself.
--
-- These views resolve to the same display season the rest of the product
-- uses (display_season_id, 0056), so swapping a table reference for a view
-- reference is a one-line change per function — no signature changes, no
-- frontend changes, and no defaulted-argument overloads to trip over.

create or replace view public.v_display_us_profiles as
with ds as (
  select c.code as competition_code, s.start_year
  from public.competitions c
  join public.seasons s on s.season_id = public.display_season_id(c.competition_id)
)
select p.*
from public.raw_understat_player_profiles p
join ds
  on ds.competition_code = p.competition_code
 and ds.start_year       = p.season_start_year;

create or replace view public.v_display_ws_profiles as
with ds as (
  select c.code as competition_code, s.start_year
  from public.competitions c
  join public.seasons s on s.season_id = public.display_season_id(c.competition_id)
)
select p.*
from public.raw_whoscored_player_profiles p
join ds
  on ds.competition_code = p.competition_code
 and ds.start_year       = p.season_start_year;

comment on view public.v_display_us_profiles is
  'raw_understat_player_profiles narrowed to each competition''s display season. Readers must use this, not the table: joining the table on player id alone fans out once a player has more than one season.';
comment on view public.v_display_ws_profiles is
  'raw_whoscored_player_profiles narrowed to each competition''s display season. Same reason as v_display_us_profiles.';

grant select on public.v_display_us_profiles to anon, authenticated;
grant select on public.v_display_ws_profiles to anon, authenticated;
