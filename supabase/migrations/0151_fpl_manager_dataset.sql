-- FPL manager-gameweek dataset: what managers did each gameweek, and who we
-- track.
--
-- WHAT is stored and why is decided in backend/FPL_MANAGER_DATASET_DESIGN.md
-- (D1-D17). HOW it sits in Postgres -- with the measurements behind each
-- choice -- is backend/FPL_MANAGER_DATASET_DB_DESIGN.md (DB1-DB13). This file
-- implements the latter; the reasoning below is the short form.
--
-- Requires 0150 (season key on the raw tables).
--
--
-- ONE ROW PER MANAGER PER GAMEWEEK, WITH THE SQUAD AS ARRAYS (DB1).
--
-- The obvious layout is one row per PICK: 15 rows per manager-gameweek, ~4M a
-- season. Measured on a local copy at year-1 and year-3 volume, that layout was
-- 7.6x larger (3.3 GB vs 437 MB by year 3), slower on the per-manager read and
-- the per-gameweek export, and 6x slower to write -- because a squad is ONE
-- decision, made at one deadline, always read whole, never edited a pick at a
-- time. So it is one row, with pick_codes[1..15] in slot order (12-15 are the
-- bench, in bench order) and the captain as a slot number.
--
--
-- MANAGER-FIRST PRIMARY KEY + A BRIN FOR THE GAMEWEEK (DB2, DB3).
--
-- The writer goes manager by manager and the one interactive read is "one
-- manager's season", so the PK leads with manager_id. Gameweek-wide reads (the
-- weekly export, "who is missing for GW n") use a BRIN on (season, event): a
-- few kB instead of a ~50 MB B-tree, and exact enough because the weekly run
-- APPENDS one whole gameweek after another, so the heap is already in gameweek
-- order. That is also why the backfill must loop gameweek-outer: all managers'
-- GW1, then all managers' GW2.
--
--
-- WHO IS TRACKED LIVES IN fpl_manager_memberships, NOT ON THE FACTS (DB4).
--
-- A manager can be a linked FlickStat user AND in the top cohort AND in a later
-- season's random draw. Facts are keyed by manager, so they are fetched and
-- stored once; each population is a membership row with its own dates, freeze
-- point and sampling weight. "Selected on outcome" is derived at export time
-- (top/random membership and event < frozen_at_event), never stored on a row,
-- because the same row is clean for one population and biased for another.
--
-- The linked membership carries NO user id. profiles.fpl_manager_id is already
-- the link and is removed with the account (profiles cascades from
-- auth.users). fpl_reconcile_linked_memberships() closes memberships whose
-- profile is gone, so a deleted account leaves nothing here to identify it.
--
--
-- INSERT-ONLY (DB5). Writers use ON CONFLICT DO NOTHING (supabase-py:
-- upsert(..., ignore_duplicates=True)). DO UPDATE writes a new row version even
-- when nothing changed: one weekly re-send of a season's transfers that way
-- left 175,000 dead tuples in a local test, against zero for DO NOTHING.
--
--
-- RLS on, no policies, no foreign keys: the raw-layer convention (0106).
-- Nothing here is read by the frontend.


-- ─── Facts: one row per manager per gameweek ────────────────────────────────
-- Columns are ordered 8-byte, 4-byte, 2-byte, variable, so Postgres does not
-- pad between them. Money is FPL's native tenths of £1m (1012 = £101.2m).
create table if not exists public.fpl_manager_gameweeks (
  manager_id         bigint      not null,   -- FPL entry id (bigint: see 0106_profiles)
  run_id             bigint      not null,   -- fpl_ingest_runs.run_id that wrote it
  scraped_at         timestamptz not null default now(),
  total_points       integer,
  overall_rank       integer,
  gw_rank            integer,
  season_start_year  smallint    not null,
  event              smallint    not null,
  points             smallint,
  points_on_bench    smallint,
  bank               smallint,
  team_value         smallint,
  event_transfers    smallint,
  transfers_cost     smallint,               -- hit points paid
  captain_slot       smallint    not null,   -- 1..15, index into pick_codes
  vice_slot          smallint    not null,
  active_chip        text,                   -- null, or FPL's chip name
  pick_codes         bigint[]    not null,   -- fpl_code per slot; 12-15 = bench order
  multipliers        smallint[]  not null,   -- as FPL served them, slot order
  autosub_in         bigint[],               -- fpl_codes; null when no auto-subs
  autosub_out        bigint[],
  primary key (manager_id, season_start_year, event),
  constraint fpl_mgw_fifteen_picks
    check (cardinality(pick_codes) = 15 and cardinality(multipliers) = 15),
  constraint fpl_mgw_captaincy
    check (captain_slot between 1 and 15
           and vice_slot between 1 and 15
           and captain_slot <> vice_slot)
);

create index if not exists fpl_mgw_gw_brin
  on public.fpl_manager_gameweeks
  using brin (season_start_year, event) with (pages_per_range = 32);


-- ─── Facts: transfers ───────────────────────────────────────────────────────
-- entry/{id}/transfers/ has no transfer id. Two transfers confirmed together
-- share a timestamp but never an incoming player, so (time, code_in) is unique
-- within a manager's season.
create table if not exists public.fpl_manager_transfers (
  manager_id         bigint      not null,
  transfer_time      timestamptz not null,
  code_in            bigint      not null,
  code_out           bigint      not null,
  season_start_year  smallint    not null,
  event              smallint    not null,
  price_in           smallint    not null,   -- tenths of £1m
  price_out          smallint    not null,
  primary key (manager_id, season_start_year, transfer_time, code_in)
);

create index if not exists fpl_mtx_gw_brin
  on public.fpl_manager_transfers
  using brin (season_start_year, event) with (pages_per_range = 32);


-- ─── Slow-changing manager attributes ───────────────────────────────────────
-- No names: entry/{id} serves the manager's first and last name, and none of
-- the models in scope needs them.
create table if not exists public.fpl_manager_seasons (
  manager_id         bigint   not null,
  season_start_year  smallint not null,
  started_event      smallint,               -- late joiners
  primary key (manager_id, season_start_year)
);

-- history.past: one row per finished season. season_name is FPL's "2024/25",
-- matching raw_fpl_element_history_past.
create table if not exists public.fpl_manager_past_seasons (
  manager_id    bigint  not null,
  season_name   text    not null,
  total_points  integer,
  overall_rank  integer,
  primary key (manager_id, season_name)
);


-- ─── Population ─────────────────────────────────────────────────────────────
-- One row per manager, per cohort, per draw. A validity window is
-- (from_season, from_event) inclusive to (to_season, to_event) exclusive; an
-- open window has both `to` columns null.
--
--   linked  drawn_season = the season the link was first seen
--   top     drawn_season = the season of the draw; frozen_at_event set
--   random  as top, plus the rank band it was sampled from and its weight
create table if not exists public.fpl_manager_memberships (
  manager_id       bigint   not null,
  drawn_rank       integer,                  -- overall rank when drawn
  rank_band_lo     integer,                  -- random: stratum sampled from
  rank_band_hi     integer,
  sampling_weight  real,                     -- random: 1 / inclusion probability
  drawn_season     smallint not null,
  from_season      smallint not null,
  from_event       smallint not null,
  to_season        smallint,
  to_event         smallint,
  frozen_at_event  smallint,                 -- earlier rows were selected on outcome
  cohort           text     not null,
  primary key (manager_id, cohort, drawn_season, from_season, from_event),
  constraint fpl_memberships_cohort
    check (cohort in ('linked', 'top', 'random')),
  constraint fpl_memberships_window
    check ((to_season is null) = (to_event is null)),
  constraint fpl_memberships_frozen
    check ((cohort = 'linked') = (frozen_at_event is null))
);

-- One OPEN membership per manager per cohort per draw.
create unique index if not exists fpl_memberships_one_open
  on public.fpl_manager_memberships (manager_id, cohort, drawn_season)
  where to_season is null;


-- Linked users' classic mini-leagues, rank per gameweek (D16). Linked users
-- only, so a few thousand rows a season at most; the PK is the only index.
create table if not exists public.fpl_manager_league_standings (
  manager_id         bigint   not null,
  league_id          integer  not null,
  entry_rank         integer,
  entry_last_rank    integer,
  season_start_year  smallint not null,
  event              smallint not null,
  primary key (manager_id, season_start_year, event, league_id)
);


-- ─── Point-in-time player context, captured just after each deadline ───────
-- What every manager could see when they locked their team. Rebuilding this
-- from fpl_price_changes / fpl_status_changes is wrong for late news: those
-- logs are stamped when the NIGHTLY scrape notices a change, so news posted at
-- 17:00 before an 18:30 deadline is recorded the next morning. One
-- bootstrap-static call per gameweek, ~650 rows.
--
-- element_type is here, not looked up, because positions are reclassified
-- between seasons and raw_fpl_elements only knows the current one.
create table if not exists public.fpl_player_deadline (
  fpl_code                              bigint      not null,
  captured_at                           timestamptz not null default now(),
  news_added                            timestamptz,
  selected_by_percent                   numeric,
  form                                  numeric,
  season_start_year                     smallint    not null,
  event                                 smallint    not null,
  now_cost                              smallint,
  element_type                          smallint,
  chance_of_playing_next_round          smallint,
  penalties_order                       smallint,
  direct_freekicks_order                smallint,
  corners_and_indirect_freekicks_order  smallint,
  status                                text,
  news                                  text,
  primary key (season_start_year, event, fpl_code)
);


-- ─── Run bookkeeping ────────────────────────────────────────────────────────
-- A run row per pass, and a row per manager-gameweek that FAILED. Success is
-- not recorded separately: the fact row existing IS the record, so there is no
-- second source of truth to disagree with it. "Who is still missing for GW n"
-- is fpl_expected_managers() anti-joined to fpl_manager_gameweeks.
create table if not exists public.fpl_ingest_runs (
  run_id             bigint generated always as identity primary key,
  started_at         timestamptz not null default now(),
  finished_at        timestamptz,
  expected           integer,
  captured           integer,
  failed             integer,
  season_start_year  smallint    not null,
  event              smallint    not null,
  kind               text        not null,
  raw_object_path    text,                   -- Storage: fpl-manager-raw/{season}/{event}/{run_id}.jsonl.gz
  constraint fpl_ingest_runs_kind check (kind in ('weekly', 'backfill', 'retry'))
);

-- Gameweek-first, unlike the facts: its only question is "what failed in GW n".
create table if not exists public.fpl_ingest_failures (
  manager_id         bigint      not null,
  last_attempt_at    timestamptz not null default now(),
  resolved_at        timestamptz,            -- set when a later run captured it
  attempts           integer     not null default 1,
  season_start_year  smallint    not null,
  event              smallint    not null,
  last_error         text,
  primary key (season_start_year, event, manager_id)
);


-- ─── fpl_expected_managers(): who SHOULD have a row for a gameweek ─────────
-- Distinct, because a manager in two cohorts is fetched once. The weekly run
-- builds its work list from this, and a future sharded run splits it by
-- manager_id % N -- never by cohort, since cohorts overlap.
create or replace function public.fpl_expected_managers(
  p_season smallint,
  p_event  smallint
)
returns setof bigint
language sql
stable
set search_path to 'public'
as $function$
  select distinct m.manager_id
  from fpl_manager_memberships m
  where (m.from_season, m.from_event) <= (p_season, p_event)
    and (m.to_season is null or (p_season, p_event) < (m.to_season, m.to_event));
$function$;


-- ─── fpl_reconcile_linked_memberships(): profiles -> linked memberships ────
-- Run at the start of each weekly pass, before fpl_expected_managers().
--   * a manager linked on a profile with no open linked membership: open one
--     from this gameweek
--   * an open linked membership whose manager is no longer on any profile
--     (unlinked, or the account was deleted): close it at this gameweek
-- Distinct, because 0106 lets two profiles point at the same FPL team.
--
-- Re-linking in the same gameweek it was closed reopens that row instead of
-- colliding with it on the primary key.
create or replace function public.fpl_reconcile_linked_memberships(
  p_season smallint,
  p_event  smallint
)
returns table (opened integer, closed integer)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_opened integer;
  v_closed integer;
begin
  update fpl_manager_memberships m
     set to_season = p_season, to_event = p_event
   where m.cohort = 'linked'
     and m.to_season is null
     and not exists (
       select 1 from profiles p where p.fpl_manager_id = m.manager_id
     );
  get diagnostics v_closed = row_count;

  insert into fpl_manager_memberships
    (manager_id, cohort, drawn_season, from_season, from_event)
  select l.manager_id, 'linked', p_season, p_season, p_event
  from (
    select distinct p.fpl_manager_id as manager_id
    from profiles p
    where p.fpl_manager_id is not null
  ) l
  where not exists (
    select 1 from fpl_manager_memberships m
    where m.manager_id = l.manager_id
      and m.cohort = 'linked'
      and m.to_season is null
  )
  on conflict (manager_id, cohort, drawn_season, from_season, from_event)
  do update set to_season = null, to_event = null;
  get diagnostics v_opened = row_count;

  return query select v_opened, v_closed;
end;
$function$;

-- Pipeline-only. service_role keeps Supabase's default execute grant.
revoke all on function public.fpl_expected_managers(smallint, smallint)
  from public, anon, authenticated;
revoke all on function public.fpl_reconcile_linked_memberships(smallint, smallint)
  from public, anon, authenticated;


-- ─── RLS: enabled, no policies -- service-role only, like the raw layer ────
alter table public.fpl_manager_gameweeks        enable row level security;
alter table public.fpl_manager_transfers        enable row level security;
alter table public.fpl_manager_seasons          enable row level security;
alter table public.fpl_manager_past_seasons     enable row level security;
alter table public.fpl_manager_memberships      enable row level security;
alter table public.fpl_manager_league_standings enable row level security;
alter table public.fpl_player_deadline          enable row level security;
alter table public.fpl_ingest_runs              enable row level security;
alter table public.fpl_ingest_failures          enable row level security;
