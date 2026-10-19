-- 0145: make the pipeline's "where do I resume?" lookup an index read.
--
-- run_pipeline.get_ws_events_cutoff() asks for the most recently scraped
-- event that has a player. With no index on scraped_at, Postgres scanned and
-- sorted the whole event table (~760k rows, 180 MB) to return one row. On
-- 2026-10-18 that took 9.1 s against PostgREST's 8 s limit, was killed, and
-- the Premier League run silently fell back to a full-season scrape. LaLiga
-- got through two hours later, so it was right on the edge and would have
-- failed every night as the table grew.
--
-- The query is now filtered by league and season as well (it used to return
-- whichever league was scraped last, so a LaLiga run could set the Premier
-- League's resume point). This index matches that query exactly: equality on
-- the two leading columns, then the newest scraped_at first. Partial on
-- player_id_ws, because the lookup ignores the placeholder rows written for
-- fixtures that have not been played.
--
-- Built without CONCURRENTLY because migrations run inside a transaction. It
-- blocks writes to this table for the few seconds it takes, so it was applied
-- outside the scrape windows (the league pipelines run in the evening, UTC).

create index if not exists rwep_resume_cutoff_idx
  on public.raw_whoscored_events_players (competition_code, season_start_year, scraped_at desc)
  where player_id_ws is not null;
