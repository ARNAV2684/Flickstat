-- get_fpl_players_by_element_ids: return the club's stable FPL code.
--
-- AN OMISSION IN 0117, found while wiring the squad view up.
--
-- 0117 added `fpl_team_code` to get_fpl_fixture_ticker specifically so the
-- fixture pill could join a squad to its fixtures on a code rather than on a
-- club name — and then did not return that code from the squad function, which
-- left the join with nothing to match on but `club`.
--
-- A name join would in fact have worked: both functions read `club` from
-- raw_fpl_teams.name, the same column of the same table, so the strings are
-- identical by construction today. It is still the wrong thing to write down.
-- The moment either side starts sourcing its club label from anywhere else —
-- teams.name, a display override, a short name — the join silently returns
-- nothing for the clubs whose spellings differ, which is precisely how the FPL
-- fixture bridge came to match 60 of 380 before it was rewritten to resolve
-- both sides to ids.
--
-- Appended at the END of the return table, so the property 0117 set up still
-- holds: columns 3..n-1 are exactly get_fpl_player_pool's columns, in its
-- order, and a caller can type the pool row once and extend it.
--
-- DROP then CREATE because Postgres will not change a return type in place;
-- arguments are unchanged, and the drop takes the GRANT with it, hence the
-- re-grant at the bottom. Nothing consumes this function yet, so the change is
-- free — which is the reason to make it now rather than after Phase 5.

drop function if exists public.get_fpl_players_by_element_ids(integer[]);

create function public.get_fpl_players_by_element_ids(
  p_element_ids integer[]
)
returns table (
  fpl_element_id integer, fpl_code bigint,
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
  next_opponent text, next_is_home boolean, next_difficulty integer,
  fpl_team_code integer
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select e.fpl_element_id, e.fpl_code,
         p.lens_player_id,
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
         nf.opponent, nf.is_home, nf.difficulty,
         e.fpl_team_code
  from raw_fpl_elements e
  join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
  join raw_fpl_element_types et on et.element_type = e.element_type
  left join player_external_ids x
    on x.provider = 'fpl' and x.external_id = e.fpl_code::text
  left join players p on p.lens_player_id = x.lens_player_id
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
  where e.fpl_element_id = any(p_element_ids)
  order by et.element_type, e.total_points desc, e.web_name;
$$;

grant execute on function public.get_fpl_players_by_element_ids(integer[]) to anon, authenticated;
