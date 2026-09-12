-- Index raw_whoscored_events_players on (competition_code, season_start_year, event_type).
--
-- Dozens of RPCs filter this table by competition + season + event type
-- ("every successful TakeOn in EPL 2025/26"). The existing
-- (competition_code, season_start_year) index matches roughly HALF the table
-- per season, so the planner rightly ignored it and did a parallel seq scan
-- over all ~680k rows (292 MB) instead.
--
-- Since pg_stat_statements was last reset (8 June 2026) this table had taken
-- 3,074 seq scans reading 1.73 BILLION tuples, the largest single source of
-- read work in the database.
--
-- Measured on get_season_player_scatter's dribble_counts CTE (EPL 2025/26,
-- a full season, 5,161 matching rows):
--
--     before   Parallel Seq Scan            5,264 ms
--     after    Index Scan (this index)         36 ms
--
-- That CTE alone was why get_season_player_scatter averaged 5.3 s a call
-- (max 50 s) across the whole of last season.
--
-- Leading with the existing index's two columns means this also serves
-- (competition_code, season_start_year) lookups, so
-- rwep_competition_season_idx is now redundant. It is left in place here on
-- purpose: dropping an index is a separate, reversible-only-by-rebuild
-- decision, and should be made after watching this one in production.

create index if not exists rwep_comp_season_type_idx
  on public.raw_whoscored_events_players (competition_code, season_start_year, event_type);
