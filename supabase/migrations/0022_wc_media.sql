-- World Cup 2026 — YouTube media tables (mirrors the EPL trending_media flow,
-- isolated wc_ layer). Ingested by the ingest-wc-trending-media edge function
-- from the official FIFA channel; fanned out to match cards / nation Highlights
-- tab / hub rail. RLS: anon+authenticated read on the user-facing tables;
-- ingest log stays closed (service_role writes).

create table if not exists public.wc_media_channels (
  channel_id   text primary key,          -- YouTube @handle (resolved at ingest)
  display_name text not null,
  kind         text not null,             -- 'competition_official' | 'team_official'
  lens_wc_team_id uuid references public.wc_teams(lens_wc_team_id),
  is_active    boolean not null default true,
  created_at   timestamptz default now()
);

create table if not exists public.wc_trending_media (
  id            uuid primary key default gen_random_uuid(),
  youtube_id    text not null unique,
  title         text not null,
  description   text,
  thumbnail_url text,
  published_at  timestamptz,
  duration_seconds int,
  view_count    bigint default 0,
  channel_id    text references public.wc_media_channels(channel_id),
  category      text,
  aspect        text,
  match_id      uuid references public.wc_matches(lens_wc_match_id) on delete set null,
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);
create index if not exists idx_wc_trending_media_match on public.wc_trending_media(match_id);
create index if not exists idx_wc_trending_media_published on public.wc_trending_media(published_at desc);

create table if not exists public.wc_media_teams (
  media_id        uuid references public.wc_trending_media(id) on delete cascade,
  lens_wc_team_id uuid references public.wc_teams(lens_wc_team_id),
  primary key (media_id, lens_wc_team_id)
);
create index if not exists idx_wc_media_teams_team on public.wc_media_teams(lens_wc_team_id);

create table if not exists public.wc_media_ingest_log (
  id          uuid primary key default gen_random_uuid(),
  youtube_id  text not null,
  channel_id  text,
  title       text,
  outcome     text not null,
  reason      text,
  ingested_at timestamptz default now()
);

alter table public.wc_media_channels   enable row level security;
alter table public.wc_trending_media   enable row level security;
alter table public.wc_media_teams      enable row level security;
alter table public.wc_media_ingest_log enable row level security;

create policy anon_read_wc_media_channels on public.wc_media_channels
  for select to anon, authenticated using (true);
create policy anon_read_wc_trending_media on public.wc_trending_media
  for select to anon, authenticated using (true);
create policy anon_read_wc_media_teams on public.wc_media_teams
  for select to anon, authenticated using (true);
-- wc_media_ingest_log: no select policy (service_role bypasses RLS).

-- Seed the official FIFA channel (covers match highlights + tournament content).
insert into public.wc_media_channels (channel_id, display_name, kind, is_active)
values ('@FIFA', 'FIFA', 'competition_official', true)
on conflict (channel_id) do nothing;