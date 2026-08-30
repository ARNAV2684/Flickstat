-- Keep the kickoff time we have always been throwing away.
--
-- Fixture cards show a date and no time. The reason is not that the time is
-- unavailable -- it is that three separate layers each store a DATE.
--
-- WHERE IT WAS LOST
--
-- WhoScored's schedule feed carries a kickoff for every match, played or not:
--
--   "startTime": "2026-01-01T17:30:00"
--
-- soccerdata parses that into a tz-aware UTC timestamp for us --
-- read_schedule()["date"] is datetime64[ns, UTC] -- so by the time our scraper
-- sees it, the hard part is already done. Then whoscored_events.insert_match()
-- writes it into raw_whoscored_matches.match_date, which is DATE, and the time
-- is gone. The resolver copies that date into matches.match_date, also DATE,
-- and the RPCs return date.
--
-- WHY NOT THE UNDERSTAT PATH
--
-- The obvious-looking fix is understat.py:223, which splits a full datetime on
-- the space and keeps the left half. That is a real bug, but fixing it would
-- not put a time on a single fixture card: raw_understat_matches holds 403
-- rows and NONE of them are unplayed. Every one of the 734 upcoming fixtures
-- comes from WhoScored. Understat is a stats feed we join to matches after
-- they are played; WhoScored is where the calendar comes from.
--
-- ON THE TIMEZONE
--
-- WhoScored's raw startTime is Europe/London, not UTC. Checked against a
-- known-UTC source on two matches in two competitions:
--
--   Espanyol v Levante   17:00 UTC   WhoScored said 18:00
--   Arsenal  v Coventry  19:00 UTC   WhoScored said 20:00
--
-- Both exactly +1h, which is BST. Stored raw it would be an hour early all
-- summer and correct all winter -- a bug that looks fine half the year.
-- soccerdata already applies that conversion, so we store what it gives us and
-- do no timezone arithmetic of our own. The column is timestamptz precisely so
-- there is one true instant and the viewer's browser does the localising.
--
-- NAMING
--
-- kickoff_utc, matching wc_matches.kickoff_utc, which is already timestamptz.
-- The World Cup side solved this months ago; this is the club side catching up
-- rather than inventing a second name for the same thing.
--
-- match_date STAYS
--
-- It is not redundant and it is not derivable in the viewer's timezone without
-- a round trip: "which matchday is this" is a competition-local question, and
-- every existing query, index and RPC filters and groups on it. kickoff_utc is
-- additive. Rows we cannot establish a kickoff for keep a date and a null
-- time, and the UI shows the date alone -- which is exactly today's behaviour,
-- so nothing regresses while the backfill runs.

alter table public.raw_whoscored_matches
  add column if not exists kickoff_utc timestamptz;

alter table public.matches
  add column if not exists kickoff_utc timestamptz;

comment on column public.raw_whoscored_matches.kickoff_utc is
  'Kickoff instant from WhoScored''s schedule feed, already converted from Europe/London to UTC by soccerdata (read_schedule()["date"]). Null for rows scraped before this column existed and not yet backfilled.';

comment on column public.matches.kickoff_utc is
  'Kickoff instant, propagated from raw_whoscored_matches by the match resolver. Null when no WhoScored schedule row supplied one. match_date remains the competition-local matchday and is what queries filter on; this is the exact instant, for display in the viewer''s own timezone.';

-- Fixture lists read "upcoming, soonest first" and results read "recent,
-- newest first". Both already order by match_date; ordering inside a day now
-- has a real answer, so give the planner the composite rather than making it
-- sort a day's fixtures every time.
create index if not exists idx_matches_kickoff_utc
  on public.matches (kickoff_utc)
  where kickoff_utc is not null;
