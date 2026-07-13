-- Typo-tolerant (fuzzy) search for the /search bar.
--
-- Plain ILIKE '%q%' substring matching can't survive misspellings: "haland"
-- never matches the stored "haaland". This migration adds trigram similarity
-- (pg_trgm) over the accent-stripped, lowercased `normalized_name` columns so a
-- misspelled or accent-free query still surfaces the right player/team, while
-- exact and prefix matches keep ranking first.
--
-- Extensions live in the `extensions` schema on Supabase (see pgcrypto /
-- uuid-ossp), so functions pin `search_path = public, extensions` to resolve
-- unaccent() / word_similarity(), and the trigram indexes schema-qualify the
-- gin_trgm_ops opclass.
--
-- Matching model (nq := unaccent(lower(query))):
--   * ILIKE '%nq%'                    → substring hit (accent-insensitive)
--   * word_similarity(nq, name) > 0.3 → fuzzy hit; word_similarity (not plain
--       similarity) matches a one-word query against the best word INSIDE a
--       full name ("haland" vs "erling haaland") instead of being diluted.
-- Ordering surfaces exact prefix > any substring > fuzzy closeness, then the
-- pre-existing tiebreak (is_legend for WC players, WhoScored rating for EPL).

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- Trigram GIN indexes (cheap hygiene; seq scan is already instant at this size).
create index if not exists idx_wc_players_normname_trgm
  on public.wc_players using gin (normalized_name extensions.gin_trgm_ops);
create index if not exists idx_wc_teams_normname_trgm
  on public.wc_teams using gin (normalized_name extensions.gin_trgm_ops);
create index if not exists idx_players_normname_trgm
  on public.players using gin (normalized_name extensions.gin_trgm_ops);
create index if not exists idx_teams_normname_trgm
  on public.teams using gin (normalized_name extensions.gin_trgm_ops);

-- ── World Cup: player search over the 48 finalised squads ──────────────
-- Joins wc_teams in SQL so the caller no longer needs a second round trip for
-- the nation badge/name.
create or replace function public.search_wc_players(query text, lim int default 20)
returns table (
  lens_wc_player_id uuid, full_name text, normalized_name text,
  "position" text, photo_url text, cutout_url text,
  team_name text, badge_url text, is_legend boolean
)
language sql
security invoker
stable
set search_path = public, extensions
as $$
  select
    p.lens_wc_player_id, p.full_name, p.normalized_name,
    p."position", p.photo_url, p.cutout_url,
    t.country_name as team_name, t.badge_url, p.is_legend
  from wc_players p
  cross join (select unaccent(lower(query)) as nq) q
  left join wc_teams t on t.lens_wc_team_id = p.lens_wc_team_id
  where p.deleted_at is null
    and (
      p.normalized_name ilike '%' || q.nq || '%'
      or word_similarity(q.nq, p.normalized_name) > 0.3
    )
  order by
    (p.normalized_name ilike q.nq || '%') desc,          -- prefix hit first
    (p.normalized_name ilike '%' || q.nq || '%') desc,   -- then any substring
    word_similarity(q.nq, p.normalized_name) desc,       -- then fuzzy closeness
    p.is_legend desc                                     -- legend tiebreak
  limit lim;
$$;

-- ── World Cup: nation search over the 48 teams ─────────────────────────
create or replace function public.search_wc_teams(query text, lim int default 15)
returns table (
  lens_wc_team_id uuid, country_name text, normalized_name text,
  badge_url text, colour_primary text, fifa_code text
)
language sql
security invoker
stable
set search_path = public, extensions
as $$
  select
    t.lens_wc_team_id, t.country_name, t.normalized_name,
    t.badge_url, t.colour_primary, t.fifa_code
  from wc_teams t
  cross join (select unaccent(lower(query)) as nq) q
  where t.normalized_name ilike '%' || q.nq || '%'
     or t.fifa_code ilike '%' || q.nq || '%'
     or word_similarity(q.nq, t.normalized_name) > 0.3
  order by
    (t.fifa_code ilike q.nq) desc,                       -- exact FIFA code first
    (t.normalized_name ilike q.nq || '%') desc,
    (t.normalized_name ilike '%' || q.nq || '%') desc,
    word_similarity(q.nq, t.normalized_name) desc,
    t.country_name asc
  limit lim;
$$;

-- ── EPL: redefine existing RPCs with the same fuzzy model ──────────────
-- Return shapes unchanged; SECURITY DEFINER preserved (joins non-anon tables).
create or replace function public.search_players(query text, lim int default 20)
returns table (
  lens_player_id uuid, name text, normalized_name text,
  "position" text, photo_url text, team_name text, badge_url text,
  overall_rating_ws double precision
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    p.lens_player_id, p.name, p.normalized_name, p."position", p.photo_url,
    t.name as team_name, t.badge_url, ws.overall_rating_ws
  from players p
  cross join (select unaccent(lower(query)) as nq) q
  left join teams t on t.lens_team_id = p.current_team_id
  left join player_external_ids pei_ws
    on pei_ws.lens_player_id = p.lens_player_id and pei_ws.provider = 'whoscored'
  left join raw_whoscored_player_profiles ws
    on ws.player_id_ws = pei_ws.external_id
  where p.normalized_name ilike '%' || q.nq || '%'
     or word_similarity(q.nq, p.normalized_name) > 0.3
  order by
    (p.normalized_name ilike q.nq || '%') desc,
    (p.normalized_name ilike '%' || q.nq || '%') desc,
    word_similarity(q.nq, p.normalized_name) desc,
    ws.overall_rating_ws desc nulls last
  limit lim;
$$;

create or replace function public.search_teams(query text, lim int default 10)
returns table (
  lens_team_id uuid, name text, normalized_name text,
  badge_url text, league text, colour_primary text
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select
    t.lens_team_id, t.name, t.normalized_name, t.badge_url, t.league, t.colour_primary
  from teams t
  cross join (select unaccent(lower(query)) as nq) q
  where t.normalized_name ilike '%' || q.nq || '%'
     or word_similarity(q.nq, t.normalized_name) > 0.3
  order by
    (t.normalized_name ilike q.nq || '%') desc,
    (t.normalized_name ilike '%' || q.nq || '%') desc,
    word_similarity(q.nq, t.normalized_name) desc,
    t.name asc
  limit lim;
$$;

grant execute on function public.search_wc_players(text, int) to anon, authenticated;
grant execute on function public.search_wc_teams(text, int) to anon, authenticated;
grant execute on function public.search_players(text, int) to anon, authenticated;
grant execute on function public.search_teams(text, int) to anon, authenticated;
