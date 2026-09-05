-- The workhorse FPL read: every player with what a browse/filter/compare UI
-- needs, in one round trip.
--
-- 0109 added four narrow lists (injuries, prices, fixtures, set pieces). None
-- of them is the table a fantasy page is actually built around, which meant
-- the read layer looked complete while the main view was still unbuildable.
--
-- Carries photo_url and badge_url so a row renders without a second query,
-- and lens_player_id + slug so it links into our own player pages.
--
-- next_opponent / next_difficulty come from a lateral over the first
-- unfinished fixture. That is the single most common thing a caller wants
-- beside a player row, and leaving every caller to re-join raw_fpl_fixtures
-- would guarantee each does it slightly differently.
--
-- Filters are SQL-side on purpose: a "cheap defenders who actually play" view
-- should not ship 650 rows to the browser to discard 600.
create or replace function public.get_fpl_player_pool(
  p_position   text    default null,   -- GKP DEF MID FWD
  p_max_price  numeric default null,
  p_min_minutes integer default 0,
  p_available_only boolean default false
)
returns table (
  lens_player_id uuid, slug text, player_name text, web_name text, photo_url text,
  club text, club_short text, badge_url text,
  position_short text, price numeric,
  total_points integer, form numeric, points_per_game numeric,
  minutes integer, starts integer,
  goals integer, assists integer,
  expected_goals numeric, expected_assists numeric, expected_goal_involvements numeric,
  defensive_contribution integer,
  ownership numeric, transfers_in_event integer, transfers_out_event integer,
  status text, news text, chance_next integer,
  penalties_order integer, freekicks_order integer, corners_order integer,
  next_opponent text, next_is_home boolean, next_difficulty integer
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select p.lens_player_id,
         replace(p.normalized_name, ' ', '-'),
         p.name, e.web_name, p.photo_url,
         t.name, t.short_name, tm.badge_url,
         et.singular_name_short,
         (e.now_cost / 10.0)::numeric(4,1),
         e.total_points, e.form, e.points_per_game,
         e.minutes, e.starts,
         e.goals_scored, e.assists,
         e.expected_goals, e.expected_assists, e.expected_goal_involvements,
         e.defensive_contribution,
         e.selected_by_percent, e.transfers_in_event, e.transfers_out_event,
         e.status, e.news, e.chance_of_playing_next_round,
         e.penalties_order, e.direct_freekicks_order,
         e.corners_and_indirect_freekicks_order,
         nf.opponent, nf.is_home, nf.difficulty
  from raw_fpl_elements e
  join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
  join raw_fpl_element_types et on et.element_type = e.element_type
  left join player_external_ids x
    on x.provider = 'fpl' and x.external_id = e.fpl_code::text
  left join players p on p.lens_player_id = x.lens_player_id
  -- Canonical team, for the badge: FPL ships no artwork of its own.
  left join team_external_ids tx
    on tx.provider = 'fpl' and tx.external_id = e.fpl_team_code::text
  left join teams tm on tm.lens_team_id = tx.lens_team_id
  left join lateral (
    select opp.name as opponent,
           (f.team_h_code = e.fpl_team_code) as is_home,
           case when f.team_h_code = e.fpl_team_code
                then f.team_h_difficulty else f.team_a_difficulty end as difficulty
    from raw_fpl_fixtures f
    join raw_fpl_teams opp
      on opp.fpl_team_code = case when f.team_h_code = e.fpl_team_code
                                  then f.team_a_code else f.team_h_code end
    where e.fpl_team_code in (f.team_h_code, f.team_a_code)
      and coalesce(f.finished, false) = false
    order by f.event_id
    limit 1
  ) nf on true
  where (p_position is null or et.singular_name_short = p_position)
    and (p_max_price is null or e.now_cost <= p_max_price * 10)
    and coalesce(e.minutes, 0) >= p_min_minutes
    and (not p_available_only or e.status = 'a')
  order by e.total_points desc, e.selected_by_percent desc nulls last;
$$;

grant execute on function public.get_fpl_player_pool(text, numeric, integer, boolean)
  to anon, authenticated;
