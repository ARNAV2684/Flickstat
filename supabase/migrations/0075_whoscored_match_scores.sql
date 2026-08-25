-- Record WhoScored's own full-time score on the raw match row.
--
-- A match's score had exactly ONE source, and it was not the master
-- provider: match_resolver filled it from Understat only. WhoScored gives
-- us 1,400+ events per match within minutes of full time; Understat lands
-- hours later. Between those two points a finished match rendered as
-- upcoming.
--
-- That is not theoretical. On 2026-08-24 three matches — Newcastle vs
-- Liverpool, Atletico vs Villarreal, Getafe vs Racing Santander — sat with
-- complete event data and no score, and would have shown as fixtures.
--
-- WHY NOT COUNT is_goal EVENTS
--
-- Because it is wrong twice over, and both were measured against the 23
-- results already in the database:
--
--   Own goals. WhoScored attributes a goal event to the team of the player
--   who touched the ball, so Lindelof's own goal in Brighton 4-0 Aston
--   Villa is stored under Aston Villa with is_goal = true. Counting by team
--   derives 3-1. The OwnGoal marker lives in the event qualifiers, which
--   the raw table does not keep.
--
--   Team naming. WhoScored disagrees with ITSELF across its own two
--   feeds: events say "Man City", "Atletico", "Deportivo" where the
--   schedule says "Manchester City", "Atletico Madrid", "Deportivo de A
--   Coruna". Joining goals to sides by name silently dropped them.
--
-- Counting reproduced only 17 of 22 known results. So the score is taken
-- from where WhoScored states it outright — home.scores.fulltime in the
-- match payload, reachable through soccerdata's output_fmt='raw' — rather
-- than reconstructed from parts.
--
-- Nullable and unbackfilled by design: existing rows keep null until step 3
-- runs again, and the resolver falls back to Understat for anything null,
-- so nothing regresses in the meantime.

alter table public.raw_whoscored_matches
  add column if not exists home_score_ws smallint,
  add column if not exists away_score_ws smallint;

comment on column public.raw_whoscored_matches.home_score_ws is
  'Full-time home score straight from WhoScored''s match payload (home.scores.fulltime). The master provider''s own score, available within minutes of full time, so results no longer wait on Understat.';

comment on column public.raw_whoscored_matches.away_score_ws is
  'Full-time away score from WhoScored''s match payload (away.scores.fulltime).';
