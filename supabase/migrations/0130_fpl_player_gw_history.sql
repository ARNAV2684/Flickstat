-- Per-gameweek history for the FPL compare band's form block.
--
-- raw_fpl_element_history is ingested weekly by backend/scrapers/fpl_history.py
-- and, until this function, READ BY NOBODY: 2,549 rows across 659 players, and
-- not one of the get_fpl_* RPCs (0109, 0110, 0117-0119, 0121, 0124) touches it.
-- It is the largest unused asset in the FPL layer.
--
-- TWO PROPERTIES A NAIVE QUERY GETS WRONG:
--
-- 1. THE PK IS (fpl_code, fixture_id), NOT (fpl_code, round). A double
--    gameweek gives one player TWO rows in one round, so this aggregates with
--    `sum(...) group by round` and reports `fixtures` beside it. Taking one row
--    per round would silently discard half of a DGW -- the exact week the
--    number matters most.
--
-- 2. IT IS KEYED ON fpl_code (the stable Opta id), NOT fpl_element_id. Passing
--    the wrong one of the two returns an EMPTY SET rather than an error, which
--    is the most confusing possible failure. FplCandidateRow carries fpl_code,
--    so the caller has the right one in hand.
--
-- ROUNDS A PLAYER MISSED ARE ABSENT ROWS, NOT ZERO ROWS. A blank gameweek and
-- a goalless one are different facts, and the bars draw them differently.
-- Inventing a zero here would make that distinction unrecoverable upstream.
--
-- The window defaults to the last five FINISHED rounds, resolved from
-- raw_fpl_events rather than passed in by a caller who would have to guess. At
-- GW4 that yields four rounds, and the label is derived from what comes back
-- rather than from what was asked for -- see the component.

create or replace function public.get_fpl_player_gw_history(
  p_fpl_codes bigint[],
  p_from_round integer default null,
  p_to_round integer default null
)
returns table (
  fpl_code bigint,
  round integer,
  fixtures integer,
  total_points integer,
  minutes integer,
  starts integer,
  goals_scored integer,
  assists integer,
  clean_sheets integer,
  goals_conceded integer,
  bonus integer,
  bps integer,
  expected_goals numeric,
  expected_assists numeric,
  expected_goal_involvements numeric,
  expected_goals_conceded numeric,
  defensive_contribution integer
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with bounds as (
    select coalesce(
      p_to_round,
      (select max(e.event_id) from raw_fpl_events e where e.finished)
    ) as hi
  ),
  win as (
    select greatest(1, coalesce(p_from_round, b.hi - 4)) as lo, b.hi
    from bounds b
  )
  select
    h.fpl_code,
    h.round,
    count(*)::integer as fixtures,
    sum(h.total_points)::integer,
    sum(h.minutes)::integer,
    sum(h.starts)::integer,
    sum(h.goals_scored)::integer,
    sum(h.assists)::integer,
    sum(h.clean_sheets)::integer,
    sum(h.goals_conceded)::integer,
    sum(h.bonus)::integer,
    sum(h.bps)::integer,
    sum(h.expected_goals),
    sum(h.expected_assists),
    sum(h.expected_goal_involvements),
    sum(h.expected_goals_conceded),
    sum(h.defensive_contribution)::integer
  from raw_fpl_element_history h, win w
  where h.fpl_code = any(p_fpl_codes)
    and h.round between w.lo and w.hi
  group by h.fpl_code, h.round
  order by h.fpl_code, h.round;
$function$;

revoke all on function public.get_fpl_player_gw_history(bigint[], integer, integer) from public;
grant execute on function public.get_fpl_player_gw_history(bigint[], integer, integer) to anon, authenticated;
