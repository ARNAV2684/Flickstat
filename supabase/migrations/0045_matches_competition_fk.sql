-- Sprint 0 / 2 of N — point `matches` at the competition dimension.
--
-- `matches` already carries `competition` and `season` as free text
-- ('Premier League' / '2025'), which is how one league got away with it.
-- With six competitions and two seasons live at once, text matching stops
-- being safe: it can't express "Arsenal's Champions League fixture" without
-- string comparisons scattered through every query, and it can't be
-- foreign-keyed.
--
-- Both new columns are deliberately LEFT NULLABLE. The Python match
-- resolver still writes only the text columns; making these NOT NULL now
-- would break the next pipeline run. They become NOT NULL in a later
-- migration, once the resolver populates them.
--
-- The text columns are NOT dropped. Existing RPCs read them, so they stay
-- authoritative until every consumer has moved across.

alter table public.matches
  add column if not exists competition_id uuid references public.competitions(competition_id),
  add column if not exists season_id      uuid references public.seasons(season_id);

-- Backfill from the existing text columns. `matches.season` holds the
-- starting calendar year as text ('2025'), which is exactly
-- `seasons.start_year`, so the join is exact rather than fuzzy.
update public.matches m
set competition_id = c.competition_id,
    season_id      = s.season_id
from public.competitions c
join public.seasons s on s.competition_id = c.competition_id
where m.competition = c.name
  and m.season = s.start_year::text
  and (m.competition_id is null or m.season_id is null);

-- Primary access pattern: "this competition-season's matches, by date".
create index if not exists matches_competition_season_date_idx
  on public.matches (competition_id, season_id, match_date desc);

comment on column public.matches.competition_id is
  'FK to competitions. Nullable until the match resolver writes it; the legacy `competition` text column remains authoritative meanwhile.';
comment on column public.matches.season_id is
  'FK to seasons. Nullable until the match resolver writes it; the legacy `season` text column remains authoritative meanwhile.';
