-- Stop asking a human which season is current.
--
-- get_competitions() picked the season flagged seasons.is_current, and that
-- flag is hand-maintained. It was already wrong: EPL had 2025/26 flagged
-- current while every other competition had 2026/27, so the moment the first
-- 2026/27 Premier League match landed the leagues page would still have
-- announced "Premier League 2025/26 · 380 matches" — last season's numbers,
-- under this season's fixtures, until someone remembered to flip a boolean.
--
-- This is the same failure the `live: false` constant had in
-- lib/constants/leagues.ts, which 0049 deleted for exactly this reason. A
-- fact that has to be maintained by hand at the precise moment everyone is
-- busy (opening weekend) is a fact that will be wrong.
--
-- THE RULE
--
-- Show the most recent season that actually has matches. Fall back to the
-- most recent season overall when none do, so a competition we've created
-- but not yet scraped still names the season it's waiting for.
--
-- What that gives us, with no intervention:
--   EPL      → 2025/26 (380 matches) today; flips to 2026/27 by itself the
--              moment the first 2026/27 match is ingested.
--   La Liga  → 2026/27, 0 matches, has_data false — correct, and it lights
--              up on its own when the first scrape lands.
--
-- seasons.is_current is left in place but is no longer read by this function.
-- It stays because other tooling may reference it; it is no longer the thing
-- the product depends on.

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
security definer          -- see 0052: matches has RLS on with no policies,
set search_path = public  -- so an invoker count returns 0 for every league
as $$
  select
    c.competition_id, c.code, c.slug, c.name, c.short_label, c.country, c.kind,
    c.colour_primary, c.colour_secondary, c.badge_url, c.display_order,
    c.has_standings, c.has_knockout, c.has_fantasy,
    d.season_id, d.label, d.start_year,
    coalesce(d.n, 0) as match_count,
    coalesce(d.n, 0) > 0 as has_data
  from public.competitions c
  left join lateral (
    select s.season_id, s.label, s.start_year, m.n
    from public.seasons s
    left join lateral (
      select count(*) as n
      from public.matches mm
      where mm.season_id = s.season_id
    ) m on true
    where s.competition_id = c.competition_id
    -- Seasons with matches first, newest first within each group. So the
    -- newest season that has data wins, and when nothing has data we still
    -- surface the newest season rather than nothing at all.
    order by (coalesce(m.n, 0) > 0) desc, s.start_year desc
    limit 1
  ) d on true
  where c.is_active
  order by c.display_order;
$$;

grant execute on function public.get_competitions() to anon, authenticated;

comment on function public.get_competitions() is
  'Competition registry for the UI. The season returned is DERIVED — the most recent season with matches, falling back to the most recent season — so a league lights up and rolls over on its own. Does not read seasons.is_current.';
