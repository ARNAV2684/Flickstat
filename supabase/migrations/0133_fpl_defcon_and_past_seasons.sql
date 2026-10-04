-- Two reads for the FPL panel on /player/[slug]. See
-- frontend/FPL_PROFILE_PANEL_PLAN.md.
--
--   1. get_fpl_player_defcon       -- how often he cleared the defensive
--                                     contribution threshold and took the 2
--                                     points for it
--   2. get_fpl_player_past_seasons -- his FPL season totals before this one
--
-- Both key on fpl_code (the stable Opta id), NEVER fpl_element_id. Passing the
-- wrong one of the two returns an EMPTY SET rather than an error, which is the
-- most confusing possible failure -- the same warning 0130 carries, for the
-- same reason.


-- ─── 1. Defensive contribution, against the threshold ───────────────────────
--
-- WHAT THE GAME PAYS. A defender takes 2 extra points when his CBIT
-- (clearances, blocks, interceptions, tackles) reaches 10 or more IN A SINGLE
-- MATCH. A midfielder or forward takes 2 when his CBIRT -- the same four plus
-- recoveries -- reaches 12. A goalkeeper has no such category at all.
--
--
-- THE GRAIN IS fixture_id, AND THAT IS THE WHOLE POINT OF THIS FUNCTION.
--
-- The obvious implementation reads get_fpl_player_gw_history (0130), which is
-- RIGHT THERE and already returns defensive_contribution. It is wrong, and it
-- is wrong in a way that cannot be seen today.
--
-- 0130 sums a round's fixtures into one row, because the table's PK is
-- (fpl_code, fixture_id) and a double gameweek gives one player two rows in
-- one round. So in a DGW a defender with 6 CBIT on Saturday and 6 CBIT on
-- Tuesday arrives from 0130 as `defensive_contribution: 12` -- and would be
-- credited with a threshold he cleared in NEITHER match.
--
-- There are no double gameweeks in the data yet (verified: zero (fpl_code,
-- round) pairs with more than one row). That is precisely why this would ship
-- green, pass review, and surface in DGW19 as "the DefCon count is wrong",
-- months after anyone remembers this decision. So this function reads
-- raw_fpl_element_history directly and never aggregates before comparing.
--
--
-- THE THRESHOLDS LIVE HERE AND NOWHERE ELSE.
--
-- components/fantasy/dossier/metrics.tsx forbids threshold numbers in copy,
-- and the reason is good: FPL has already moved these once since the category
-- was introduced, and a label reading "2 pts at 10+" is a number that goes
-- stale without anything failing. Putting the rule in SQL resolves that rather
-- than arguing with it -- the frontend renders "3 of 4" and never says "10",
-- and a rule change is this file plus a re-deploy.
--
-- `threshold` is returned anyway so the UI can put it in a TOOLTIP without
-- hardcoding it. Reading a number is fine; knowing it is not.
--
--
-- `apps` COUNTS MATCHES HE PLAYED, NOT ROWS.
--
-- raw_fpl_element_history holds a row for every fixture his club played while
-- he was registered, whether he featured or not: 1,313 of 2,549 rows today
-- have minutes = 0. Counting rows would turn "3 of 4" into "3 of 5" for a
-- regular, and would report a fringe defender who has played twice as "0 of 5"
-- -- which reads as five failures rather than three absences.
--
-- A 0-minute row always carries defensive_contribution = 0 (verified across
-- all 1,313), so the filter cannot change `hits`. It only ever fixes the
-- denominator.
--
--
-- IT REPORTS THE WINDOW IT ACTUALLY COVERED.
--
-- raw_fpl_element_history is swept WEEKLY by backend/scrapers/fpl_history.py,
-- while raw_fpl_elements is refreshed NIGHTLY. They are routinely out of step:
-- as of writing, history reaches round 4 and `starts` on the element row says
-- 5. A panel printing "3 of 4" beside "5 starts" from the other table looks
-- broken unless it can say WHICH gameweeks the 4 refers to.
--
-- So `from_round` and `to_round` are derived from the rows that came back, not
-- from the arguments -- the rule 0130's header states and the same reason.
--
--
-- GOALKEEPERS GET NO ROW. defensive_contribution is 0 for all 279 keeper
-- gameweek rows on record, because the category does not apply to them. A row
-- of zeros is worse than no row: it invites a panel to render "0 of 4" under a
-- heading that implies he failed at something he was never eligible for.
--
--
-- THE WINDOW DEFAULTS TO THE WHOLE SEASON, WHICH IS NOT 0130's DEFAULT.
-- 0130 defaults to the last five finished rounds because it draws a form
-- block. This answers "how many times this season", so null means unbounded.
-- The arguments exist so a caller can scope it to a run of gameweeks; they are
-- not how it is normally called.

create or replace function public.get_fpl_player_defcon(
  p_fpl_codes  bigint[],
  p_from_round integer default null,
  p_to_round   integer default null
)
returns table (
  fpl_code       bigint,
  position_short text,
  -- The bar he is measured against: 10 CBIT for DEF, 12 CBIRT for MID/FWD.
  threshold      integer,
  -- Matches he PLAYED in the window. See the note above.
  apps           integer,
  hits           integer,
  -- 2 per hit. Returned so no caller does scoring arithmetic of its own.
  points         integer,
  -- His best single match, for the "he is close" read when hits is 0.
  best           integer,
  -- The window these numbers actually describe, derived from the rows.
  from_round     integer,
  to_round       integer,
  -- Which rounds paid, so the form bars can mark them. Distinct: a double
  -- gameweek can pay twice inside one round and the bar is still one bar.
  rounds_hit     integer[]
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with scoped as (
    select
      h.fpl_code,
      h.round,
      h.minutes,
      h.defensive_contribution as dc,
      et.singular_name_short   as position_short,
      case when et.singular_name_short = 'DEF' then 10 else 12 end as threshold
    from raw_fpl_element_history h
    join raw_fpl_elements e       on e.fpl_code    = h.fpl_code
    join raw_fpl_element_types et on et.element_type = e.element_type
    where h.fpl_code = any(p_fpl_codes)
      -- Not a keeper: the category does not exist for them.
      and et.singular_name_short <> 'GKP'
      and (p_from_round is null or h.round >= p_from_round)
      and (p_to_round   is null or h.round <= p_to_round)
  )
  select
    s.fpl_code,
    s.position_short,
    s.threshold,
    count(*) filter (where s.minutes > 0)::integer            as apps,
    count(*) filter (where s.dc >= s.threshold)::integer      as hits,
    (2 * count(*) filter (where s.dc >= s.threshold))::integer as points,
    max(s.dc)::integer                                        as best,
    min(s.round)::integer                                     as from_round,
    max(s.round)::integer                                     as to_round,
    coalesce(
      (select array_agg(distinct r.round order by r.round)
       from scoped r
       where r.fpl_code = s.fpl_code and r.dc >= r.threshold),
      '{}'::integer[]
    )                                                         as rounds_hit
  from scoped s
  group by s.fpl_code, s.position_short, s.threshold;
$function$;


-- ─── 2. Past seasons ────────────────────────────────────────────────────────
--
-- THE FIRST READER raw_fpl_element_history_past HAS EVER HAD. Ingested since
-- 0108, 2,097 rows across 20 seasons (2006/07 to 2025/26), and until now not
-- touched by any get_fpl_* function -- the same state raw_fpl_element_history
-- was in before 0130.
--
-- WHAT IT IS FOR: the season switcher on /player/[slug]. Every other panel on
-- that page is scoped to one competition-season, and raw_fpl_elements has no
-- season dimension at all -- it is the live bootstrap, overwritten nightly,
-- and always the CURRENT season. Rendering it under a 2025/26 heading is the
-- bug that page's own comments already record for the radar caption and the
-- headline stat cards. This is how the panel answers a past season honestly
-- instead of hiding.
--
-- IT IS NARROWER THAN THE CURRENT-SEASON READ, AND THE UI MUST SAY SO. FPL
-- publishes no xG, xA, xGC or defensive contribution in history_past -- the
-- last of those did not exist for most of these seasons. The caller states the
-- absence once in words rather than rendering a grid of dashes.
--
-- Costs are in TENTHS here, exactly as FPL sends them, and are converted to
-- pounds on the way out for the same reason 0124 does it: `price` is £m
-- everywhere in this codebase and a column that is sometimes 55 and sometimes
-- 5.5 is a bug waiting on whoever forgets which.
--
-- Ordered oldest-first so a caller can chart it without re-sorting.
-- `season_name` is FPL's own label ("2025/26") and is the join key a caller
-- matches the page's selected season against.

create or replace function public.get_fpl_player_past_seasons(
  p_fpl_codes bigint[]
)
returns table (
  fpl_code       bigint,
  season_name    text,
  start_cost     numeric,
  end_cost       numeric,
  total_points   integer,
  minutes        integer,
  starts         integer,
  goals_scored   integer,
  assists        integer,
  clean_sheets   integer,
  goals_conceded integer,
  own_goals      integer,
  penalties_saved integer,
  penalties_missed integer,
  yellow_cards   integer,
  red_cards      integer,
  saves          integer,
  bonus          integer,
  bps            integer,
  influence      numeric,
  creativity     numeric,
  threat         numeric,
  ict_index      numeric
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    p.fpl_code,
    p.season_name,
    (p.start_cost / 10.0)::numeric(4,1),
    (p.end_cost   / 10.0)::numeric(4,1),
    p.total_points,
    p.minutes,
    p.starts,
    p.goals_scored,
    p.assists,
    p.clean_sheets,
    p.goals_conceded,
    p.own_goals,
    p.penalties_saved,
    p.penalties_missed,
    p.yellow_cards,
    p.red_cards,
    p.saves,
    p.bonus,
    p.bps,
    p.influence,
    p.creativity,
    p.threat,
    p.ict_index
  from raw_fpl_element_history_past p
  where p.fpl_code = any(p_fpl_codes)
  order by p.fpl_code, p.season_name;
$function$;


-- ─── Grants ─────────────────────────────────────────────────────────────────
-- SECURITY DEFINER because raw_fpl_* is RLS-on-with-no-policies (service-role
-- only), granted to anon + authenticated like every other get_fpl_* read.

revoke all on function public.get_fpl_player_defcon(bigint[], integer, integer) from public;
revoke all on function public.get_fpl_player_past_seasons(bigint[]) from public;

grant execute on function public.get_fpl_player_defcon(bigint[], integer, integer) to anon, authenticated;
grant execute on function public.get_fpl_player_past_seasons(bigint[]) to anon, authenticated;
