-- 0159: player season totals from our own data, so they stop freezing with
-- Understat.
--
-- ─────────────────────────────────────────────────────────────────────────
-- THE PROBLEM
--
-- Shots moved to club_shots (0156-0158), but every SEASON total a player page
-- shows still came from raw_understat_player_profiles: goals, assists,
-- minutes, npxG, xA, key passes, cards, xGChain, xGBuildup. Understat has
-- served a holding page since early November, so those froze on 25 Oct while
-- the shot map moved on. Evanilson's page said "3 Goals" over a shot map with
-- 5 on it. The same table fed the radar (and so Flickstat Grades), the
-- percentile floors, the season scatter, top scorers and the xG over- and
-- underperformers. A player Understat never listed (a new signing) had none
-- of these at all, because every reader joined on an Understat id.
--
-- THE FIX: mv_player_season_totals
--
-- One row per player, competition and season, keyed on lens_player_id, with
-- the same column names as raw_understat_player_profiles so each reader only
-- changes the table it joins.
--
--   Seasons before 2026/27   Understat's own totals, untouched. Those seasons
--                            are complete and final.
--   2026/27 onwards          Rebuilt from WhoScored and club_shots:
--     games, minutes         WhoScored lineups and substitutions; a red card
--                            ends a player's match; capped at 90 a match
--     goals, cards,          WhoScored events (own goals are not goals)
--       key passes
--     assists                a key pass whose shot (the next one to four
--                            events, same team, within a minute) is a goal:
--                            the same link get_team_chance_creation uses
--     npg                    goals minus penalty goals in club_shots
--     npxG                   club_shots xG, no penalties, no own goals
--     xA                     the club_shots xG of the shot each key pass led to
--     xGChain, xGBuildup     Understat's own figure, FROZEN until Understat
--                            returns (Azeem's decision, 19 Nov 2026). They are
--                            Understat's possession-chain metrics and cannot
--                            be rebuilt from WhoScored or BSD.
--
-- Checked against Understat on every 2026/27 match it covered (910 players):
-- goals equal 99.6%, npg 99.6%, assists 99.2%, npxG 98.2%, yellow cards
-- 97.5%, games 96.8%, key passes 95.9%. Minutes are within ~9 a season
-- (about 1%; the providers time substitutions differently). xA correlates
-- at 0.988, 90% of players within 0.05, about 3% lower in total: Understat's
-- own xA method is not public, and our Understat shots never stored the
-- assister, so the key-pass link is the only one available.
--
-- UNDERSTAT AND BSD LIVE TOGETHER. npxG and xA read club_shots, which prefers
-- Understat's shots for any match it has. When Understat returns and the
-- pipeline backfills, those totals move to Understat's numbers by themselves,
-- and xGChain and xGBuildup resume updating from daily step 3. Nothing here
-- needs undoing.
--
-- Refreshed by refresh_player_season_totals(), the first step of the
-- pipeline's cache refresh (the percentile floors and the radar read it).


-- ─── The totals ─────────────────────────────────────────────────────────────
create materialized view public.mv_player_season_totals as
with
-- Seasons Understat finished: its own numbers. One row per lens player even
-- if he has two Understat ids (keep the one with more minutes).
understat_seasons as (
  select distinct on (pe.lens_player_id, up.competition_code, up.season_start_year)
    pe.lens_player_id, up.competition_code, up.season_start_year,
    up.player_id_us, up.name_us, up.team_name_us, up.position_us,
    up.games_us, up.minutes_us, up.goals_us, up.assists_us, up.xa_us,
    up.key_passes_us, up.yellow_cards_us, up.red_cards_us, up.npg_us,
    up.npxg_us, up.xg_chain_us, up.xg_buildup_us, up.scraped_at,
    'understat'::text as source
  from public.raw_understat_player_profiles up
  join public.player_external_ids pe
    on pe.provider = 'understat' and pe.external_id = up.player_id_us
  where up.season_start_year < 2026
  order by pe.lens_player_id, up.competition_code, up.season_start_year,
           up.minutes_us desc nulls last
),
-- Finished matches from 2026/27 on, with their WhoScored id.
ms as materialized (
  select m.lens_match_id, c.code as cc, se.start_year::smallint as yr, ws.external_id as ws_id
  from public.matches m
  join public.competitions c on c.competition_id = m.competition_id
  join public.seasons se on se.season_id = m.season_id
  join public.match_external_ids ws
    on ws.lens_match_id = m.lens_match_id and ws.provider = 'whoscored'
  where se.start_year >= 2026 and m.home_score is not null
),
ev as materialized (
  select e.whoscored_event_id, e.match_id_ws, e.player_id_ws, e.team_name_ws,
         e.minute, e.event_type, e.card_type, e.is_key_pass, e.is_own_goal
  from public.raw_whoscored_events_players e
  where e.season_start_year >= 2026
    and e.match_id_ws in (select ws_id from ms)
    and (e.event_type in ('Goal', 'SavedShot', 'MissedShots', 'ShotOnPost',
                          'SubstitutionOn', 'SubstitutionOff', 'Card')
         or e.is_key_pass)
),
-- Everything one player did in one match, from the events.
pev as (
  select match_id_ws, player_id_ws,
    min(minute) filter (where event_type = 'SubstitutionOn')  as on_min,
    min(minute) filter (where event_type = 'SubstitutionOff') as sub_off,
    min(minute) filter (where event_type = 'Card' and card_type in ('Red', 'SecondYellow')) as red_min,
    count(*) filter (where event_type = 'Goal' and not coalesce(is_own_goal, false)) as goals,
    count(*) filter (where is_key_pass) as key_passes,
    count(*) filter (where event_type = 'Card' and card_type = 'Yellow') as yellows,
    count(*) filter (where event_type = 'Card' and card_type in ('Red', 'SecondYellow')) as reds
  from ev
  where player_id_ws is not null
  group by 1, 2
),
-- One row per player per match he was in the squad for.
pm as (
  select pe.lens_player_id, ms.cc, ms.yr, l.match_id_ws, l.player_id_ws,
         bool_or(l.is_starter) as starter
  from public.raw_whoscored_lineups l
  join ms on ms.ws_id = l.match_id_ws
  join public.player_external_ids pe
    on pe.provider = 'whoscored' and pe.external_id = l.player_id_ws
  group by 1, 2, 3, 4, 5
),
apps as (
  select pm.lens_player_id, pm.cc, pm.yr,
    count(*) filter (where pm.starter or p.on_min is not null) as games,
    sum(case
          when pm.starter then least(coalesce(p.sub_off, p.red_min, 90), 90)
          when p.on_min is not null
            then greatest(least(coalesce(p.sub_off, p.red_min, 90), 90) - p.on_min, 0)
          else 0
        end) as minutes,
    sum(coalesce(p.goals, 0))      as goals,
    sum(coalesce(p.key_passes, 0)) as key_passes,
    sum(coalesce(p.yellows, 0))    as yellows,
    sum(coalesce(p.reds, 0))       as reds
  from pm
  left join pev p on p.match_id_ws = pm.match_id_ws and p.player_id_ws = pm.player_id_ws
  group by 1, 2, 3
),
-- Each key pass, and the shot it led to.
kp as (
  select ev.whoscored_event_id, ev.match_id_ws, ev.team_name_ws, ev.minute, ev.player_id_ws,
         split_part(ev.whoscored_event_id, '_', 2)::int as seq
  from ev where ev.is_key_pass
),
kp_shot as (
  select distinct on (kp.whoscored_event_id)
    kp.match_id_ws, kp.player_id_ws as passer_ws,
    s.player_id_ws as shooter_ws, s.event_type as shot_event, s.minute as shot_min
  from kp
  join ev s
    on s.match_id_ws = kp.match_id_ws and s.team_name_ws = kp.team_name_ws
   and s.event_type in ('Goal', 'SavedShot', 'MissedShots', 'ShotOnPost')
   and split_part(s.whoscored_event_id, '_', 2)::int between kp.seq + 1 and kp.seq + 4
   and s.minute between kp.minute and kp.minute + 1
  order by kp.whoscored_event_id, split_part(s.whoscored_event_id, '_', 2)::int
),
creation as (
  select pp.lens_player_id, ms.cc, ms.yr,
    count(*) filter (where k.shot_event = 'Goal') as assists,
    coalesce(sum((
      select u.xg from public.club_shots u
       where u.lens_match_id = ms.lens_match_id
         and u.lens_player_id = ps.lens_player_id
         and not u.is_own_goal
         and abs(u.minute - k.shot_min) <= 1
       order by abs(u.minute - k.shot_min)
       limit 1)), 0) as xa
  from kp_shot k
  join ms on ms.ws_id = k.match_id_ws
  join public.player_external_ids pp on pp.provider = 'whoscored' and pp.external_id = k.passer_ws
  join public.player_external_ids ps on ps.provider = 'whoscored' and ps.external_id = k.shooter_ws
  group by 1, 2, 3
),
shooting as (
  select s.lens_player_id, ms.cc, ms.yr,
    coalesce(sum(s.xg) filter (where not s.is_own_goal and s.situation is distinct from 'Penalty'), 0) as npxg,
    count(*) filter (where s.result = 'Goal' and s.situation = 'Penalty') as pen_goals
  from public.club_shots s
  join ms on ms.lens_match_id = s.lens_match_id
  where s.lens_player_id is not null
  group by 1, 2, 3
),
-- Understat's row for the same player and season, where it has one: the
-- frozen xGChain / xGBuildup, and its id and names.
us_now as (
  select distinct on (pe.lens_player_id, up.competition_code, up.season_start_year)
    pe.lens_player_id, up.competition_code, up.season_start_year,
    up.player_id_us, up.name_us, up.team_name_us, up.position_us,
    up.xg_chain_us, up.xg_buildup_us
  from public.raw_understat_player_profiles up
  join public.player_external_ids pe
    on pe.provider = 'understat' and pe.external_id = up.player_id_us
  where up.season_start_year >= 2026
  order by pe.lens_player_id, up.competition_code, up.season_start_year,
           up.minutes_us desc nulls last
),
rebuilt as (
  select a.lens_player_id, a.cc as competition_code, a.yr as season_start_year,
    coalesce(u.player_id_us,
             (select pe.external_id from public.player_external_ids pe
               where pe.provider = 'understat' and pe.lens_player_id = a.lens_player_id
               order by pe.external_id limit 1)) as player_id_us,
    u.name_us, u.team_name_us, u.position_us,
    a.games::integer                                  as games_us,
    a.minutes::integer                                as minutes_us,
    a.goals::integer                                  as goals_us,
    coalesce(c.assists, 0)::integer                   as assists_us,
    coalesce(c.xa, 0)::double precision               as xa_us,
    a.key_passes::integer                             as key_passes_us,
    a.yellows::integer                                as yellow_cards_us,
    a.reds::integer                                   as red_cards_us,
    (a.goals - coalesce(sh.pen_goals, 0))::integer    as npg_us,
    coalesce(sh.npxg, 0)::double precision            as npxg_us,
    u.xg_chain_us,
    u.xg_buildup_us,
    now()                                             as scraped_at,
    'rebuilt'::text                                   as source
  from apps a
  left join creation c on c.lens_player_id = a.lens_player_id and c.cc = a.cc and c.yr = a.yr
  left join shooting sh on sh.lens_player_id = a.lens_player_id and sh.cc = a.cc and sh.yr = a.yr
  left join us_now u on u.lens_player_id = a.lens_player_id and u.competition_code = a.cc and u.season_start_year = a.yr
  where a.games > 0
)
select lens_player_id, competition_code, season_start_year::smallint as season_start_year,
       player_id_us, name_us, team_name_us, position_us, games_us, minutes_us, goals_us,
       assists_us, xa_us, key_passes_us, yellow_cards_us, red_cards_us, npg_us, npxg_us,
       xg_chain_us, xg_buildup_us, scraped_at, source
from understat_seasons
union all
select lens_player_id, competition_code, season_start_year::smallint,
       player_id_us, name_us, team_name_us, position_us, games_us, minutes_us, goals_us,
       assists_us, xa_us, key_passes_us, yellow_cards_us, red_cards_us, npg_us, npxg_us,
       xg_chain_us, xg_buildup_us, scraped_at, source
from rebuilt;

-- Unique, so the pipeline can refresh it concurrently (readers never wait).
create unique index mv_player_season_totals_key
  on public.mv_player_season_totals (lens_player_id, competition_code, season_start_year);
create index mv_player_season_totals_comp_season
  on public.mv_player_season_totals (competition_code, season_start_year);
create index mv_player_season_totals_us_id
  on public.mv_player_season_totals (player_id_us);

-- Read through SECURITY DEFINER functions, like the Understat table it
-- replaces (0143 took SELECT on that from the public key).
revoke all on public.mv_player_season_totals from anon, authenticated;
grant select on public.mv_player_season_totals to service_role;

comment on materialized view public.mv_player_season_totals is
  'Player season totals in raw_understat_player_profiles'' column shape, keyed on lens_player_id. Before 2026/27: Understat''s own. From 2026/27: rebuilt from WhoScored and club_shots, with xGChain/xGBuildup frozen from Understat until it returns. See migration 0159.';

create or replace function public.refresh_player_season_totals()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  refresh materialized view concurrently public.mv_player_season_totals;
end;
$$;

revoke all on function public.refresh_player_season_totals() from public, anon, authenticated;
grant execute on function public.refresh_player_season_totals() to service_role;


-- ─── v_display_us_profiles reads the totals ─────────────────────────────────
-- Same columns in the same order, lens_player_id added at the end, so it can
-- stay CREATE OR REPLACE and its readers keep working.
create or replace view public.v_display_us_profiles as
with ds as (
  select c.code as competition_code, s.start_year
  from public.competitions c
  join public.seasons s on s.season_id = public.display_season_id(c.competition_id)
)
select p.player_id_us, p.name_us, p.team_name_us, p.position_us, p.games_us,
       p.minutes_us, p.goals_us, p.assists_us, p.xa_us, p.key_passes_us,
       p.yellow_cards_us, p.red_cards_us, p.npg_us, p.npxg_us, p.xg_chain_us,
       p.xg_buildup_us, p.scraped_at, p.season_start_year, p.competition_code,
       p.lens_player_id
from public.mv_player_season_totals p
join ds on ds.competition_code = p.competition_code and ds.start_year = p.season_start_year;


-- ─── The readers ────────────────────────────────────────────────────────────
-- Patched in place, as 0148 and 0158 did: every replacement must match
-- exactly once, or the migration raises and changes nothing.
do $$
declare
  patches constant text[][] := array[
    ['public.get_player_season_stats(uuid,text,integer)',
     E'  left join player_external_ids pei_us\n    on pei_us.lens_player_id = p.lens_player_id and pei_us.provider = ''understat''\n  left join raw_understat_player_profiles us\n    on us.player_id_us = pei_us.external_id\n',
     E'  left join mv_player_season_totals us\n    on us.lens_player_id = p.lens_player_id\n'],
    ['public.get_season_player_scatter(integer,text)',
     E'    JOIN raw_understat_player_profiles us\n      ON us.competition_code = p_competition_code AND us.season_start_year = se.start_year\n    JOIN player_external_ids pei_us\n      ON pei_us.provider = ''understat'' AND pei_us.external_id = us.player_id_us\n    JOIN players p ON p.lens_player_id = pei_us.lens_player_id',
     E'    JOIN mv_player_season_totals us\n      ON us.competition_code = p_competition_code AND us.season_start_year = se.start_year\n    JOIN players p ON p.lens_player_id = us.lens_player_id'],
    -- The column first, then the join it read from: each step must still
    -- compile, since a SQL function body is checked when it is created.
    ['public.get_top_scorers(integer,text)',
     'pei_us.external_id AS player_id_us',
     'us.player_id_us AS player_id_us'],
    ['public.get_top_scorers(integer,text)',
     E'  JOIN raw_understat_player_profiles us\n    ON us.competition_code = p_competition_code AND us.season_start_year = se.start_year\n  JOIN player_external_ids pei_us ON pei_us.provider = ''understat'' AND pei_us.external_id = us.player_id_us\n  JOIN players p ON p.lens_player_id = pei_us.lens_player_id',
     E'  JOIN mv_player_season_totals us\n    ON us.competition_code = p_competition_code AND us.season_start_year = se.start_year\n  JOIN players p ON p.lens_player_id = us.lens_player_id'],
    ['public.get_season_xg_overperformers(integer,numeric,integer,text)',
     E'  JOIN player_external_ids pei_us\n    ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = ''understat''\n  JOIN v_display_us_profiles us\n    ON us.player_id_us = pei_us.external_id AND us.competition_code = p_competition_code',
     E'  JOIN v_display_us_profiles us\n    ON us.lens_player_id = p.lens_player_id AND us.competition_code = p_competition_code'],
    ['public.get_season_xg_underperformers(integer,numeric,integer,text)',
     E'  JOIN player_external_ids pei_us\n    ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = ''understat''\n  JOIN v_display_us_profiles us\n    ON us.player_id_us = pei_us.external_id AND us.competition_code = p_competition_code',
     E'  JOIN v_display_us_profiles us\n    ON us.lens_player_id = p.lens_player_id AND us.competition_code = p_competition_code'],
    ['public.get_player_seasons(uuid)',
     E'    from player_external_ids pe\n    join raw_understat_player_profiles up on up.player_id_us = pe.external_id\n    where pe.provider = ''understat'' and pe.lens_player_id = p_lens_player_id',
     E'    from mv_player_season_totals up\n    where up.lens_player_id = p_lens_player_id'],
    ['public.percentile_minutes_floor(text,integer)',
     'from raw_understat_player_profiles u',
     'from mv_player_season_totals u'],
    ['public.refresh_percentile_floors()',
     'FROM raw_understat_player_profiles u',
     'FROM mv_player_season_totals u']
  ];
  def text;
  n int;
begin
  for i in 1 .. array_length(patches, 1) loop
    def := pg_get_functiondef(patches[i][1]::regprocedure);
    n := (length(def) - length(replace(def, patches[i][2], ''))) / length(patches[i][2]);
    if n <> 1 then
      raise exception '0159: % has the expected text % times, not once', patches[i][1], n;
    end if;
    execute replace(def, patches[i][2], patches[i][3]);
  end loop;
end
$$;


-- ─── The radar, and the role radar built on it ──────────────────────────────
-- mv_player_radar joined the Understat table through the Understat id, so a
-- player Understat never listed had no radar and no Grade. A materialized
-- view cannot be replaced in place, and mv_player_role_radar is built on it,
-- so both are read from the live catalogue, the one join is swapped, and both
-- are recreated with their indexes, grants and comments. The swapped text is
-- balanced on its own, so the join nesting around it is unchanged.
do $$
declare
  radar_def text := pg_get_viewdef('public.mv_player_radar'::regclass);
  role_def  text := pg_get_viewdef('public.mv_player_role_radar'::regclass);
  idx       text[] := array(select indexdef from pg_indexes
                            where schemaname = 'public'
                              and tablename in ('mv_player_radar', 'mv_player_role_radar')
                            order by tablename = 'mv_player_role_radar', indexname);
  acl_radar aclitem[] := (select relacl from pg_class where oid = 'public.mv_player_radar'::regclass);
  acl_role  aclitem[] := (select relacl from pg_class where oid = 'public.mv_player_role_radar'::regclass);
  cmt_radar text := obj_description('public.mv_player_radar'::regclass, 'pg_class');
  cmt_role  text := obj_description('public.mv_player_role_radar'::regclass, 'pg_class');
  old_join constant text :=
    '\(\(players p\s+JOIN player_external_ids eid_us ON \(\(\(eid_us\.lens_player_id = p\.lens_player_id\) AND \(eid_us\.provider = ''understat''::text\)\)\)\)\s+JOIN raw_understat_player_profiles us ON \(\(us\.player_id_us = eid_us\.external_id\)\)\)';
  new_join constant text :=
    '(players p JOIN mv_player_season_totals us ON ((us.lens_player_id = p.lens_player_id)))';
  i text;
  g record;
begin
  if regexp_count(radar_def, old_join) <> 1 then
    raise exception '0159: mv_player_radar join not found exactly once';
  end if;
  radar_def := regexp_replace(radar_def, old_join, new_join);

  drop materialized view public.mv_player_role_radar;
  drop materialized view public.mv_player_radar;
  execute 'create materialized view public.mv_player_radar as ' || radar_def;
  execute 'create materialized view public.mv_player_role_radar as ' || role_def;
  foreach i in array idx loop
    execute i;
  end loop;

  -- Grants, exactly as they were. A new relation picks up the schema's
  -- default privileges, so clear the public roles first: the old views gave
  -- anon and authenticated no SELECT.
  revoke all on public.mv_player_radar, public.mv_player_role_radar from public, anon, authenticated;
  for g in
    select 'mv_player_radar' as rel, a.grantee, a.privilege_type from aclexplode(acl_radar) a
    union all
    select 'mv_player_role_radar', a.grantee, a.privilege_type from aclexplode(acl_role) a
  loop
    if g.grantee <> 0 and g.grantee <> (select oid from pg_roles where rolname = 'postgres') then
      execute format('grant %s on public.%I to %I', g.privilege_type, g.rel,
                     (select rolname from pg_roles where oid = g.grantee));
    end if;
  end loop;
  if cmt_radar is not null then
    execute format('comment on materialized view public.mv_player_radar is %L', cmt_radar);
  end if;
  if cmt_role is not null then
    execute format('comment on materialized view public.mv_player_role_radar is %L', cmt_role);
  end if;
end
$$;
