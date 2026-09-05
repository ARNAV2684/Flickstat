-- FPL read layer — the only way the site sees FPL data.
--
-- The raw_fpl_* tables are RLS-enabled with NO policies (see 0106), matching
-- the club raw layer: service-role writes and reads, nothing exposed to anon
-- or authenticated. So every frontend read goes through a SECURITY DEFINER
-- function here, exactly as the rest of the club flow already does. Before
-- this migration there were 13 FPL tables and zero RPCs, which meant a fully
-- stocked database that no page could render a single row from.
--
--
-- EVERY PLAYER-SHAPED RPC RETURNS lens_player_id AND A SLUG.
--
-- That is the point of having bridged FPL onto canonical identity at all. An
-- FPL price-riser list where each row links into our own player page — with
-- his shot map, heat map and percentile radar — is a thing no other FPL site
-- can build. Return the FPL fields alone and the bridge was pointless.
--
-- The join is LEFT: the ~13 FPL players with no canonical identity (academy
-- names Transfermarkt does not carry) still appear, with a null lens id. They
-- are real players in the game and hiding them would be a lie; the caller
-- renders them without a link.
--
--
-- PRICES ARE numeric(4,1), NOT BARE numeric.
--
-- FPL stores tenths as an integer (56 = £5.6m). Dividing by 10.0 yields an
-- unconstrained numeric that carries full float scale into JSON —
-- 5.6000000000000000 — and every caller would have to remember to round.
-- Pinning the scale makes the API return 5.6. Four digits is ample.
--
--
-- `position` is RESERVED inside a RETURNS TABLE clause, hence position_short.


-- ─── Injuries and doubts — the injury record ────────────────────────────────
-- status: a available, d doubtful, i injured, s suspended, u unavailable.
--
-- Ordered by ownership: an injury to a widely-owned player matters to more
-- managers than one to a reserve. Note the default threshold of 0 is
-- deliberate — managers sell injured players fast, so ownership among
-- unavailable players tops out around 4.5%, and a 5% floor returns nothing.
create or replace function public.get_fpl_injury_list(p_min_ownership numeric default 0)
returns table (
  lens_player_id uuid, slug text, player_name text, web_name text,
  club text, position_short text, price numeric,
  status text, news text, news_added timestamptz,
  chance_next integer, ownership numeric
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select p.lens_player_id,
         replace(p.normalized_name, ' ', '-'),
         p.name, e.web_name,
         t.name, et.singular_name_short,
         (e.now_cost / 10.0)::numeric(4,1),
         e.status, e.news, e.news_added,
         e.chance_of_playing_next_round, e.selected_by_percent
  from raw_fpl_elements e
  join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
  join raw_fpl_element_types et on et.element_type = e.element_type
  left join player_external_ids x
    on x.provider = 'fpl' and x.external_id = e.fpl_code::text
  left join players p on p.lens_player_id = x.lens_player_id
  where e.status <> 'a'
    and coalesce(e.selected_by_percent, 0) >= p_min_ownership
  order by e.selected_by_percent desc nulls last, e.web_name;
$$;


-- ─── Price changes ──────────────────────────────────────────────────────────
-- Reads the append-only change log, so it answers "who moved, when, and by
-- how much" rather than "what does he cost now", which raw_fpl_elements
-- already holds. This is only answerable because the nightly pipeline records
-- transitions — bootstrap-static itself has no history.
create or replace function public.get_fpl_price_changes(p_days integer default 7)
returns table (
  lens_player_id uuid, slug text, player_name text, web_name text,
  club text, position_short text,
  old_price numeric, new_price numeric, delta numeric,
  changed_at timestamptz, event_id integer, ownership numeric
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select p.lens_player_id,
         replace(p.normalized_name, ' ', '-'),
         p.name, e.web_name,
         t.name, et.singular_name_short,
         (c.old_cost / 10.0)::numeric(4,1), (c.new_cost / 10.0)::numeric(4,1),
         (c.delta / 10.0)::numeric(4,1),
         c.changed_at, c.event_id, e.selected_by_percent
  from fpl_price_changes c
  join raw_fpl_elements e on e.fpl_code = c.fpl_code
  join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
  join raw_fpl_element_types et on et.element_type = e.element_type
  left join player_external_ids x
    on x.provider = 'fpl' and x.external_id = e.fpl_code::text
  left join players p on p.lens_player_id = x.lens_player_id
  where c.changed_at >= now() - make_interval(days => p_days)
  order by c.changed_at desc, c.delta desc;
$$;


-- ─── Fixture ticker ─────────────────────────────────────────────────────────
-- FPL's own difficulty ratings over a gameweek window, one row per club per
-- fixture so the caller can pivot or average as it likes rather than being
-- handed a pre-baked shape.
--
-- Defaults to the next six gameweeks from the first unfinished one, so a
-- caller that passes nothing still gets something sensible after the season
-- has started.
create or replace function public.get_fpl_fixture_ticker(
  p_from_event integer default null,
  p_to_event   integer default null
)
returns table (
  club text, short_name text, event_id integer,
  opponent text, is_home boolean, difficulty integer,
  kickoff_time timestamptz
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  with bounds as (
    select coalesce(p_from_event,
             (select min(event_id) from raw_fpl_events where coalesce(finished,false) = false)
           ) as lo,
           coalesce(p_to_event,
             coalesce(p_from_event,
               (select min(event_id) from raw_fpl_events where coalesce(finished,false) = false)
             ) + 5
           ) as hi
  )
  select t.name, t.short_name, f.event_id,
         opp.name,
         (f.team_h_code = t.fpl_team_code),
         case when f.team_h_code = t.fpl_team_code
              then f.team_h_difficulty else f.team_a_difficulty end,
         f.kickoff_time
  from raw_fpl_fixtures f
  cross join bounds b
  join raw_fpl_teams t on t.fpl_team_code in (f.team_h_code, f.team_a_code)
  join raw_fpl_teams opp
    on opp.fpl_team_code = case when f.team_h_code = t.fpl_team_code
                                then f.team_a_code else f.team_h_code end
  where f.event_id between b.lo and b.hi
  order by t.name, f.event_id;
$$;


-- ─── Set-piece takers ───────────────────────────────────────────────────────
-- order 1 = first choice. Null for most players, which is exactly why this
-- filters rather than returning everyone: it answers "who actually has the
-- duty", the question behind most cheap-midfielder decisions.
create or replace function public.get_fpl_set_piece_takers()
returns table (
  lens_player_id uuid, slug text, player_name text, web_name text,
  club text, position_short text, price numeric,
  penalties_order integer, freekicks_order integer, corners_order integer,
  ownership numeric
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select p.lens_player_id,
         replace(p.normalized_name, ' ', '-'),
         p.name, e.web_name,
         t.name, et.singular_name_short,
         (e.now_cost / 10.0)::numeric(4,1),
         e.penalties_order, e.direct_freekicks_order,
         e.corners_and_indirect_freekicks_order,
         e.selected_by_percent
  from raw_fpl_elements e
  join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
  join raw_fpl_element_types et on et.element_type = e.element_type
  left join player_external_ids x
    on x.provider = 'fpl' and x.external_id = e.fpl_code::text
  left join players p on p.lens_player_id = x.lens_player_id
  where e.penalties_order is not null
     or e.direct_freekicks_order is not null
     or e.corners_and_indirect_freekicks_order is not null
  order by t.name,
           coalesce(e.penalties_order, 99),
           coalesce(e.corners_and_indirect_freekicks_order, 99);
$$;


-- Granted to BOTH roles. Granting only anon is what made every signed-in user
-- see zero rows until migration 0016 went round fixing it.
grant execute on function public.get_fpl_injury_list(numeric)             to anon, authenticated;
grant execute on function public.get_fpl_price_changes(integer)           to anon, authenticated;
grant execute on function public.get_fpl_fixture_ticker(integer, integer) to anon, authenticated;
grant execute on function public.get_fpl_set_piece_takers()               to anon, authenticated;
