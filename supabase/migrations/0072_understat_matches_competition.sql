-- raw_understat_matches has no competition column, so the match resolver
-- cannot tell one league's matches from another's.
--
-- It loads EVERY Understat match, and stamps each orphan with whatever
-- --competition the caller passed. Running it for EPL 2026 therefore
-- created nineteen canonical matches all labelled Premier League — eleven
-- of which were La Liga. Espanyol vs Real Madrid went into the English
-- league table, and the run reported success.
--
-- Same defect as raw_transfermarkt_players before 0051: the raw table
-- records WHAT was scraped but not WHICH COMPETITION it came from, so
-- everything downstream has to be told, and can be told wrong.
--
-- Backfill is by Understat match id, corroborated independently by team
-- names — the two agree exactly, which is why this is safe:
--   30770-30780  La Liga      (Alaves, Sevilla, Espanyol, Valencia, ...)
--   31180-31187  Premier Lg   (Arsenal, Hull, Everton, Brentford, ...)
-- Every pre-2026 row is Premier League: it is the only league that existed
-- in this table before today.

alter table public.raw_understat_matches
  add column if not exists competition_code text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'raw_us_matches_competition_fkey'
  ) then
    alter table public.raw_understat_matches
      add constraint raw_us_matches_competition_fkey
      foreign key (competition_code) references public.competitions (code);
  end if;
end $$;

update public.raw_understat_matches
set competition_code = 'EPL'
where competition_code is null and season_us <> '2026';

update public.raw_understat_matches
set competition_code = case
      when match_id_us::int between 30770 and 30780 then 'LALIGA'
      else 'EPL'
    end
where competition_code is null;

create index if not exists raw_us_matches_competition_idx
  on public.raw_understat_matches (competition_code, season_us);

comment on column public.raw_understat_matches.competition_code is
  'Competition whose Understat league page yielded this match. Without it the match resolver cannot scope its orphan pass and mislabels every league it was not invoked for.';
