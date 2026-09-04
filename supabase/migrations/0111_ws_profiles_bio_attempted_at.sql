-- Distinguish "we opened his profile and there was no bio" from "we never got
-- in".
--
-- PR #208 made the resume check treat a row with a null dob_ws as not-done,
-- which is what recovered the four clubs whose profile visits had all failed
-- (Chelsea, Fulham, Barcelona, Osasuna — 74 players with rows but no bio).
--
-- But that fix was only half right, and its own code comment claimed
-- otherwise. Roughly 100 fringe players genuinely have no bio on WhoScored at
-- all. Their rows are also dob-null, so every future run re-visited them, got
-- nothing, and re-visited them again the next night — forever, about ten
-- minutes of wasted scrape per run.
--
-- bio_attempted_at closes the gap. It is written ONLY when the profile page
-- actually loaded and parsed: _scrape_player_profile() returns None on a
-- Cloudflare block or an exception, before the stamp, so a blocked player
-- keeps a null and is retried. That is the whole distinction — "asked and got
-- no answer" versus "never managed to ask" — and it is the difference between
-- four clubs staying permanently bio-less and a hundred players being
-- pointlessly re-scraped every night.
--
-- Resume logic after this migration:
--   done  =  dob_ws IS NOT NULL  OR  bio_attempted_at IS NOT NULL
alter table public.raw_whoscored_player_profiles
  add column if not exists bio_attempted_at timestamptz;

comment on column public.raw_whoscored_player_profiles.bio_attempted_at is
  'Set when the profile page loaded and was parsed, whether or not bio fields '
  'were present. Null means never successfully visited -- the resume check '
  'retries those. Do not set it on a blocked or failed visit.';

-- Partial index: the only question ever asked of this column is "which rows
-- have never been attempted", so indexing just those keeps it tiny.
create index if not exists idx_ws_profiles_bio_attempted
  on public.raw_whoscored_player_profiles(bio_attempted_at)
  where bio_attempted_at is null;
