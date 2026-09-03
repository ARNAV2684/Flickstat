-- Fantasy Premier League — raw layer + change history.
--
-- First FPL tables on the platform. Feeds the injury record and price-change
-- history; identity is bridged onto canonical `players` by the resolver via
-- player_external_ids(provider='fpl'), so nothing here carries a lens id.
--
--
-- THE ONE DECISION TO GET RIGHT: KEY ON `code`, NEVER ON `id`.
--
-- FPL exposes two identifiers per player. `id` is REASSIGNED EVERY SEASON --
-- it runs 1..~650 densely and is grouped by club (Raya id=1 and Saka id=12 are
-- both Arsenal), so it renumbers as squads change. `code` is the stable Opta
-- person id, and matches `opta_code` with the leading 'p' stripped.
--
-- Every table here is therefore keyed on the code, with the season-scoped id
-- kept only as an ordinary column. Keying on `id` would appear to work
-- perfectly all season and then silently re-point every mapping at a different
-- player at the rollover -- a failure that would look like a resolver bug
-- months after the actual mistake. Teams have the same split: `code` is stable
-- (Arsenal = 3), `id` is 1..20 per season.
--
--
-- WHY A raw_json COLUMN. bootstrap-static ships 109 fields per player and adds
-- more most seasons (`defensive_contribution` is new this year). The columns
-- below are the ones we read; raw_json keeps the rest so a question we haven't
-- asked yet never needs a backfill we can't do. Same reasoning as
-- season_stats_ws on the WhoScored profiles table.
--
--
-- WHY CHANGE TABLES RATHER THAN DAILY SNAPSHOTS. bootstrap-static is a
-- snapshot of NOW: it says what a player costs today, not what he cost last
-- week. "When did he drop to 9.4" and "when was he flagged" are only
-- answerable if we record the transitions ourselves. Appending a row only when
-- a value actually moves costs a few hundred rows a week rather than ~650 a
-- day, and answers those questions exactly.
--
-- RLS: enabled with NO policies, matching the club raw layer
-- (raw_understat_player_profiles, raw_whoscored_events_players,
-- raw_transfermarkt_players). Service-role writes and reads; nothing is
-- exposed to anon or authenticated. When the frontend needs this data it goes
-- through a SECURITY DEFINER get_fpl_* RPC, the way every other club-flow read
-- already does. This is deliberately NOT the wc_ raw-table treatment, which is
-- anon-readable because that prototype reads tables directly.
--
-- No foreign keys, per the raw-layer convention.


-- ─── Players ────────────────────────────────────────────────────────────────
create table if not exists public.raw_fpl_elements (
  fpl_code                              bigint primary key,
  fpl_element_id                        integer not null,   -- season-scoped
  web_name                              text,
  first_name                            text,
  second_name                           text,
  known_name                            text,
  birth_date                            date,               -- resolver anchor
  fpl_team_code                         integer,            -- stable
  fpl_team_id                           integer,            -- season-scoped
  element_type                          integer,            -- 1 GK 2 DEF 3 MID 4 FWD

  -- price
  now_cost                              integer,
  cost_change_event                     integer,
  cost_change_start                     integer,

  -- availability
  status                                text,               -- a d i s u n
  news                                  text,
  news_added                            timestamptz,
  chance_of_playing_this_round          integer,
  chance_of_playing_next_round          integer,

  -- ownership / form
  selected_by_percent                   numeric,
  transfers_in_event                    integer,
  transfers_out_event                   integer,
  form                                  numeric,
  total_points                          integer,
  event_points                          integer,
  points_per_game                       numeric,

  -- performance
  minutes                               integer,
  starts                                integer,
  goals_scored                          integer,
  assists                               integer,
  expected_goals                        numeric,
  expected_assists                      numeric,
  expected_goal_involvements            numeric,
  defensive_contribution                integer,

  -- set-piece duty: 1 = first choice. Null for most players.
  penalties_order                       integer,
  direct_freekicks_order                integer,
  corners_and_indirect_freekicks_order  integer,

  raw_json                              jsonb not null,
  scraped_at                            timestamptz not null default now()
);

create index if not exists idx_fpl_elements_element_id on public.raw_fpl_elements(fpl_element_id);
create index if not exists idx_fpl_elements_team_code  on public.raw_fpl_elements(fpl_team_code);
create index if not exists idx_fpl_elements_status     on public.raw_fpl_elements(status);
-- The resolver's primary anchor.
create index if not exists idx_fpl_elements_birth_date on public.raw_fpl_elements(birth_date);


-- ─── Clubs ──────────────────────────────────────────────────────────────────
create table if not exists public.raw_fpl_teams (
  fpl_team_code           integer primary key,
  fpl_team_id             integer not null,   -- season-scoped
  name                    text,
  short_name              text,
  pulse_id                integer,
  strength                integer,
  strength_overall_home   integer,
  strength_overall_away   integer,
  strength_attack_home    integer,
  strength_attack_away    integer,
  strength_defence_home   integer,
  strength_defence_away   integer,
  raw_json                jsonb not null,
  scraped_at              timestamptz not null default now()
);


-- ─── Gameweeks ──────────────────────────────────────────────────────────────
-- deadline_time is the field that makes price/injury timing legible: a change
-- matters relative to the deadline it lands before.
create table if not exists public.raw_fpl_events (
  event_id             integer primary key,
  name                 text,
  deadline_time        timestamptz,
  finished             boolean,
  data_checked         boolean,
  is_current           boolean,
  is_next              boolean,
  is_previous          boolean,
  average_entry_score  integer,
  highest_score        integer,
  raw_json             jsonb not null,
  scraped_at           timestamptz not null default now()
);


-- ─── Fixtures ───────────────────────────────────────────────────────────────
-- Carries FPL's own difficulty ratings, which are the input to any
-- fixture-run analysis later. Team references are stored BOTH ways: the
-- season-scoped id exactly as served, and the stable code resolved at load
-- time, so a stored fixture still identifies its clubs after a rollover.
create table if not exists public.raw_fpl_fixtures (
  fixture_id         integer primary key,
  event_id           integer,
  team_h_id          integer,
  team_a_id          integer,
  team_h_code        integer,
  team_a_code        integer,
  team_h_difficulty  integer,
  team_a_difficulty  integer,
  team_h_score       integer,
  team_a_score       integer,
  kickoff_time       timestamptz,
  finished           boolean,
  raw_json           jsonb not null,
  scraped_at         timestamptz not null default now()
);

create index if not exists idx_fpl_fixtures_event on public.raw_fpl_fixtures(event_id);


-- ─── Price history (append-only) ────────────────────────────────────────────
-- One row per observed move. `event_id` records which gameweek was current
-- when it happened, so "he rose twice before GW7" is a single query.
create table if not exists public.fpl_price_changes (
  id          bigint generated always as identity primary key,
  fpl_code    bigint not null,
  changed_at  timestamptz not null default now(),
  old_cost    integer not null,
  new_cost    integer not null,
  delta       integer generated always as (new_cost - old_cost) stored,
  event_id    integer
);

create index if not exists idx_fpl_price_changes_code on public.fpl_price_changes(fpl_code, changed_at desc);
create index if not exists idx_fpl_price_changes_at   on public.fpl_price_changes(changed_at desc);


-- ─── Availability history (append-only) ─────────────────────────────────────
-- The injury record. Both status AND news text are tracked: a player can stay
-- 'd' while the news moves from "Knock - 75% chance of playing" to "Expected
-- back 12 Oct", and that second transition is the informative one.
create table if not exists public.fpl_status_changes (
  id                            bigint generated always as identity primary key,
  fpl_code                      bigint not null,
  changed_at                    timestamptz not null default now(),
  old_status                    text,
  new_status                    text,
  old_news                      text,
  new_news                      text,
  chance_of_playing_next_round  integer,
  news_added                    timestamptz,
  event_id                      integer
);

create index if not exists idx_fpl_status_changes_code on public.fpl_status_changes(fpl_code, changed_at desc);
create index if not exists idx_fpl_status_changes_at   on public.fpl_status_changes(changed_at desc);


-- ─── RLS ────────────────────────────────────────────────────────────────────
-- Enabled with no policies: service-role only, matching the club raw layer.
alter table public.raw_fpl_elements   enable row level security;
alter table public.raw_fpl_teams      enable row level security;
alter table public.raw_fpl_events     enable row level security;
alter table public.raw_fpl_fixtures   enable row level security;
alter table public.fpl_price_changes  enable row level security;
alter table public.fpl_status_changes enable row level security;
