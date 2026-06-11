-- World Cup 2026 homepage RPCs.
--
-- Folds the hub's new "living dashboard" reads into proper RPCs (the EPL
-- landing pattern: get_upcoming_fixtures / get_recent_results / get_top_scorers).
-- All are SECURITY INVOKER + STABLE with a pinned search_path (advisor lint
-- 0011) over anon-readable wc_ tables, granted to anon.
--
-- Pre-tournament data state:
--   * fixtures / young players / star players  → return rows now.
--   * recent results / top scorers / heroes    → return [] until the live
--     pipeline lands finished matches + wc_raw_bsd_player_stats, then fill
--     automatically (post-scrape POST /api/revalidate {tags:["wc"]}).
--
-- Player stat RPCs bridge to canonical players via the proactively-built BSD
-- bridge wc_player_external_ids(provider='bsd', external_id = bsd_player_id),
-- and attach the collision-safe slug from wc_player_slug_map().

-- The player stat RPCs join wc_player_slug_map() under invoker rights.
grant execute on function public.wc_player_slug_map() to anon, authenticated;

-- ── 1. Upcoming fixtures (soonest first) ──────────────────────────────
create or replace function public.get_wc_upcoming_fixtures(lim int default 5)
returns table (
  match_no int, kickoff_utc timestamptz, status text, stage text, stadium text,
  home_team_id uuid, home_country text, home_normalized text,
  home_badge text, home_colour text, home_fifa text,
  away_team_id uuid, away_country text, away_normalized text,
  away_badge text, away_colour text, away_fifa text,
  home_slot_label text, away_slot_label text
)
language sql
security invoker
stable
set search_path = public
as $$
  select
    m.match_no, m.kickoff_utc, m.status, m.stage, m.stadium,
    m.home_team_id, ht.country_name, ht.normalized_name,
    ht.badge_url, ht.colour_primary, ht.fifa_code,
    m.away_team_id, at.country_name, at.normalized_name,
    at.badge_url, at.colour_primary, at.fifa_code,
    m.home_slot_label, m.away_slot_label
  from wc_matches m
  left join wc_teams ht on ht.lens_wc_team_id = m.home_team_id
  left join wc_teams at on at.lens_wc_team_id = m.away_team_id
  where coalesce(m.status, 'scheduled') <> 'finished'
  order by m.kickoff_utc asc nulls last, m.match_no asc
  limit lim;
$$;

-- ── 2. Recent results (most recent first) ─────────────────────────────
create or replace function public.get_wc_recent_results(lim int default 6)
returns table (
  match_no int, kickoff_utc timestamptz, status text, stage text, stadium text,
  home_score int, away_score int,
  home_team_id uuid, home_country text, home_normalized text,
  home_badge text, home_colour text, home_fifa text,
  away_team_id uuid, away_country text, away_normalized text,
  away_badge text, away_colour text, away_fifa text,
  home_slot_label text, away_slot_label text
)
language sql
security invoker
stable
set search_path = public
as $$
  select
    m.match_no, m.kickoff_utc, m.status, m.stage, m.stadium,
    m.home_score, m.away_score,
    m.home_team_id, ht.country_name, ht.normalized_name,
    ht.badge_url, ht.colour_primary, ht.fifa_code,
    m.away_team_id, at.country_name, at.normalized_name,
    at.badge_url, at.colour_primary, at.fifa_code,
    m.home_slot_label, m.away_slot_label
  from wc_matches m
  left join wc_teams ht on ht.lens_wc_team_id = m.home_team_id
  left join wc_teams at on at.lens_wc_team_id = m.away_team_id
  where m.status = 'finished'
  order by m.kickoff_utc desc nulls last, m.match_no desc
  limit lim;
$$;

-- ── 3. Top scorers (golden boot) ──────────────────────────────────────
create or replace function public.get_wc_top_scorers(lim int default 10)
returns table (
  lens_wc_player_id uuid, slug text, full_name text, normalized_name text,
  photo_url text, pos text,
  country_name text, nation_badge text, nation_colour text, nation_normalized text,
  goals int, assists int, xg numeric
)
language sql
security invoker
stable
set search_path = public
as $$
  with agg as (
    select x.lens_wc_player_id,
           sum(coalesce(s.goals, 0))::int        as goals,
           sum(coalesce(s.goal_assist, 0))::int  as assists,
           round(sum(coalesce(s.expected_goals, 0))::numeric, 2) as xg
    from wc_raw_bsd_player_stats s
    join wc_player_external_ids x
      on x.provider = 'bsd' and x.external_id = s.bsd_player_id::text
    group by x.lens_wc_player_id
  )
  select pl.lens_wc_player_id, sm.slug, pl.full_name, pl.normalized_name,
         pl.photo_url, pl.position,
         t.country_name, t.badge_url, t.colour_primary, t.normalized_name,
         agg.goals, agg.assists, agg.xg
  from agg
  join wc_players pl
    on pl.lens_wc_player_id = agg.lens_wc_player_id and pl.deleted_at is null
  left join wc_teams t on t.lens_wc_team_id = pl.lens_wc_team_id
  left join wc_player_slug_map() sm on sm.lens_wc_player_id = pl.lens_wc_player_id
  where agg.goals > 0
  order by agg.goals desc, agg.assists desc, agg.xg desc nulls last
  limit lim;
$$;

-- ── 4. Young players to watch (youngest squad members) ────────────────
-- `age` is computed in SQL (not the UI) so the statically-prerendered hub
-- never reads the current clock at render (Next Cache Components rule).
create or replace function public.get_wc_young_players(lim int default 10)
returns table (
  lens_wc_player_id uuid, slug text, full_name text, normalized_name text,
  photo_url text, pos text, date_of_birth date, age int, market_value_eur bigint,
  country_name text, nation_badge text, nation_colour text, nation_normalized text
)
language sql
security invoker
stable
set search_path = public
as $$
  select pl.lens_wc_player_id, sm.slug, pl.full_name, pl.normalized_name,
         pl.photo_url, pl.position, pl.date_of_birth,
         extract(year from age(pl.date_of_birth))::int, pl.market_value_eur,
         t.country_name, t.badge_url, t.colour_primary, t.normalized_name
  from wc_players pl
  left join wc_teams t on t.lens_wc_team_id = pl.lens_wc_team_id
  left join wc_player_slug_map() sm on sm.lens_wc_player_id = pl.lens_wc_player_id
  where pl.deleted_at is null and pl.date_of_birth is not null
  order by pl.date_of_birth desc, pl.market_value_eur desc nulls last
  limit lim;
$$;

-- ── 5. Star power (highest market value) ──────────────────────────────
create or replace function public.get_wc_star_players(lim int default 10)
returns table (
  lens_wc_player_id uuid, slug text, full_name text, normalized_name text,
  photo_url text, pos text, date_of_birth date, age int, market_value_eur bigint,
  country_name text, nation_badge text, nation_colour text, nation_normalized text
)
language sql
security invoker
stable
set search_path = public
as $$
  select pl.lens_wc_player_id, sm.slug, pl.full_name, pl.normalized_name,
         pl.photo_url, pl.position, pl.date_of_birth,
         extract(year from age(pl.date_of_birth))::int, pl.market_value_eur,
         t.country_name, t.badge_url, t.colour_primary, t.normalized_name
  from wc_players pl
  left join wc_teams t on t.lens_wc_team_id = pl.lens_wc_team_id
  left join wc_player_slug_map() sm on sm.lens_wc_player_id = pl.lens_wc_player_id
  where pl.deleted_at is null and pl.market_value_eur is not null
  order by pl.market_value_eur desc, pl.date_of_birth desc
  limit lim;
$$;

-- ── 6. Matchday heroes (top performer per category, tournament-to-date) ─
create or replace function public.get_wc_matchday_heroes()
returns table (
  category text, lens_wc_player_id uuid, slug text, full_name text,
  normalized_name text, photo_url text, pos text,
  country_name text, nation_badge text, nation_colour text, nation_normalized text,
  stat_label text, stat_value numeric
)
language sql
security invoker
stable
set search_path = public
as $$
  with agg as (
    select x.lens_wc_player_id,
           sum(coalesce(s.goals, 0))::int                                as g,
           sum(coalesce(s.goal_assist, 0))::int                          as a,
           sum(coalesce(s.total_tackle, 0) + coalesce(s.interception, 0))::int as def,
           sum(coalesce(s.saves, 0))::int                                as sv,
           sum(coalesce(s.minutes_played, 0))::int                       as mins,
           round(avg(s.rating), 2)                                       as rating_avg
    from wc_raw_bsd_player_stats s
    join wc_player_external_ids x
      on x.provider = 'bsd' and x.external_id = s.bsd_player_id::text
    group by x.lens_wc_player_id
  ),
  enriched as (
    select agg.*, pl.full_name, pl.normalized_name, pl.photo_url, pl.position,
           t.country_name, t.badge_url as nation_badge,
           t.colour_primary as nation_colour, t.normalized_name as nation_normalized,
           sm.slug
    from agg
    join wc_players pl
      on pl.lens_wc_player_id = agg.lens_wc_player_id and pl.deleted_at is null
    left join wc_teams t on t.lens_wc_team_id = pl.lens_wc_team_id
    left join wc_player_slug_map() sm on sm.lens_wc_player_id = pl.lens_wc_player_id
  )
  (select 'scorer'::text, lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Goals'::text, g::numeric
   from enriched where g > 0 order by g desc, rating_avg desc nulls last limit 1)
  union all
  (select 'creator', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Assists', a::numeric
   from enriched where a > 0 order by a desc, rating_avg desc nulls last limit 1)
  union all
  (select 'defender', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Tackles + Int', def::numeric
   from enriched where def > 0 order by def desc, rating_avg desc nulls last limit 1)
  union all
  (select 'keeper', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Saves', sv::numeric
   from enriched where sv > 0 order by sv desc, rating_avg desc nulls last limit 1)
  union all
  (select 'rated', lens_wc_player_id, slug, full_name, normalized_name, photo_url, position,
          country_name, nation_badge, nation_colour, nation_normalized,
          'Avg Rating', rating_avg
   from enriched where rating_avg is not null and mins >= 90 order by rating_avg desc limit 1);
$$;

grant execute on function public.get_wc_upcoming_fixtures(int) to anon, authenticated;
grant execute on function public.get_wc_recent_results(int)    to anon, authenticated;
grant execute on function public.get_wc_top_scorers(int)       to anon, authenticated;
grant execute on function public.get_wc_young_players(int)     to anon, authenticated;
grant execute on function public.get_wc_star_players(int)      to anon, authenticated;
grant execute on function public.get_wc_matchday_heroes()      to anon, authenticated;
