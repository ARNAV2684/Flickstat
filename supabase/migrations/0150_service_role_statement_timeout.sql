-- 0150: give the backend's service_role its own statement timeout.
--
-- service_role had no timeout of its own, so requests through PostgREST
-- inherited the 8 s set on the authenticator connection role. The pipeline's
-- database cache refresh ran into it:
--
--   mv_player_radar alone took 8.68 s on a quiet database on 2026-11-04. It
--   counts every row of raw_whoscored_events_players (851k and growing), so
--   no index helps and it slows down as the season goes on. Good runs took
--   6-7 s for this step; LaLiga on 2026-10-26 hit 9 s and failed with 57014
--   after a complete scrape, leaving percentiles and Grades stale.
--
-- Splitting the refresh further cannot help, since nearly all the time is in
-- this one view. The limit has to move, and only for this role: anon and
-- authenticated keep their 8 s, so the public site is exactly as protected as
-- before. 60 s leaves room for the table to grow several times over and still
-- stops a runaway query.
--
-- PostgREST reads role settings when it loads its config, hence the NOTIFY.
-- To undo: alter role service_role reset statement_timeout, then the same NOTIFY.

alter role service_role set statement_timeout = '60s';

notify pgrst, 'reload config';
