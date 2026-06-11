-- Raw BSD national-team player pools, harvested proactively via
-- /players/?national_team_id=X (BSD doesn't expose /squad/ for nationals, but
-- the players endpoint filtered by national_team_id returns the full pool with
-- dob + nationality). Feeds the BSD resolver pass so every canonical WC player
-- can be bridged to a bsd_player_id BEFORE matches are played.
create table if not exists public.wc_raw_bsd_squads (
  bsd_player_id   bigint not null,
  bsd_team_id     bigint not null,
  name            text,
  date_of_birth   date,
  nationality     text,
  position        text,
  jersey_number   int,
  scraped_at      timestamptz not null default now(),
  primary key (bsd_team_id, bsd_player_id)
);

create index if not exists idx_wc_raw_bsd_squads_player
  on public.wc_raw_bsd_squads (bsd_player_id);

-- Consistent with the other wc_raw_* tables: anon read, service-role write.
alter table public.wc_raw_bsd_squads enable row level security;
create policy anon_read_wc_raw_bsd_squads on public.wc_raw_bsd_squads
  for select to anon using (true);
