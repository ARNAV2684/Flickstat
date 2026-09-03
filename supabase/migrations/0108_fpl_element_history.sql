-- FPL foundation, part 3: per-gameweek and past-season history.
--
-- Fed by scrapers/fpl_history.py sweeping element-summary/{id}/ for every
-- player, on its own WEEKLY workflow rather than the nightly one -- ~650
-- requests and ~6.5 minutes, against two requests and 15 seconds for the
-- nightly job, for data that only changes when matches are played.
--
--
-- WHY STARTING THIS LATE COST NOTHING. element-summary is RETROSPECTIVE: it
-- serves the whole season to date on every call. The first sweep still
-- returned 610 gameweek-1 rows that fpl_player_daily could never have had,
-- because that series only began the day it was written. Ownership is the
-- opposite -- overwritten in place and gone if unread that day -- which is
-- exactly why fpl_player_daily had to exist and this did not have to exist
-- yet.
--
--
-- PRIMARY KEY IS (fpl_code, fixture_id), NOT (fpl_code, round).
--
-- A double gameweek gives one player two fixtures inside the same round.
-- Keying on round would silently drop one of them, and the loss would look
-- like a scraping gap rather than a schema mistake -- discovered only in a
-- week when the fixture list happens to double up, long after the decision.
--
--
-- KEYED ON `code`, LIKE EVERYTHING ELSE. The `element` field inside `history`
-- is the SEASON-SCOPED id, so the scraper translates it through
-- raw_fpl_elements on the way in. `history_past` already carries
-- `element_code` and is used directly. See migration 0106 for why the
-- distinction matters.


-- ─── Per-gameweek ───────────────────────────────────────────────────────────
create table if not exists public.raw_fpl_element_history (
  fpl_code                          bigint  not null,
  fixture_id                        integer not null,
  fpl_element_id                    integer,
  round                             integer,
  opponent_team_id                  integer,
  was_home                          boolean,
  kickoff_time                      timestamptz,
  team_h_score                      integer,
  team_a_score                      integer,

  total_points                      integer,
  minutes                           integer,
  starts                            integer,
  goals_scored                      integer,
  assists                           integer,
  clean_sheets                      integer,
  goals_conceded                    integer,
  own_goals                         integer,
  penalties_saved                   integer,
  penalties_missed                  integer,
  yellow_cards                      integer,
  red_cards                         integer,
  saves                             integer,
  bonus                             integer,
  bps                               integer,

  influence                         numeric,
  creativity                        numeric,
  threat                            numeric,
  ict_index                         numeric,
  expected_goals                    numeric,
  expected_assists                  numeric,
  expected_goal_involvements        numeric,
  expected_goals_conceded           numeric,
  defensive_contribution            integer,
  tackles                           integer,
  recoveries                        integer,
  clearances_blocks_interceptions   integer,

  -- Price and OWNERSHIP AS AT THAT GAMEWEEK. `selected` is an actual manager
  -- count, not a percentage, so it needs no denominator to interpret.
  value                             integer,
  selected                          integer,
  transfers_in                      integer,
  transfers_out                     integer,
  transfers_balance                 integer,

  raw_json                          jsonb not null,
  scraped_at                        timestamptz not null default now(),
  primary key (fpl_code, fixture_id)
);

create index if not exists idx_fpl_el_hist_round on public.raw_fpl_element_history(round);
create index if not exists idx_fpl_el_hist_code  on public.raw_fpl_element_history(fpl_code, round);


-- ─── Past seasons ───────────────────────────────────────────────────────────
-- Career totals per season, straight from FPL. Four prior seasons for an
-- established player; nothing at all for a debutant, which is genuine.
create table if not exists public.raw_fpl_element_history_past (
  fpl_code          bigint not null,
  season_name       text   not null,
  start_cost        integer,
  end_cost          integer,
  total_points      integer,
  minutes           integer,
  starts            integer,
  goals_scored      integer,
  assists           integer,
  clean_sheets      integer,
  goals_conceded    integer,
  own_goals         integer,
  penalties_saved   integer,
  penalties_missed  integer,
  yellow_cards      integer,
  red_cards         integer,
  saves             integer,
  bonus             integer,
  bps               integer,
  influence         numeric,
  creativity        numeric,
  threat            numeric,
  ict_index         numeric,
  raw_json          jsonb not null,
  scraped_at        timestamptz not null default now(),
  primary key (fpl_code, season_name)
);


-- ─── RLS ────────────────────────────────────────────────────────────────────
-- Service-role only, matching 0106/0107 and the club raw layer.
alter table public.raw_fpl_element_history      enable row level security;
alter table public.raw_fpl_element_history_past enable row level security;
