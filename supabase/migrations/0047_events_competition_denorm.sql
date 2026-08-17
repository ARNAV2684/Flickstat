-- Sprint 0 / 4 of N — denormalize competition + season onto the event table.
--
-- `raw_whoscored_events_players` is the hot table behind nearly every
-- visualization: heatmaps, pass networks, shot maps, pressing zones, PPDA,
-- the scatter tool. It holds 576,430 rows for ONE league-season today.
-- Five leagues plus the Champions League across a full season lands around
-- 2.6M+ rows, growing every matchday.
--
-- It has no competition or season column. Filtering "Bundesliga events"
-- currently means events -> match_external_ids -> matches -> competitions:
-- a three-table join on the largest table in the database, on the hot path
-- for every chart on the site.
--
-- So: denormalize. Text code + start year rather than uuids — smaller on a
-- multi-million-row table, and it keeps RPC predicates readable
-- (competition_code = 'EPL' instead of a join or a hardcoded uuid).
--
-- Deliberately NO foreign key on competition_code here, unlike the profile
-- tables in 0046. This table is bulk-inserted by the scraper in large
-- batches, and a per-row FK check is real overhead. The profile tables are
-- written in the same pipeline run and DO carry the FK, so a typo'd league
-- code in the scraper config still fails fast there.
--
-- Backfill verified beforehand: all 576,430 existing rows resolve through
-- the whoscored match bridge with zero orphans.

alter table public.raw_whoscored_events_players
  add column if not exists competition_code  text,
  add column if not exists season_start_year smallint;

update public.raw_whoscored_events_players e
set competition_code  = c.code,
    season_start_year = s.start_year
from public.match_external_ids x
join public.matches m     on m.lens_match_id = x.lens_match_id
join public.competitions c on c.competition_id = m.competition_id
join public.seasons s      on s.season_id = m.season_id
where x.provider = 'whoscored'
  and x.external_id = e.match_id_ws
  and e.competition_code is null;

-- The dominant access pattern is "this competition-season's events for a
-- given player/team", so lead with the competition-season partition.
create index if not exists rwep_competition_season_idx
  on public.raw_whoscored_events_players (competition_code, season_start_year);

create index if not exists rwep_comp_season_player_idx
  on public.raw_whoscored_events_players (competition_code, season_start_year, player_id_ws);

create index if not exists rwep_comp_season_team_idx
  on public.raw_whoscored_events_players (competition_code, season_start_year, team_name_ws);

comment on column public.raw_whoscored_events_players.competition_code is
  'Denormalized from the match bridge. Avoids a 3-table join against a multi-million-row table on every visualization query. No FK by design — see migration comment.';
