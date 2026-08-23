-- get_competitions() must run as definer, or has_data is always false.
--
-- The function derives has_data by counting matches for the competition's
-- current season — the whole point being that a league lights up on its own
-- when its first scrape lands, instead of someone hand-flipping a `live`
-- boolean in lib/constants/leagues.ts.
--
-- It shipped as SECURITY INVOKER. public.matches has RLS enabled and NO
-- policies, which denies every direct read; match data reaches the frontend
-- only through SECURITY DEFINER RPCs. So the count ran as anon, returned 0
-- for every competition, and the leagues page showed the Premier League —
-- 380 matches, a full season, the entire site built on it — as "Ingesting".
--
-- Reading it as service_role hid this completely: the SQL editor bypasses
-- RLS, so the function looked correct everywhere except in the product.
--
-- SECURITY DEFINER is right here rather than a read policy on matches:
-- this function exposes an aggregate count over public competition
-- metadata, not match rows. Widening anon's access to matches to satisfy a
-- count would grant far more than the caller needs.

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
security definer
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
