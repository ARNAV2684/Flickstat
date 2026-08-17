-- Sprint 0 / 1 of N — the competition dimension.
--
-- Flickstat is going from one competition (Premier League 2025/26) to six:
-- the top 5 European leagues + the Champions League, with 2025/26 kept
-- browseable alongside 2026/27. This migration introduces the dimension
-- ONCE, sized for every competition we expect to carry, so adding La Liga
-- later is a seed row + a scrape run — not another migration.
--
-- Three tables:
--   competitions            — the competition itself (+ feature flags, brand colours)
--   seasons                 — one row per (competition, season)
--   team_competition_seasons — which clubs played in which competition-season
--
-- Why the participation table exists: the Champions League breaks the
-- existing `teams.league` text column outright. Arsenal is in the Premier
-- League AND the Champions League in the same season — one club, two
-- competitions. A single text column cannot express that. It also makes
-- team counts derivable rather than hardcoded (the Premier League has 20
-- clubs, the Bundesliga and Ligue 1 have 18) — the exact assumption that
-- already produced a wrong "All 20 teams" label on a World Cup page.
--
-- Nothing here alters or drops existing objects. `matches.competition` /
-- `matches.season` (text) are untouched and still authoritative until the
-- next migration backfills FKs against them.

/* ── competitions ──────────────────────────────────────────────────────── */
create table if not exists public.competitions (
  competition_id   uuid primary key default gen_random_uuid(),
  -- Stable machine key. Used by the backend provider registry and as the
  -- URL slug source, so it must not change once seeded.
  code             text not null unique,
  name             text not null,
  short_name       text,
  -- null for continental competitions (UCL has no single country).
  country          text,
  tier             smallint,
  kind             text not null
    check (kind in ('domestic_league', 'continental_club', 'international')),

  -- Feature flags — the league hub template renders sections from these
  -- rather than special-casing competitions in the frontend. UCL has a
  -- knockout bracket; only the Premier League has a fantasy game worth
  -- building for (FPL ~11M players; the other leagues' official games are
  -- an order of magnitude smaller).
  has_standings    boolean not null default true,
  has_knockout     boolean not null default false,
  has_fantasy      boolean not null default false,

  -- Presentation. Colours drive per-league theming on the hub pages.
  colour_primary   text,
  colour_secondary text,
  badge_url        text,

  display_order    smallint not null default 99,
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);

comment on table public.competitions is
  'One row per competition Flickstat covers. Feature flags drive which sections the league hub renders.';

/* ── seasons ───────────────────────────────────────────────────────────── */
create table if not exists public.seasons (
  season_id      uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions(competition_id) on delete cascade,
  -- Display form, e.g. '2025/26'.
  label          text not null,
  -- Starting calendar year, e.g. 2025. Matches the existing
  -- `matches.season` text convention ('2025') so the backfill is exact.
  start_year     smallint not null,
  start_date     date,
  end_date       date,
  is_current     boolean not null default false,
  created_at     timestamptz not null default now(),
  unique (competition_id, start_year)
);

-- At most one current season per competition (partial unique index — rows
-- with is_current = false are not constrained).
create unique index if not exists seasons_one_current_per_competition
  on public.seasons (competition_id) where is_current;

comment on table public.seasons is
  'One row per (competition, season). 2025/26 stays browseable alongside 2026/27.';

/* ── team participation ────────────────────────────────────────────────── */
create table if not exists public.team_competition_seasons (
  id           uuid primary key default gen_random_uuid(),
  lens_team_id uuid not null references public.teams(lens_team_id) on delete cascade,
  season_id    uuid not null references public.seasons(season_id) on delete cascade,
  created_at   timestamptz not null default now(),
  unique (lens_team_id, season_id)
);

create index if not exists tcs_season_idx on public.team_competition_seasons (season_id);

comment on table public.team_competition_seasons is
  'Which clubs competed in which competition-season. A club can appear in several (e.g. Premier League + Champions League in the same year).';

/* ── seed: competitions ────────────────────────────────────────────────── */
-- NOTE: brand colours below are best-known values and should be verified
-- against each league's current brand guidelines before the theming work
-- in the homepage sprint — they are presentation-only and safe to update
-- with a plain UPDATE later.
insert into public.competitions
  (code, name, short_name, country, tier, kind,
   has_standings, has_knockout, has_fantasy,
   colour_primary, colour_secondary, display_order)
values
  ('EPL',        'Premier League', 'PL',   'England', 1, 'domestic_league',
   true,  false, true,  '#3D195B', '#00FF85', 1),
  ('LALIGA',     'La Liga',        'LAL',  'Spain',   1, 'domestic_league',
   true,  false, false, '#FF4B44', '#0B1F3F', 2),
  ('BUNDESLIGA', 'Bundesliga',     'BUN',  'Germany', 1, 'domestic_league',
   true,  false, false, '#D20515', '#000000', 3),
  ('SERIEA',     'Serie A',        'SA',   'Italy',   1, 'domestic_league',
   true,  false, false, '#024494', '#00A752', 4),
  ('LIGUE1',     'Ligue 1',        'L1',   'France',  1, 'domestic_league',
   true,  false, false, '#091C3E', '#DAFB40', 5),
  -- UCL runs a 36-team league phase before the bracket, so it has standings
  -- AND a knockout stage.
  ('UCL',        'Champions League', 'UCL', null,     1, 'continental_club',
   true,  true,  false, '#0E1E5B', '#1CA1F2', 6)
on conflict (code) do nothing;

/* ── seed: seasons ─────────────────────────────────────────────────────── */
-- 2025/26 exists only for the Premier League (the season already scraped).
insert into public.seasons (competition_id, label, start_year, is_current)
select c.competition_id, '2025/26', 2025, true
from public.competitions c
where c.code = 'EPL'
on conflict (competition_id, start_year) do nothing;

-- 2026/27 for every competition. Marked current for the five that have no
-- prior season; the Premier League stays on 2025/26 until its 26/27 data
-- actually lands, then flip both flags in one transaction.
insert into public.seasons (competition_id, label, start_year, is_current)
select c.competition_id, '2026/27', 2026, (c.code <> 'EPL')
from public.competitions c
on conflict (competition_id, start_year) do nothing;

/* ── backfill: existing Premier League clubs into 2025/26 ──────────────── */
insert into public.team_competition_seasons (lens_team_id, season_id)
select t.lens_team_id, s.season_id
from public.teams t
join public.competitions c on c.code = 'EPL'
join public.seasons s
  on s.competition_id = c.competition_id and s.start_year = 2025
where t.league = 'Premier League'
on conflict (lens_team_id, season_id) do nothing;

/* ── RLS ───────────────────────────────────────────────────────────────── */
-- House convention: public-read tables enable RLS with a single SELECT
-- policy granted to BOTH anon and authenticated. Granting anon only means
-- signed-in users silently get zero rows.
alter table public.competitions             enable row level security;
alter table public.seasons                  enable row level security;
alter table public.team_competition_seasons enable row level security;

drop policy if exists anon_read_competitions on public.competitions;
create policy anon_read_competitions on public.competitions
  for select to anon, authenticated using (true);

drop policy if exists anon_read_seasons on public.seasons;
create policy anon_read_seasons on public.seasons
  for select to anon, authenticated using (true);

drop policy if exists anon_read_team_competition_seasons on public.team_competition_seasons;
create policy anon_read_team_competition_seasons on public.team_competition_seasons
  for select to anon, authenticated using (true);

grant select on public.competitions             to anon, authenticated;
grant select on public.seasons                  to anon, authenticated;
grant select on public.team_competition_seasons to anon, authenticated;
