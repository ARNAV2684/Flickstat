-- get_fpl_replacement_candidates (0150) + the four "Suggested in" inputs.
--
-- The team page's player rail shows up to five "Suggested in" replacements.
-- Who makes that list is decided by ONE composite number built from four
-- signals -- net transfers this gameweek, form, points over the last three
-- gameweeks, and how kind the next three gameweeks' fixtures are. This
-- migration computes the four INPUTS; the weights, the threshold and the
-- composite itself live in frontend/lib/utils/fpl-suggest.ts, so tuning them
-- never needs a migration.
--
-- Unchanged from 0150 except:
--   * a new `pool` CTE (marked SUGGEST) and a join to it in the final select,
--   * five columns appended to the return shape, AFTER `ownership_series` and
--     BEFORE the three window aggregates, which the client strips by name.
--
-- Columns 1..37 are still `get_fpl_players_by_element_ids`' columns in its
-- order (0121), so `FplCandidateRow extends FplSquadPlayerRow` still holds.
--
--
-- THE PERCENTILES ARE OVER THE WHOLE POSITION, BEFORE THE PRICE FILTER.
--
-- `filtered` is one price band. Ranking inside it would make the best of a
-- weak £4.5m band look like the best in the game, and the affordable and
-- stretch bands would score the same player differently. `pool` ranks every
-- player in `p_position` instead, ignoring price, exclusions and the id pin,
-- so a percentile means the same thing in every band and every call.
--
--
-- WHO IS RANKED AT ALL. Players under 90 minutes this season get NULL for all
-- four -- one 20-minute cameo and a haul must not read as "top form". They
-- are excluded from the ranking itself (the `qualified` partition), so they
-- don't dilute everyone else's percentile either.
--
--
-- THE FOUR INPUTS:
--
--   pct_net_transfers    transfers_in_event - transfers_out_event, FPL's live
--                        figure for ITS current gameweek (raw_fpl_elements).
--   pct_form             FPL's `form`.
--   pct_points_last3     `points_last3`, below.
--   pct_fixtures_next3   mean per-gameweek EASE over the three gameweeks after
--                        the viewed one (p_event_from .. +2), where a
--                        gameweek's ease is (6 - its mean difficulty) plus 0.5
--                        for every fixture beyond the first (a double), and a
--                        blank gameweek scores 1 -- the same as one fixture of
--                        difficulty 5. Only gameweeks that exist this season
--                        count, so GW37 looks at one gameweek and GW38 at none
--                        (NULL), rather than inventing blanks past the end.
--
-- `points_last3` is the raw number behind the third: total_points summed over
-- the three most recent ROUNDS up to and including the viewed gameweek. Summed
-- by round, so both halves of a double count. It comes from
-- raw_fpl_element_history, which a WEEKLY sweep fills -- it can trail the live
-- game by up to a week, which is why it is a percentile input and not a
-- headline number.
--
-- percent_rank() is 0 for the lowest and 1 for the highest; ties share a rank.
-- A position with a single qualified player ranks him 0, which is correct: one
-- player is not evidence of anything.

drop function if exists public.get_fpl_replacement_candidates(
  text, numeric, numeric, integer[], integer[], integer, integer, integer,
  text, text, integer, integer);

create function public.get_fpl_replacement_candidates(
  p_position            text,
  p_max_price           numeric   default null,
  p_min_price           numeric   default null,
  p_exclude_element_ids integer[] default '{}',
  p_element_ids         integer[] default null,
  p_max_event           integer   default null,
  p_event_from          integer   default null,
  p_event_to            integer   default null,
  p_sort                text      default 'total_points',
  p_direction           text      default 'desc',
  p_limit               integer   default 20,
  p_offset              integer   default 0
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
  fpl_team_code integer, team_colour text,
  influence numeric, creativity numeric, threat numeric, ict_index numeric,
  expected_goals_conceded numeric,
  clean_sheets integer, goals_conceded integer, own_goals integer,
  penalties_saved integer, penalties_missed integer,
  yellow_cards integer, red_cards integer, saves integer,
  bonus integer, bps integer,
  cost_change_event numeric, cost_change_start numeric,
  price_series jsonb, ownership_series jsonb,
  points_last3 integer,
  pct_net_transfers numeric, pct_form numeric,
  pct_points_last3 numeric, pct_fixtures_next3 numeric,
  total_count bigint, price_min numeric, price_max numeric
)
language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_sort text;
  v_dir  text;
begin
  -- THE WHITELIST -- see 0124. p_sort is interpolated as an identifier.
  v_sort := case when p_sort in (
      'price', 'cost_change_event', 'cost_change_start', 'price_trend',
      'ownership', 'ownership_trend', 'transfers_in_event', 'transfers_out_event',
      'total_points', 'form', 'points_per_game', 'goals', 'assists', 'bonus', 'bps',
      'expected_goals', 'expected_assists', 'expected_goal_involvements',
      'expected_goals_conceded',
      'influence', 'creativity', 'threat', 'ict_index',
      'defensive_contribution', 'clean_sheets', 'goals_conceded', 'saves',
      'minutes', 'starts', 'fixtures'
    ) then p_sort else 'total_points' end;

  v_dir := case when lower(coalesce(p_direction, '')) = 'asc' then 'asc' else 'desc' end;

  return query execute format($q$
    with filtered as (
      select
        e.fpl_element_id                           as id,
        e.fpl_code                                 as code,
        e.web_name                                 as web_name,
        (e.now_cost / 10.0)::numeric(4,1)          as price,
        (e.cost_change_event / 10.0)::numeric(4,1) as cost_change_event,
        (e.cost_change_start / 10.0)::numeric(4,1) as cost_change_start,
        tr.price_trend                             as price_trend,
        e.selected_by_percent                      as ownership,
        tr.ownership_trend                         as ownership_trend,
        e.transfers_in_event                       as transfers_in_event,
        e.transfers_out_event                      as transfers_out_event,
        e.total_points                             as total_points,
        e.form                                     as form,
        e.points_per_game                          as points_per_game,
        e.goals_scored                             as goals,
        e.assists                                  as assists,
        e.bonus                                    as bonus,
        e.bps                                      as bps,
        e.expected_goals                           as expected_goals,
        e.expected_assists                         as expected_assists,
        e.expected_goal_involvements               as expected_goal_involvements,
        e.expected_goals_conceded                  as expected_goals_conceded,
        e.influence                                as influence,
        e.creativity                               as creativity,
        e.threat                                   as threat,
        e.ict_index                                as ict_index,
        e.defensive_contribution                   as defensive_contribution,
        e.clean_sheets                             as clean_sheets,
        e.goals_conceded                           as goals_conceded,
        e.saves                                    as saves,
        e.minutes                                  as minutes,
        e.starts                                   as starts,
        fx.run                                     as fixtures,
        e.now_cost                                 as now_cost
      from raw_fpl_elements e
      join raw_fpl_element_types et on et.element_type = e.element_type
      left join lateral (
        select
          case when min(agg.round) = max(agg.round) then null
               else max(agg.price) filter (where agg.round = agg.hi)
                    - max(agg.price) filter (where agg.round = agg.lo) end as price_trend,
          case when min(agg.round) = max(agg.round) then null
               else max(agg.owned) filter (where agg.round = agg.hi)
                    - max(agg.owned) filter (where agg.round = agg.lo) end as ownership_trend
        from (
          select h.round,
                 (max(h.value) / 10.0)::numeric(4,1) as price,
                 max(h.selected)                     as owned,
                 min(h.round) over ()                as lo,
                 max(h.round) over ()                as hi
          from raw_fpl_element_history h
          where h.fpl_code = e.fpl_code
            and h.season_start_year = fpl_current_season()
            and h.round is not null
            and ($6::integer is null or h.round <= $6::integer)
          group by h.round
        ) agg
      ) tr on true
      left join lateral (
        select avg(case when f.team_h_code = e.fpl_team_code
                        then f.team_h_difficulty else f.team_a_difficulty end)::numeric as run
        from raw_fpl_fixtures f
        where e.fpl_team_code in (f.team_h_code, f.team_a_code)
          and f.season_start_year = fpl_current_season()
          and $7::integer is not null and $8::integer is not null
          and f.event_id between $7::integer and $8::integer
      ) fx on true
      where et.singular_name_short = $1::text
        and ($2::numeric is null or (e.now_cost / 10.0) <= $2::numeric)
        and ($3::numeric is null or (e.now_cost / 10.0) >  $3::numeric)
        and e.fpl_element_id <> all(coalesce($4::integer[], '{}'))
        and ($5::integer[] is null or e.fpl_element_id = any($5::integer[]))
    ),
    ranked as (
      select f.*,
             row_number() over (
               order by %1$I %2$s nulls last, f.total_points desc, f.now_cost, f.web_name
             ) as rn,
             count(*)             over () as total_count,
             min(f.price)         over () as price_min,
             max(f.price)         over () as price_max
      from filtered f
    ),
    page as (
      select * from ranked
      where rn > $10::integer and rn <= $10::integer + $9::integer
    ),
    -- SUGGEST: every player in the position, no price/exclusion/id filter.
    -- See the header for why the ranking must not see the price band.
    last_round as (
      select coalesce(
               $6::integer,
               (select max(h.round) from raw_fpl_element_history h
                 where h.season_start_year = fpl_current_season())
             ) as hi
    ),
    next_events as (
      select ev.event_id
      from raw_fpl_events ev
      where ev.season_start_year = fpl_current_season()
        and $7::integer is not null
        and ev.event_id between $7::integer and $7::integer + 2
    ),
    pool_raw as (
      select
        e.fpl_element_id                                          as id,
        coalesce(e.minutes, 0) >= 90                              as qualified,
        coalesce(e.transfers_in_event, 0)
          - coalesce(e.transfers_out_event, 0)                    as net_transfers,
        coalesce(e.form, 0)                                       as form,
        coalesce(p3.pts, 0)                                       as points_last3,
        f3.ease                                                   as fixtures_ease
      from raw_fpl_elements e
      join raw_fpl_element_types et on et.element_type = e.element_type
      cross join last_round lr
      -- Uses idx_fpl_el_hist_code (fpl_code, season_start_year, round).
      left join lateral (
        select sum(h.total_points)::integer as pts
        from raw_fpl_element_history h
        where h.fpl_code = e.fpl_code
          and h.season_start_year = fpl_current_season()
          and lr.hi is not null
          and h.round between lr.hi - 2 and lr.hi
      ) p3 on true
      left join lateral (
        select avg(gw.ease)::numeric as ease
        from (
          select ne.event_id,
                 case when count(f.fixture_id) = 0 then 1.0
                      else (6 - avg(case when f.team_h_code = e.fpl_team_code
                                         then f.team_h_difficulty
                                         else f.team_a_difficulty end))
                           + 0.5 * (count(f.fixture_id) - 1)
                 end as ease
          from next_events ne
          left join raw_fpl_fixtures f
            on f.event_id = ne.event_id
           and f.season_start_year = fpl_current_season()
           and e.fpl_team_code in (f.team_h_code, f.team_a_code)
          group by ne.event_id
        ) gw
      ) f3 on true
      where et.singular_name_short = $1::text
    ),
    pool as (
      select
        pr.id,
        pr.points_last3,
        case when pr.qualified then percent_rank() over (
          partition by pr.qualified order by pr.net_transfers) end  as pct_net_transfers,
        case when pr.qualified then percent_rank() over (
          partition by pr.qualified order by pr.form) end           as pct_form,
        case when pr.qualified then percent_rank() over (
          partition by pr.qualified order by pr.points_last3) end   as pct_points_last3,
        case when pr.qualified and pr.fixtures_ease is not null then percent_rank() over (
          partition by pr.qualified, (pr.fixtures_ease is null)
          order by pr.fixtures_ease) end                             as pct_fixtures_next3
      from pool_raw pr
    )
    select pg.id, pg.code,
           p.lens_player_id,
           replace(p.normalized_name, ' ', '-'),
           p.name, e.web_name, p.photo_url,
           t.name, t.short_name, tm.badge_url,
           et.singular_name_short,
           pg.price,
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
           pg.cost_change_event, pg.cost_change_start,
           hs.price_series, hs.ownership_series,
           sp.points_last3,
           sp.pct_net_transfers::numeric(5,4),
           sp.pct_form::numeric(5,4),
           sp.pct_points_last3::numeric(5,4),
           sp.pct_fixtures_next3::numeric(5,4),
           pg.total_count, pg.price_min, pg.price_max
    from page pg
    join raw_fpl_elements e on e.fpl_element_id = pg.id
    join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
    join raw_fpl_element_types et on et.element_type = e.element_type
    left join pool sp on sp.id = pg.id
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
    -- Uses idx_fpl_el_hist_code (fpl_code, season_start_year, round).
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
          and h.season_start_year = fpl_current_season()
          and h.round is not null
          and ($6::integer is null or h.round <= $6::integer)
        group by h.round
      ) r
    ) hs on true
    order by pg.rn
  $q$, v_sort, v_dir)
  using p_position, p_max_price, p_min_price, p_exclude_element_ids,
        p_element_ids, p_max_event, p_event_from, p_event_to,
        p_limit, p_offset;
end;
$fn$;


-- BOTH roles, as 0124: the page is signed-in only, so anon-only would fail all
-- real traffic. Re-granted because the function was dropped, not replaced.
grant execute on function
  public.get_fpl_replacement_candidates(
    text, numeric, numeric, integer[], integer[], integer, integer, integer,
    text, text, integer, integer)
  to anon, authenticated;
