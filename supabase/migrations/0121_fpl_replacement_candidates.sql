-- get_fpl_replacement_candidates: who could replace this player.
--
-- The read behind the replacement-suggestions table
-- (frontend/FPL_REPLACEMENT_SUGGESTIONS_PLAN.md). Given a position and a price
-- ceiling, return every player in the game who fits, with every number FPL
-- publishes about him and two per-gameweek series for the trend lines.
--
--
-- THE RETURN SHAPE IS get_fpl_players_by_element_ids' SHAPE, EXTENDED.
--
-- Columns 1..37 are exactly that function's columns, in its order, so
-- `FplCandidateRow extends FplSquadPlayerRow` on the TypeScript side is a true
-- statement rather than a coincidence that has to be maintained by hand. 0117
-- set that property up deliberately and 0118/0119 preserved it by appending;
-- this does the same. If you add a column to that function, add it here in the
-- same place.
--
--
-- WHY p_position IS REQUIRED AND HAS NO "ALL" MODE.
--
-- An FPL transfer is strictly like-for-like: a goalkeeper can only become a
-- goalkeeper. A null position here could therefore only ever be a caller bug,
-- and a defaulted null turns that bug into 600 rows returned instead of an
-- error raised. Compare get_fpl_player_pool, where a null position is a real
-- browse case and correctly defaulted.
--
--
-- WHY THE SERIES COME FROM raw_fpl_element_history AND NOT fpl_player_daily.
--
-- The ask is a trend "from the beginning of the season to the current
-- gameweek", and that is per-GAMEWEEK data. fpl_player_daily is per DAY and
-- only reaches back to whenever the nightly job first ran, so on a table
-- started in September it cannot show August at all.
-- raw_fpl_element_history carries `round`, `value` (price in tenths as at that
-- gameweek) and `selected` (the manager COUNT) from GW1 regardless.
--
-- AGGREGATED BY ROUND, NOT PER FIXTURE. The table's grain is one row per
-- player per FIXTURE, so a double gameweek yields two rows with the same
-- `round` — which would put two points on one x position and draw a vertical
-- spike through the chart. `max()` within the round collapses that. The two
-- rows carry end-of-round snapshots and agree in practice, so max() is a
-- tie-break rather than a choice.
--
-- OWNERSHIP IS THE RAW `selected` COUNT, NOT A PERCENTAGE. Turning it into one
-- needs the total player population as at that gameweek, and
-- fpl_game_daily.total_players is stored per day — pairing the two means
-- guessing which day a gameweek "is". The chart exists to show the SHAPE; the
-- current percentage is its own column right beside it.
--
-- Both series are `[]` and never null, so the caller maps without a guard.
--
--
-- NO AVAILABILITY OR MINUTES FILTER, deliberately. The table sorts on every
-- column, so an unavailable player is one click from the bottom and is
-- meanwhile visible as the thing he is: a cheap route to a price you could not
-- otherwise reach. Filtering him out server-side removes a decision the reader
-- is better placed to make. `status` and `chance_next` are returned so the row
-- can say so.

create or replace function public.get_fpl_replacement_candidates(
  p_position            text,
  p_max_price           numeric,
  p_exclude_element_ids integer[] default '{}',
  p_max_event           integer default null
)
returns table (
  -- ── get_fpl_players_by_element_ids' columns, in its order ──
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
  fpl_team_code integer, team_colour text,
  -- ── new here: the 0120 columns ──
  influence numeric, creativity numeric, threat numeric, ict_index numeric,
  expected_goals_conceded numeric,
  clean_sheets integer, goals_conceded integer, own_goals integer,
  penalties_saved integer, penalties_missed integer,
  yellow_cards integer, red_cards integer, saves integer,
  bonus integer, bps integer,
  -- ── new here: price movement, in £m like `price` and never in tenths ──
  cost_change_event numeric, cost_change_start numeric,
  -- ── new here: the trend series ──
  price_series jsonb, ownership_series jsonb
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
         e.fpl_team_code, tm.colour_primary,
         e.influence, e.creativity, e.threat, e.ict_index,
         e.expected_goals_conceded,
         e.clean_sheets, e.goals_conceded, e.own_goals,
         e.penalties_saved, e.penalties_missed,
         e.yellow_cards, e.red_cards, e.saves,
         e.bonus, e.bps,
         -- Divided by 10 like `price`, and for the reason given at the top of
         -- 0109: an undivided integer that looks like money is a bug waiting
         -- to be rendered. -3 tenths is -0.3, and it is signed.
         (e.cost_change_event / 10.0)::numeric(4,1),
         (e.cost_change_start / 10.0)::numeric(4,1),
         hs.price_series, hs.ownership_series
  from raw_fpl_elements e
  join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
  join raw_fpl_element_types et on et.element_type = e.element_type
  left join player_external_ids x
    on x.provider = 'fpl' and x.external_id = e.fpl_code::text
  left join players p on p.lens_player_id = x.lens_player_id
  left join team_external_ids tx
    on tx.provider = 'fpl' and tx.external_id = e.fpl_team_code::text
  left join teams tm on tm.lens_team_id = tx.lens_team_id
  -- The single next fixture, identical to the squad function's lateral so the
  -- two rows carry the same meaning in the same column.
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
  -- Both series in ONE lateral over one scan of the history rows. Two laterals
  -- would read the same rows twice to build two aggregates of them.
  -- Uses idx_fpl_el_hist_code (fpl_code, round).
  left join lateral (
    select
      coalesce(jsonb_agg(jsonb_build_object('e', r.round, 'v', r.price)
                         order by r.round), '[]'::jsonb) as price_series,
      coalesce(jsonb_agg(jsonb_build_object('e', r.round, 'v', r.owned)
                         order by r.round), '[]'::jsonb) as ownership_series
    from (
      select h.round,
             (max(h.value) / 10.0)::numeric(4,1) as price,
             max(h.selected)                     as owned
      from raw_fpl_element_history h
      where h.fpl_code = e.fpl_code
        and h.round is not null
        and (p_max_event is null or h.round <= p_max_event)
      group by h.round
    ) r
  ) hs on true
  where et.singular_name_short = p_position
    and (p_max_price is null or (e.now_cost / 10.0) <= p_max_price)
    -- `<> all(...)`, not `not (... = any(...))`: a null array makes the second
    -- form evaluate to null and silently drop every row. coalesce belts it.
    and e.fpl_element_id <> all(coalesce(p_exclude_element_ids, '{}'))
  -- Deterministic to the last tie-break. The client re-sorts on every column,
  -- and a server order that varies between two identical requests makes an
  -- unstable sort look like a rendering bug.
  order by e.total_points desc, e.now_cost, e.web_name;
$$;


-- BOTH roles. This page is reachable only when signed in, so an anon-only
-- grant would fail for 100% of its real traffic while testing fine in an
-- incognito window -- the note in 0117 has the history.
grant execute on function
  public.get_fpl_replacement_candidates(text, numeric, integer[], integer)
  to anon, authenticated;
