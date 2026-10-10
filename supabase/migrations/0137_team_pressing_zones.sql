-- 0137: pressing zones as a grid, with the league beside it.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHY NOT JUST USE get_team_analytics.pressing_zones
--
-- That field returns EVERY defensive action as its own {x, y, event_type}
-- object. For Barcelona seven games in that is 410 objects and 21.5 KB,
-- which is half of the entire analytics blob that six visuals share, and it
-- grows with every match: a full season is about 2,200 actions and 115 KB.
--
-- Nothing ever reads a single action. The card bins them into a 9x6 grid and
-- takes a mean x. So this returns the grid: 54 cells whatever the date, about
-- 3 KB, and exact rather than approximate, because the binning happens where
-- the rows already are.
--
-- PRESS HEIGHT NEEDS THE REAL x, NOT THE CELL CENTRE. Summing x per type
-- alongside the counts lets the card compute a true mean for whichever type
-- filter is active. The prototype used cell centres, which is a sixth of a
-- pitch of rounding on a number printed to one decimal place.
--
-- ─────────────────────────────────────────────────────────────────────────
-- THE LEAGUE HALF
--
-- "vs league average" needs every club's actions in the same 54 cells,
-- divided by the number of clubs. Measured at 21 ms for a LaLiga season, so
-- it rides along in this one call rather than being a second round trip. The
-- answer is identical for all twenty clubs in a division and each team page
-- caches it with the rest of the page, which is a little duplicated work and
-- a lot less plumbing.
--
-- SAME FILTERS ON BOTH SIDES. Successful tackles, interceptions and ball
-- recoveries with coordinates, exactly as get_team_analytics counts them.
-- A league average computed over a different set would make every diff wrong
-- in a way nobody would spot.

create or replace function public.get_team_pressing_zones(
  p_lens_team_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  v_cc text;
  v_yr integer;
  v_ws_names text[];
  v_result jsonb;
begin
  select coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  into v_cc, v_yr
  from team_default_scope(p_lens_team_id) d;

  select array_agg(distinct te.provider_name)
  into v_ws_names
  from team_external_ids te
  where te.lens_team_id = p_lens_team_id
    and te.provider = 'whoscored'
    and te.provider_name is not null;

  with acts as (
    select
      least(8, greatest(0, floor(e.x / 100.0 * 9)::int)) as col,
      least(5, greatest(0, floor(e.y / 100.0 * 6)::int)) as row,
      e.event_type,
      e.x,
      (e.team_name_ws = any(v_ws_names)) as is_mine,
      e.team_name_ws
    from raw_whoscored_events_players e
    where e.competition_code = v_cc
      and e.season_start_year = v_yr
      and e.event_type in ('Tackle', 'Interception', 'BallRecovery')
      and e.outcome = 'Successful'
      and e.x is not null
      and e.y is not null
  ),
  -- Clubs with at least one action, so the divisor is the number of clubs
  -- actually in the data rather than a hardcoded twenty.
  club_count as (
    select greatest(count(distinct team_name_ws), 1)::numeric as n from acts
  ),
  mine as (
    select col, row,
      count(*) filter (where event_type = 'Tackle')::int as tackle,
      count(*) filter (where event_type = 'Interception')::int as interception,
      count(*) filter (where event_type = 'BallRecovery')::int as recovery
    from acts where is_mine group by col, row
  ),
  league as (
    select a.col, a.row,
      round(count(*) filter (where a.event_type = 'Tackle') / c.n, 2) as tackle,
      round(count(*) filter (where a.event_type = 'Interception') / c.n, 2) as interception,
      round(count(*) filter (where a.event_type = 'BallRecovery') / c.n, 2) as recovery
    from acts a cross join club_count c
    group by a.col, a.row, c.n
  ),
  -- Every cell, including the ones nobody has pressed in: a sparse grid
  -- would leave holes in the heat map rather than cold squares.
  grid as (
    select c.col, r.row
    from generate_series(0, 8) c(col)
    cross join generate_series(0, 5) r(row)
  )
  select jsonb_build_object(
    'cells', coalesce(jsonb_agg(jsonb_build_object(
      'col', g.col,
      'row', g.row,
      'tackle',       coalesce(m.tackle, 0),
      'interception', coalesce(m.interception, 0),
      'recovery',     coalesce(m.recovery, 0),
      'league_tackle',       coalesce(l.tackle, 0),
      'league_interception', coalesce(l.interception, 0),
      'league_recovery',     coalesce(l.recovery, 0)
    ) order by g.row, g.col), '[]'::jsonb),
    -- Sum of the true x per type, so press height is a real mean rather
    -- than a mean of cell centres.
    'x_sum', (
      select jsonb_build_object(
        'tackle',       coalesce(sum(a.x) filter (where a.event_type = 'Tackle'), 0),
        'interception', coalesce(sum(a.x) filter (where a.event_type = 'Interception'), 0),
        'recovery',     coalesce(sum(a.x) filter (where a.event_type = 'BallRecovery'), 0)
      )
      from acts a where a.is_mine
    ),
    'league_teams', (select n::int from club_count)
  )
  into v_result
  from grid g
  left join mine m   on m.col = g.col and m.row = g.row
  left join league l on l.col = g.col and l.row = g.row;

  return v_result;
end;
$function$;

grant execute on function public.get_team_pressing_zones(uuid, text, integer)
  to anon, authenticated, service_role;
