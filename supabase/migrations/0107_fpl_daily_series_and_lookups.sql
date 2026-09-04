-- FPL foundation, part 2: the daily time series + the reference data 0106 left out.
--
--
-- WHY THIS EXISTS: raw_fpl_elements IS LATEST-STATE ONLY.
--
-- One row per player, overwritten every run. Today's ownership, price and news
-- are in it; yesterday's are gone. 0106 covered that for the two things that
-- move in DISCRETE STEPS -- price (fpl_price_changes) and availability
-- (fpl_status_changes) -- because those genuinely are events you can list:
-- "he dropped to 9.4 on the 3rd".
--
-- Ownership is not that shape. selected_by_percent drifts continuously for
-- essentially every player every day (493 of 652 are non-zero owned right
-- now), so a change table for it would write ~650 rows daily -- a snapshot
-- wearing a change-table costume, with none of a snapshot's convenience.
-- Continuous quantities want a time series; discrete transitions want an
-- event log. This migration adds the former alongside 0106's latter.
--
-- Without it, "Haaland's ownership fell from 60% to 45% over three weeks" is
-- unanswerable forever, because the numbers were overwritten as they arrived.
-- 189k rows and ~14 MB per season is not a reason to lose that.


-- ─── Per-player daily series ────────────────────────────────────────────────
-- The volatile numbers, once a day. Deliberately NOT all 109 fields: this is
-- the set whose HISTORY is interesting. Everything else stays recoverable from
-- raw_fpl_elements.raw_json at its latest value.
--
-- status and chance_of_playing are duplicated here from fpl_status_changes on
-- purpose. The change table answers "when did it change"; this answers "what
-- was he on the 12th" without walking an event log backwards from now.
create table if not exists public.fpl_player_daily (
  fpl_code                      bigint not null,
  snapshot_date                 date   not null,

  now_cost                      integer,
  selected_by_percent           numeric,
  transfers_in_event            integer,
  transfers_out_event           integer,
  transfers_in                  integer,
  transfers_out                 integer,

  total_points                  integer,
  event_points                  integer,
  form                          numeric,
  points_per_game               numeric,
  minutes                       integer,

  status                        text,
  chance_of_playing_next_round  integer,

  event_id                      integer,
  scraped_at                    timestamptz not null default now(),

  primary key (fpl_code, snapshot_date)
);

-- The PK is (code, date), so a second run on the same day overwrites rather
-- than duplicating -- the same idempotency property the change tables have.
create index if not exists idx_fpl_player_daily_date on public.fpl_player_daily(snapshot_date desc);
create index if not exists idx_fpl_player_daily_code on public.fpl_player_daily(fpl_code, snapshot_date desc);


-- ─── Game-wide daily state ──────────────────────────────────────────────────
-- total_players is the DENOMINATOR for effective ownership, and it moves every
-- day (10.37M today). A percentage without the population it was taken over
-- cannot be compared across weeks, so this is stored per day like the rest.
--
-- game_settings / game_config / element_stats are league-admin config and
-- label lists -- no columns earn their keep, but they are kept whole in
-- raw_json so nothing from bootstrap-static is discarded.
create table if not exists public.fpl_game_daily (
  snapshot_date  date primary key,
  total_players  integer,
  current_event  integer,
  next_event     integer,
  raw_json       jsonb not null,
  scraped_at     timestamptz not null default now()
);


-- ─── Position lookup ────────────────────────────────────────────────────────
-- raw_fpl_elements.element_type is a bare 1-4. Storing the integer without
-- what it MEANS left the mapping living only in a code comment; this makes it
-- data. Also carries squad limits and the per-position scoring names.
create table if not exists public.raw_fpl_element_types (
  element_type          integer primary key,   -- 1 GK, 2 DEF, 3 MID, 4 FWD
  singular_name         text,
  singular_name_short   text,                  -- GKP DEF MID FWD
  plural_name           text,
  plural_name_short     text,
  squad_select          integer,               -- how many in a 15-man squad
  squad_min_play        integer,
  squad_max_play        integer,
  raw_json              jsonb not null,
  scraped_at            timestamptz not null default now()
);


-- ─── Chips ──────────────────────────────────────────────────────────────────
-- Wildcard / Free Hit / Bench Boost / Triple Captain, with their windows.
-- Two of each per season (one per half), so `name` is not unique -- keyed on
-- FPL's own chip id.
create table if not exists public.raw_fpl_chips (
  chip_id       integer primary key,
  name          text,
  number        integer,
  start_event   integer,
  stop_event    integer,
  chip_type     text,
  raw_json      jsonb not null,
  scraped_at    timestamptz not null default now()
);


-- ─── Phases ─────────────────────────────────────────────────────────────────
-- Monthly ranking windows ("Overall", "August", ...). Needed to say what a
-- player's form meant relative to the month it happened in.
create table if not exists public.raw_fpl_phases (
  phase_id      integer primary key,
  name          text,
  start_event   integer,
  stop_event    integer,
  raw_json      jsonb not null,
  scraped_at    timestamptz not null default now()
);


-- ─── RLS ────────────────────────────────────────────────────────────────────
-- Enabled with no policies: service-role only, matching 0106 and the club raw
-- layer. Frontend reads will come through SECURITY DEFINER RPCs.
alter table public.fpl_player_daily      enable row level security;
alter table public.fpl_game_daily        enable row level security;
alter table public.raw_fpl_element_types enable row level security;
alter table public.raw_fpl_chips         enable row level security;
alter table public.raw_fpl_phases        enable row level security;
