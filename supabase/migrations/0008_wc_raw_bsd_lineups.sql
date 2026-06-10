-- WC BSD lineups raw table — mirrors UCL raw_bsd_lineups.
-- Persists BSD lineup rows (which carry BOTH player-id spaces: bsd_player_id +
-- bsd_api_id), so the resolver can bridge shots (bsd_api_id) and player-stats
-- (bsd_player_id) to the same lens_wc_player_id. WC convention: RLS on, anon read.

create table if not exists public.wc_raw_bsd_lineups (
  bsd_lineup_id         bigint generated always as identity primary key,
  bsd_event_id          integer not null,
  bsd_team_id           integer,
  is_home               boolean,
  bsd_player_id         integer not null,
  bsd_api_id            integer,
  name                  text,
  position              text,
  jersey_number         text,
  is_starter            boolean,
  formation             text,
  lineup_index          integer,
  rating                numeric,
  goals                 integer,
  yellow_card           boolean,
  red_card              boolean,
  sub_in                integer,
  sub_out               integer,
  replaces_player_id    integer,
  replaced_by_player_id integer,
  raw_payload           jsonb,
  scraped_at            timestamptz not null default now(),
  unique (bsd_event_id, bsd_player_id)
);

create index if not exists wc_raw_bsd_lineups_event_idx on public.wc_raw_bsd_lineups(bsd_event_id);
create index if not exists wc_raw_bsd_lineups_api_idx on public.wc_raw_bsd_lineups(bsd_api_id);

alter table public.wc_raw_bsd_lineups enable row level security;
drop policy if exists "wc_raw_bsd_lineups anon read" on public.wc_raw_bsd_lineups;
create policy "wc_raw_bsd_lineups anon read" on public.wc_raw_bsd_lineups for select using (true);
grant select on public.wc_raw_bsd_lineups to anon, authenticated;
