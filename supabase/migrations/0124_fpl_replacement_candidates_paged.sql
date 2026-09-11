-- get_fpl_replacement_candidates: ONE PAGE of who could replace this player.
--
-- Replaces the whole-list version from 0121. That one answered "every
-- candidate for this position under this price" in a single row set -- 60 to
-- 100 rows, each carrying two full-season jsonb series -- and the table then
-- sorted and sliced it in the browser. This one answers "rows 21 to 40 of that
-- list, ordered by threat descending", so a page is fetched when the reader
-- asks for it and never before.
--
--
-- THE SORT MOVED HERE, AND IT HAD TO.
--
-- Paging and client-side sorting cannot both be right. Sorting twenty of
-- eighty rows in the browser puts the best xG in the game on page four and
-- leaves it there, because the client cannot order rows it has not fetched.
-- Once the server pages, the server sorts -- so `p_sort` and `p_direction` are
-- parameters, the column registry in
-- components/fantasy/replacements/columns.tsx names the same keys, and
-- `v_sort` below is the whitelist that connects them.
--
-- NULLS SORT LAST IN BOTH DIRECTIONS, which is the rule the client used to
-- apply and the reason `nulls last` is spelled out rather than left to the
-- default (which is `nulls last` for asc and `nulls first` for desc -- i.e.
-- exactly backwards for half the columns). A player with no xG recorded must
-- never top an xG sort in either direction.
--
-- THE TIE-BREAK IS THE 0121 ORDER, AND IT IS NOT OPTIONAL. Rows are paged with
-- an offset, so two requests that disagree about the order of equal rows will
-- show one player twice and skip another. Every ordering here ends in
-- (total_points desc, now_cost, web_name), which is total.
--
--
-- WHY THE ROW IS BUILT TWICE OVER, AND WHY THAT IS THE CHEAP WAY.
--
-- `filtered` computes only what the WHERE and the ORDER BY need: the sortable
-- scalars, plus two cheap laterals for the three sort keys that are not stored
-- columns (`price_trend`, `ownership_trend`, `fixtures`). The full row -- 56
-- columns including two per-gameweek jsonb series -- is built only for the ids
-- that survive the limit. Building those series for a hundred candidates so
-- that eighty could be thrown away was the actual cost of the old function.
--
--
-- p_element_ids IS THE PINNED BASELINE, NOT A MODE SWITCH.
--
-- The table pins the outgoing player above the results, drawn by the same
-- column registry, so his row has to carry the same 56 columns. He used to
-- arrive inside the unpaged result and be picked back out of it; under paging
-- he can land on page four. So he is asked for by id -- the filter is ANDed
-- with the others like any filter, and null means "no id restriction".
-- Duplicating the column list into a baseline-only function would be a third
-- place to maintain the shape.
--
--
-- Everything 0121 said about the return shape still holds: columns 1..37 are
-- `get_fpl_players_by_element_ids`' columns in its order, so
-- `FplCandidateRow extends FplSquadPlayerRow` is enforced rather than
-- remembered. `total_count`, `price_min` and `price_max` are appended last and
-- repeat on every row -- they describe the FILTERED set, not the page, and the
-- band heading ("84 midfielders - £4.5m to £8.0m") is computed from a page of
-- twenty and would otherwise be a lie.

drop function if exists public.get_fpl_replacement_candidates(text, numeric, integer[], integer);

create or replace function public.get_fpl_replacement_candidates(
  p_position            text,
  p_max_price           numeric   default null,
  -- EXCLUSIVE, unlike p_max_price. The two bands are `price <= budget` and
  -- `budget < price <= ceiling`; an inclusive floor would show the top row of
  -- the affordable band again as the first row of the stretch band.
  p_min_price           numeric   default null,
  p_exclude_element_ids integer[] default '{}',
  p_element_ids         integer[] default null,
  p_max_event           integer   default null,
  -- The fixture-run window, for sorting on `fixtures`. Null disables that sort
  -- key rather than erroring: it degrades to the tie-break.
  p_event_from          integer   default null,
  p_event_to            integer   default null,
  p_sort                text      default 'total_points',
  p_direction           text      default 'desc',
  p_limit               integer   default 20,
  p_offset              integer   default 0
)
returns table (
  -- -- get_fpl_players_by_element_ids' columns, in its order --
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
  -- -- the 0120 columns --
  influence numeric, creativity numeric, threat numeric, ict_index numeric,
  expected_goals_conceded numeric,
  clean_sheets integer, goals_conceded integer, own_goals integer,
  penalties_saved integer, penalties_missed integer,
  yellow_cards integer, red_cards integer, saves integer,
  bonus integer, bps integer,
  -- -- price movement, in £m like `price` and never in tenths --
  cost_change_event numeric, cost_change_start numeric,
  -- -- the trend series --
  price_series jsonb, ownership_series jsonb,
  -- -- new here: what this is a page OF --
  total_count bigint, price_min numeric, price_max numeric
)
language plpgsql stable security definer set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_sort text;
  v_dir  text;
begin
  -- THE WHITELIST. `p_sort` reaches this function from a Server Action, which
  -- is a public endpoint, and it is interpolated into SQL as an identifier
  -- below -- so it is checked against the closed set of sortable columns and
  -- anything else falls back to the default. Not an exception: an unknown sort
  -- key means a client ahead of a migration, and a table sorted by points is a
  -- better answer to that than a 500. The names are `filtered`'s column
  -- aliases, which are in turn the keys in REPLACEMENT_COLUMNS.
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

  -- Two states only, and never the caller's string: %s would interpolate
  -- whatever arrived where %I quotes the column name.
  v_dir := case when lower(coalesce(p_direction, '')) = 'asc' then 'asc' else 'desc' end;

  return query execute format($q$
    with filtered as (
      select
        e.fpl_element_id                           as id,
        e.fpl_code                                 as code,
        e.web_name                                 as web_name,
        -- Sortable columns, aliased to the REGISTRY key rather than to the
        -- underlying column, so `order by %1$I` needs no translation table.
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
      -- NET MOVEMENT ONLY, not the series. This runs for every candidate, so
      -- it collapses the rounds to two numbers; the jsonb the chart draws is
      -- built further down, for the twenty rows that survive. Same source and
      -- the same max()-per-round collapse as 0121 -- see its note on doubles.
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
            and h.round is not null
            and ($6::integer is null or h.round <= $6::integer)
          group by h.round
        ) agg
      ) tr on true
      -- Mean difficulty of the run the pills draw: this gameweek and the next
      -- two. Null when no window was supplied, and null for a club with a
      -- blank -- avg() over no rows, which sorts last like any other null.
      left join lateral (
        select avg(case when f.team_h_code = e.fpl_team_code
                        then f.team_h_difficulty else f.team_a_difficulty end)::numeric as run
        from raw_fpl_fixtures f
        where e.fpl_team_code in (f.team_h_code, f.team_a_code)
          and $7::integer is not null and $8::integer is not null
          and f.event_id between $7::integer and $8::integer
      ) fx on true
      where et.singular_name_short = $1::text
        and ($2::numeric is null or (e.now_cost / 10.0) <= $2::numeric)
        and ($3::numeric is null or (e.now_cost / 10.0) >  $3::numeric)
        -- `<> all(...)`, not `not (... = any(...))`: a null array makes the
        -- second form evaluate to null and silently drop every row.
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
           pg.total_count, pg.price_min, pg.price_max
    from page pg
    join raw_fpl_elements e on e.fpl_element_id = pg.id
    join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
    join raw_fpl_element_types et on et.element_type = e.element_type
    left join player_external_ids x
      on x.provider = 'fpl' and x.external_id = e.fpl_code::text
    left join players p on p.lens_player_id = x.lens_player_id
    left join team_external_ids tx
      on tx.provider = 'fpl' and tx.external_id = e.fpl_team_code::text
    left join teams tm on tm.lens_team_id = tx.lens_team_id
    -- The single next fixture, identical to the squad function's lateral so
    -- the two rows carry the same meaning in the same column.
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
    -- Both series in ONE lateral over one scan of the history rows, for the
    -- page only. Uses idx_fpl_el_hist_code (fpl_code, round).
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
          and ($6::integer is null or h.round <= $6::integer)
        group by h.round
      ) r
    ) hs on true
    -- The page's own order, carried by rn. Re-deriving it out here would mean
    -- repeating the dynamic sort, and a join does not preserve order.
    order by pg.rn
  $q$, v_sort, v_dir)
  using p_position, p_max_price, p_min_price, p_exclude_element_ids,
        p_element_ids, p_max_event, p_event_from, p_event_to,
        p_limit, p_offset;
end;
$fn$;


-- BOTH roles, for the reason 0117 gives: this page is reachable only when
-- signed in, so an anon-only grant fails for 100% of its real traffic while
-- testing fine in an incognito window.
grant execute on function
  public.get_fpl_replacement_candidates(
    text, numeric, numeric, integer[], integer[], integer, integer, integer,
    text, text, integer, integer)
  to anon, authenticated;
