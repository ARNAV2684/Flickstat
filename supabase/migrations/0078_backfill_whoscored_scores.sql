-- Backfill WhoScored's full-time scores for matches already scraped.
--
-- 0075 added the columns and taught the scraper to fill them, but the first
-- run filled none of them: it read the score via
-- read_events(output_fmt="raw"), which returns only the events array and
-- not the home/away objects the score lives in. The scraper is fixed, but
-- re-running step 3 for both leagues to recover 22 numbers is 70+ minutes
-- of work to re-derive something already sitting in soccerdata's cache.
--
-- So the values are lifted straight from those cached payloads
-- (home.scores.fulltime), which is the same field the fixed scraper now
-- reads. Literal values rather than a query because the source is a local
-- file cache the database cannot see.
--
-- Guarded with "home_score_ws is null" so it cannot overwrite a score a
-- later scrape recorded, and so re-running it is free.
--
-- Four played-looking matches are deliberately absent:
--   1983550  Fulham v Chelsea   kicked off after the payload was cached
--   1993910  Elche v Barcelona  same
--   1993913, 1993914            cached as literal null, unplayed at the time
-- Their scores arrive with the next scrape rather than being guessed here.

with scores(mid, h, a) as (values
  (1983546,3,0),(1983547,2,2),(1983548,2,0),(1983549,2,0),(1983551,2,1),
  (1983552,0,1),(1983553,3,0),(1983554,4,0),(1983555,2,1),
  (1993897,3,0),(1993898,2,0),(1993900,1,1),(1993901,3,0),(1993903,2,2),
  (1993905,2,1),(1993907,1,3),(1993908,2,2),(1993909,1,0),(1993911,1,2),
  (1993912,1,0),(1993915,1,1),(1993916,0,0)
)
update public.raw_whoscored_matches m
set home_score_ws = s.h,
    away_score_ws = s.a
from scores s
where m.whoscored_match_id = s.mid
  and m.home_score_ws is null;
