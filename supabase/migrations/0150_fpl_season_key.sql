-- FPL: a season key on the three raw tables whose ids FPL reuses every season.
--
-- Prerequisite for the manager-gameweek dataset (backend/FPL_MANAGER_DATASET_
-- DESIGN.md, decision D11; backend/FPL_MANAGER_DATASET_DB_DESIGN.md, DB8).
--
--
-- THE SAME MISTAKE 0106 AVOIDED FOR PLAYERS, ONE LEVEL UP.
--
-- 0106 keyed players on `code` because FPL renumbers `id` every season. The
-- tables below made the equivalent mistake with fixtures and gameweeks:
--
--   raw_fpl_events           keyed on event_id               (1..38 every season)
--   raw_fpl_fixtures         keyed on fixture_id             (1..380 every season)
--   raw_fpl_element_history  keyed on (fpl_code, fixture_id) (same fixture ids)
--
-- All three look perfect all season. In August 2027 the 2027/28 rows arrive
-- with the same ids and the upserts OVERWRITE 2026/27 in place: last season's
-- GW1 becomes this season's GW1, and nothing errors. The manager tables in
-- 0151 reference these by (season, event), so the key has to exist first.
--
--
-- `season_start_year smallint`, the house convention (0050, 0113, 0145):
-- 2026 means the 2026/27 season.
--
--
-- HOW THE COLUMN IS ADDED, AND WHY THE DEFAULT IS DROPPED AGAIN.
--
-- `add column ... not null default 2026` is METADATA-ONLY since Postgres 11:
-- the default is stored in the catalog and existing rows read it from there,
-- so there is no table rewrite and no long lock (checked on a local copy: the
-- table's filenode was unchanged by the ALTER). Every existing row is 2026/27
-- -- all three tables were created on 2026-09-04 -- and the guard below fails
-- the migration if that ever stops being true.
--
-- The default is then DROPPED. Left in place, a scraper that forgot to send
-- the season would keep stamping 2026 onto 2027/28 rows: the rollover bug
-- again, one column later. Without it the insert fails loudly with a not-null
-- violation, which is the failure we want.
--
--
-- DEPLOY: SHIPS WITH THE SCRAPER CHANGE, BETWEEN CRON WINDOWS.
--
-- scrapers/fpl.py and scrapers/fpl_history.py change in the same commit to
-- send `season_start_year` and to widen their `on_conflict` strings. PostgREST
-- needs `on_conflict` to match a unique constraint exactly, so the old strings
-- ("event_id", "fixture_id", "fpl_code,fixture_id") stop working the moment
-- the keys below widen. Apply this outside the nightly and weekly FPL runs.
--
--
-- THE READ SIDE: FIVE RPCs GAIN A SEASON FILTER.
--
-- With one season in the tables, every get_fpl_* function returns exactly what
-- it returned before this migration (verified locally, row for row). With two,
-- five of them would mix seasons, because they match by gameweek or round
-- number alone:
--
--   get_fpl_fixture_ticker         fixtures `event_id between lo and hi`
--   get_fpl_replacement_candidates history by round, fixtures by event
--   get_fpl_current_event          `max(event_id) where finished` = last May's 38
--   get_fpl_player_gw_history      the same, then history by round
--   get_fpl_player_defcon          "this season" summed over every season
--
-- They now filter on fpl_current_season(). Signatures and return shapes are
-- unchanged, so `create or replace` keeps their grants.
--
-- get_fpl_player_pool and get_fpl_players_by_element_ids are NOT changed: they
-- read only the next UNFINISHED fixture, and every fixture of a past season is
-- finished, so they are already season-safe.


-- ─── Guard: every existing row really is 2026/27 ────────────────────────────
do $$
begin
  if exists (select 1 from public.raw_fpl_element_history where kickoff_time < '2026-07-01')
  or exists (select 1 from public.raw_fpl_fixtures        where kickoff_time < '2026-07-01')
  or exists (select 1 from public.raw_fpl_events          where deadline_time < '2026-07-01')
  then
    raise exception 'pre-2026/27 FPL rows present: derive season_start_year from the dates instead of defaulting it';
  end if;
end $$;


-- ─── The column ─────────────────────────────────────────────────────────────
alter table public.raw_fpl_events          add column if not exists season_start_year smallint not null default 2026;
alter table public.raw_fpl_fixtures        add column if not exists season_start_year smallint not null default 2026;
alter table public.raw_fpl_element_history add column if not exists season_start_year smallint not null default 2026;


-- ─── The keys ───────────────────────────────────────────────────────────────
-- Column order follows the reads, not the alphabet.
--
-- events / fixtures: season first. Their reads are "this season's gameweeks"
-- and "this season's fixtures in GW n..m".
--
-- element history: fpl_code first. Every reader asks for SPECIFIC PLAYERS
-- (`fpl_code = any(...)`, or a lateral per player), so (fpl_code, season)
-- narrows to one player's season -- ~38 rows -- in a single index descent.
alter table public.raw_fpl_events
  drop constraint raw_fpl_events_pkey,
  add  constraint raw_fpl_events_pkey primary key (season_start_year, event_id);

alter table public.raw_fpl_fixtures
  drop constraint raw_fpl_fixtures_pkey,
  add  constraint raw_fpl_fixtures_pkey primary key (season_start_year, fixture_id);

alter table public.raw_fpl_element_history
  drop constraint raw_fpl_element_history_pkey,
  add  constraint raw_fpl_element_history_pkey primary key (fpl_code, season_start_year, fixture_id);


-- ─── Secondary indexes: re-keyed, not pruned ────────────────────────────────
-- Each keeps its old job with the season added. Whether any of them earns its
-- keep is a SEPARATE, measured decision (pg_stat_user_indexes.idx_scan after a
-- season), not something to fold into a key migration -- one change at a time,
-- so a regression can be attributed.
--
-- idx_fpl_el_hist_code is named by 0124 as the index its per-player laterals
-- use, which is why it is re-keyed rather than dropped in favour of the PK.
drop index if exists public.idx_fpl_fixtures_event;
create index if not exists idx_fpl_fixtures_season_event
  on public.raw_fpl_fixtures (season_start_year, event_id);

drop index if exists public.idx_fpl_el_hist_code;
create index if not exists idx_fpl_el_hist_code
  on public.raw_fpl_element_history (fpl_code, season_start_year, round);

drop index if exists public.idx_fpl_el_hist_round;
create index if not exists idx_fpl_el_hist_round
  on public.raw_fpl_element_history (season_start_year, round);


-- ─── No default from here on ────────────────────────────────────────────────
alter table public.raw_fpl_events          alter column season_start_year drop default;
alter table public.raw_fpl_fixtures        alter column season_start_year drop default;
alter table public.raw_fpl_element_history alter column season_start_year drop default;


-- ─── fpl_current_season(): the one place "now" is decided ───────────────────
-- The newest season the nightly ingest has seen. scrapers/fpl.py writes the
-- events from bootstrap-static every night, so this flips to the new season as
-- soon as FPL publishes it (usually July) -- before any 2027/28 match, which
-- correctly makes the history-based RPCs return nothing until GW1 is played.
--
-- max() on the leading column of raw_fpl_events_pkey is a single backward
-- index probe, not a scan.
--
-- Not granted to anon/authenticated: the raw table is service-role only, so a
-- direct call from a browser would just return null. The get_fpl_* RPCs call
-- it as their owner (they are SECURITY DEFINER); scrapers/fpl_history.py runs
-- as service_role, which keeps Supabase's default execute grant.
create or replace function public.fpl_current_season()
returns smallint
language sql
stable
set search_path to 'public'
as $function$
  select max(season_start_year) from raw_fpl_events;
$function$;

revoke all on function public.fpl_current_season() from public, anon, authenticated;


-- ─── get_fpl_fixture_ticker (0117), season-scoped ──────────────────────────
create or replace function public.get_fpl_fixture_ticker(
  p_from_event integer default null,
  p_to_event   integer default null
)
returns table (
  club text, short_name text, event_id integer,
  opponent text, is_home boolean, difficulty integer,
  kickoff_time timestamptz,
  fpl_team_code integer, opponent_code integer, opponent_short text,
  finished boolean
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  with bounds as (
    select coalesce(p_from_event,
             (select min(event_id) from raw_fpl_events
              where coalesce(finished,false) = false
                and season_start_year = fpl_current_season())
           ) as lo,
           coalesce(p_to_event,
             coalesce(p_from_event,
               (select min(event_id) from raw_fpl_events
                where coalesce(finished,false) = false
                  and season_start_year = fpl_current_season())
             ) + 5
           ) as hi
  )
  select t.name, t.short_name, f.event_id,
         opp.name,
         (f.team_h_code = t.fpl_team_code),
         case when f.team_h_code = t.fpl_team_code
              then f.team_h_difficulty else f.team_a_difficulty end,
         f.kickoff_time,
         t.fpl_team_code, opp.fpl_team_code, opp.short_name,
         coalesce(f.finished, false)
  from raw_fpl_fixtures f
  cross join bounds b
  join raw_fpl_teams t on t.fpl_team_code in (f.team_h_code, f.team_a_code)
  join raw_fpl_teams opp
    on opp.fpl_team_code = case when f.team_h_code = t.fpl_team_code
                                then f.team_a_code else f.team_h_code end
  where f.season_start_year = fpl_current_season()
    and f.event_id between b.lo and b.hi
  order by t.name, f.event_id;
$$;


-- ─── get_fpl_current_event (0129), season-scoped ───────────────────────────
-- The bug this prevents is the clearest of the five: on the first day of
-- 2027/28, `max(event_id) where finished` is last season's 38, and the compare
-- band would label its form block with last May's gameweeks.
create or replace function public.get_fpl_current_event()
returns table (
  last_finished integer,
  next_event integer
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    (select max(event_id) from raw_fpl_events
     where finished and season_start_year = fpl_current_season()),
    (select min(event_id) from raw_fpl_events
     where not finished and season_start_year = fpl_current_season());
$function$;


-- ─── get_fpl_player_gw_history (0130), season-scoped ───────────────────────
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
      (select max(e.event_id) from raw_fpl_events e
       where e.finished and e.season_start_year = fpl_current_season())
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
    and h.season_start_year = fpl_current_season()
    and h.round between w.lo and w.hi
  group by h.fpl_code, h.round
  order by h.fpl_code, h.round;
$function$;


-- ─── get_fpl_player_defcon (0133), season-scoped ───────────────────────────
-- 0133 documents this as "how many times THIS SEASON"; with two seasons stored
-- it would have quietly become "ever".
create or replace function public.get_fpl_player_defcon(
  p_fpl_codes  bigint[],
  p_from_round integer default null,
  p_to_round   integer default null
)
returns table (
  fpl_code       bigint,
  position_short text,
  threshold      integer,
  apps           integer,
  hits           integer,
  points         integer,
  best           integer,
  from_round     integer,
  to_round       integer,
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
      and h.season_start_year = fpl_current_season()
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


-- ─── get_fpl_replacement_candidates (0124), season-scoped ──────────────────
-- Unchanged from 0124 except three lines, each marked SEASON: the two history
-- laterals and the fixture-run lateral. The next-fixture lateral (`nf`) is left
-- alone for the same reason the squad function is -- see the header.
create or replace function public.get_fpl_replacement_candidates(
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
            and h.season_start_year = fpl_current_season()   -- SEASON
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
          and f.season_start_year = fpl_current_season()     -- SEASON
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
          and h.season_start_year = fpl_current_season()     -- SEASON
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
