-- Keep WhoScored's OwnGoal qualifier instead of discarding it.
--
-- WhoScored files a goal event under the team of the player who put the
-- ball in, which for an own goal is the team that CONCEDED. Brighton 4-0
-- Aston Villa is stored as four goal events, one of them tagged Aston
-- Villa: Lindelof's own goal in the 7th minute, indistinguishable in the
-- stored columns from a goal he scored at the right end.
--
-- The qualifier that separates them was already being parsed — the scraper
-- reads the same list to detect KeyPass — and then dropped.
--
-- This does NOT change any score. Scores come from WhoScored's own
-- full-time total (0075), which already accounts for own goals. It matters
-- for anything built from the events: match-page scorers, player goal
-- tallies, shot maps drawn from WhoScored rather than Understat. Nothing
-- club-side reads those events today, which is exactly why this is worth
-- fixing now rather than after something depends on it being wrong.
--
-- Shipped alongside 0075 deliberately: backfilling either one needs step 3
-- re-run over the cached events, and doing them together means one pass
-- instead of two.
--
-- NOT NULL DEFAULT FALSE is right for the backfill. Every existing row is
-- false, and false is correct for all of them except the few own goals —
-- which the re-run then corrects. A nullable column would instead claim we
-- do not know, for 596,000 rows where we do.

alter table public.raw_whoscored_events_players
  add column if not exists is_own_goal boolean not null default false;

comment on column public.raw_whoscored_events_players.is_own_goal is
  'True when WhoScored''s OwnGoal qualifier is present. The goal event is filed under the team of the player who put it in — the team that CONCEDED — so without this flag the rows say Lindelof scored for Aston Villa in Brighton 4-0 Aston Villa. Defaults false; rows scraped before this column existed are all false, which is correct for every goal except the handful of own goals among them.';

-- Partial index: own goals are a few per hundred matches, so the index
-- stays tiny while "which goals in this match were own goals" stays cheap.
create index if not exists raw_ws_events_own_goal_idx
  on public.raw_whoscored_events_players (match_id_ws)
  where is_own_goal;
