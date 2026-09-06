-- get_fpl_players_by_element_ids: return the club's primary colour.
--
-- For the squad card's colour wash. The card carries a top-to-bottom gradient
-- in the club's own colour behind the player's cutout, which needs a hex per
-- pick and has nowhere else to get one: `raw_fpl_teams` carries FPL's names and
-- codes but no branding, and the pitch's only saturation until now was
-- `--league-primary`, which is one colour for the whole competition.
--
-- FREE, because the join already exists. `teams tm` is joined for `badge_url`
-- via `team_external_ids`, so this reads another column off a row already in
-- hand — no new join, no new plan.
--
-- NULLABLE, and the caller must handle that. The left joins mean a club we
-- have not bridged onto a `teams` row yields null, as does a bridged club whose
-- `colour_primary` was never filled in. All 20 current PL clubs resolve today;
-- a promoted club on the morning after the fixture release may not, and a card
-- that renders a `null` into a gradient stop produces an invalid CSS value that
-- takes the whole background down rather than just the wash.
--
-- NOT LEGIBILITY-CORRECTED HERE. Four clubs are `#FFFFFF` (Fulham, Leeds,
-- Newcastle, Spurs) and Coventry is `#77bbff`; a white wash is a glare in dark
-- mode and invisible in light. That correction is `lightenIfVisible()` in
-- lib/utils/match-colors.ts, and it belongs at the display edge, not here —
-- the same raw hex feeds badges and shot maps, which want it untouched.
--
-- Appended at the END of the return table, after 0118's `fpl_team_code`.
-- DROP then CREATE because Postgres will not change a return type in place;
-- the drop takes the GRANT with it, hence the re-grant.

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
  fpl_team_code integer, team_colour text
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
         e.fpl_team_code, tm.colour_primary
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
