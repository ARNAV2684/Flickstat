-- 0133: record who received each pass.
--
-- WhoScored stores the passer, where the pass started and where it ended, and
-- nothing about who got it. The receiver has to be inferred from the next
-- on-ball event, which needs a window over the whole match in event order.
--
-- That window runs ONCE, in the scraper, in memory, before the upsert
-- (`annotate_pass_receivers` in backend/scrapers/whoscored_events.py). It
-- deliberately does NOT run at query time: a window function on the hot path
-- of every pass map is exactly the kind of per-request work that had builds
-- timing out in September. This column is where that one-time answer lands.
--
-- Nullable on purpose, and null for three distinct reasons that all mean "no
-- receiver": the event is not a pass, the pass was unsuccessful (nobody on
-- this team received it), or the match predates the backfill. Readers must
-- treat null as unknown rather than as a missing teammate.
--
-- No index. Every consumer already filters by
-- (competition_code, season_start_year, player_id_ws), which
-- `rwep_comp_season_player_idx` covers, and then reads this column off the
-- rows it has. An index here would be write cost for no read benefit.
alter table public.raw_whoscored_events_players
  add column if not exists receiver_player_id_ws text;

comment on column public.raw_whoscored_events_players.receiver_player_id_ws is
  'WhoScored id of the player who received this pass. Inferred at ingest from the next on-ball event (duels skipped, same team, not the passer). Null for non-passes, unsuccessful passes, and matches ingested before migration 0133. Measured 98.2% (EPL) / 98.9% (LALIGA) against key-pass ground truth.';
