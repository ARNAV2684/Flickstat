-- Sprint 2 / 1 — give competitions the fields the frontend actually needs,
-- so the UI can stop hardcoding them.
--
-- The frontend currently carries its own league list in
-- lib/constants/leagues.ts: slug ids, accent colours, and a `live: false`
-- boolean per league. That's a fourth copy of the competition registry
-- (after config.settings.COMPETITIONS, public.competitions, and the two
-- per-scraper LEAGUES dicts already consolidated in Sprint 1), and the
-- `live` flag is the dangerous part — it has to be flipped BY HAND when a
-- league's data lands. Miss it and a league with real data keeps showing
-- "Sample data"; flip it early and we claim data we don't have.
--
-- Two additions make the table sufficient to drive the UI:
--
--   slug  — the URL segment (/leagues/premier-league). `code` is the
--           machine key the scrapers and raw tables foreign-key on; it is
--           deliberately NOT reused in URLs, where 'premier-league' reads
--           better than 'EPL' and matches the routes already shipped.
--   badge_url — the league crest Vedant added in #174.
--
-- Colours are also corrected here. Migration 0044 seeded best-guess brand
-- hexes and flagged them for review; the frontend's existing accents were
-- chosen against the actual theme (the Serie A value in particular was
-- picked with contrast in mind), so those win.

alter table public.competitions
  add column if not exists slug text;

update public.competitions set slug = 'premier-league' where code = 'EPL';
update public.competitions set slug = 'la-liga'        where code = 'LALIGA';
update public.competitions set slug = 'bundesliga'     where code = 'BUNDESLIGA';
update public.competitions set slug = 'serie-a'        where code = 'SERIEA';
update public.competitions set slug = 'ligue-1'        where code = 'LIGUE1';
update public.competitions set slug = 'champions-league' where code = 'UCL';

alter table public.competitions
  alter column slug set not null;

create unique index if not exists competitions_slug_key
  on public.competitions (slug);

-- Accents carried over from lib/constants/leagues.ts, which picked them
-- against the live theme rather than from brand sheets.
update public.competitions set colour_primary = '#FF4F38', badge_url = '/leagues/Premier_League.svg' where code = 'EPL';
update public.competitions set colour_primary = '#E23A45', badge_url = '/leagues/La_liga.svg'        where code = 'LALIGA';
update public.competitions set colour_primary = '#D20515', badge_url = '/leagues/Bundesliga.svg'     where code = 'BUNDESLIGA';
update public.competitions set colour_primary = '#3B9BD6', badge_url = '/leagues/SerieA.svg'         where code = 'SERIEA';
update public.competitions set colour_primary = '#DA0812', badge_url = '/leagues/Ligue_1.svg'        where code = 'LIGUE1';
-- No UCL crest in the repo yet; left null so the UI falls back to initials
-- rather than rendering a broken image.
update public.competitions set colour_primary = '#1B1F6B', badge_url = null where code = 'UCL';

-- Short label for the compact filter rail, which can't fit five full
-- league names on a section-header line.
alter table public.competitions
  add column if not exists short_label text;

update public.competitions set short_label = 'PL'  where code = 'EPL';
update public.competitions set short_label = 'LAL' where code = 'LALIGA';
update public.competitions set short_label = 'BUN' where code = 'BUNDESLIGA';
update public.competitions set short_label = 'SA'  where code = 'SERIEA';
update public.competitions set short_label = 'L1'  where code = 'LIGUE1';
update public.competitions set short_label = 'UCL' where code = 'UCL';

comment on column public.competitions.slug is
  'URL segment (/leagues/<slug>). Distinct from `code`, which is the machine key the scrapers and raw tables key on.';
comment on column public.competitions.short_label is
  'Compact label for the segmented league filter, where full names would wrap.';


-- ── Does a competition actually have data yet? ───────────────────────────
--
-- Replaces the frontend's hand-maintained `live: false` boolean. Derived
-- from whether the competition-season has any matches, so a league lights
-- up on its own the moment its first scrape lands, and no one has to
-- remember to flip anything.
create or replace function public.get_competitions()
returns table (
  competition_id   uuid,
  code             text,
  slug             text,
  name             text,
  short_label      text,
  country          text,
  kind             text,
  colour_primary   text,
  colour_secondary text,
  badge_url        text,
  display_order    smallint,
  has_standings    boolean,
  has_knockout     boolean,
  has_fantasy      boolean,
  current_season_id    uuid,
  current_season_label text,
  current_season_year  smallint,
  match_count      bigint,
  has_data         boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    c.competition_id, c.code, c.slug, c.name, c.short_label, c.country, c.kind,
    c.colour_primary, c.colour_secondary, c.badge_url, c.display_order,
    c.has_standings, c.has_knockout, c.has_fantasy,
    s.season_id, s.label, s.start_year,
    coalesce(m.n, 0) as match_count,
    coalesce(m.n, 0) > 0 as has_data
  from public.competitions c
  left join public.seasons s
    on s.competition_id = c.competition_id and s.is_current
  left join lateral (
    select count(*) as n
    from public.matches mm
    where mm.competition_id = c.competition_id
      and (s.season_id is null or mm.season_id = s.season_id)
  ) m on true
  where c.is_active
  order by c.display_order;
$$;

grant execute on function public.get_competitions() to anon, authenticated;
