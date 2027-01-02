-- 0178: get_goalkeeper_shots_faced finds the keeper's side by club, not by name.
--
-- THE BUG. gk_matches worked out which side the keeper played for by comparing
-- his events' team name (raw_whoscored_events_players.team_name_ws) with the
-- match row's home_team / away_team (raw_whoscored_matches). WhoScored spells
-- some clubs differently in the two: events say "Man City", "Man Utd",
-- "Atletico", "Deportivo", match rows the full names. gk_side came out null and
-- the final `where gm.gk_side is not null` dropped every match, so every keeper
-- of those four clubs faced zero shots and had no save map on his player page
-- (Donnarumma, 2025/26 and 2026/27).
--
-- THE FIX. An exact name match still wins. Otherwise both names are resolved
-- to a club through team_external_ids (provider 'whoscored', on external_id or
-- provider_name), where WhoScored's short and long names already map to the
-- same lens_team_id. Checked against every 2025+ team-match pair: 1,450 of
-- 1,450 resolve (1,304 did before), none of the 1,304 changes side, no WhoScored
-- name maps to two clubs, and no match puts both teams on one side (the
-- Manchester derbies included).
--
-- Everything else (signature, columns, definition of a shot faced) is 0168's.

create or replace function public.get_goalkeeper_shots_faced(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(
  shot_id text, minute integer, x double precision, y double precision,
  xg double precision, xgot double precision, result text, situation text,
  shot_type text, shooter_name text, shooter_slug text,
  home_team text, away_team text, match_date date
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with scope as materialized (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  ),
  ws_names as (
    -- Every name WhoScored uses for a club, short and long, to its club.
    select distinct tei.lens_team_id, v.n
    from team_external_ids tei
    cross join lateral (values (tei.external_id), (tei.provider_name)) v(n)
    where tei.provider = 'whoscored'
      and v.n is not null
  ),
  gk_events as (
    select ev.match_id_ws, ev.team_name_ws, ev.event_type, ev.card_type, ev.minute
    from raw_whoscored_events_players ev
    join player_external_ids pei
      on pei.provider = 'whoscored'
     and pei.external_id = ev.player_id_ws
     and pei.lens_player_id = p_lens_player_id
    cross join scope s
    where ev.match_id_ws is not null
      and ev.competition_code = s.cc
      and ev.season_start_year = s.yr
  ),
  gk_raw as (
    select
      ge.match_id_ws,
      min(ge.team_name_ws) as team_ws,
      wsm.home_team,
      wsm.away_team,
      coalesce(min(ge.minute) filter (where ge.event_type = 'SubstitutionOn'), 0) as on_min,
      coalesce(
        min(ge.minute) filter (
          where ge.event_type = 'SubstitutionOff'
             or (ge.event_type = 'Card' and ge.card_type in ('Red', 'SecondYellow'))
        ),
        999
      ) as off_min
    from gk_events ge
    left join raw_whoscored_matches wsm
      on wsm.whoscored_match_id::text = ge.match_id_ws
    group by ge.match_id_ws, wsm.home_team, wsm.away_team
  ),
  gk_matches as (
    select
      r.match_id_ws,
      case
        when r.home_team = r.team_ws then 'h'
        when r.away_team = r.team_ws then 'a'
        when exists (
          select 1 from ws_names a join ws_names b on b.lens_team_id = a.lens_team_id
          where a.n = r.team_ws and b.n = r.home_team
        ) then 'h'
        when exists (
          select 1 from ws_names a join ws_names b on b.lens_team_id = a.lens_team_id
          where a.n = r.team_ws and b.n = r.away_team
        ) then 'a'
      end as gk_side,
      r.on_min,
      r.off_min
    from gk_raw r
  )
  select
    s.shot_id,
    s.minute,
    s.x,
    s.y,
    s.xg,
    b.xgot::float8,
    s.result,
    s.situation,
    s.shot_type,
    coalesce(p.name, s.provider_player_name),
    replace(p.normalized_name, ' ', '-'),
    m.home_team,
    m.away_team,
    m.match_date
  from gk_matches gm
  join match_external_ids mei
    on mei.provider = 'whoscored'
   and mei.external_id = gm.match_id_ws
  join matches m
    on m.lens_match_id = mei.lens_match_id
  join club_shots s
    on s.lens_match_id = mei.lens_match_id
  left join raw_bsd_league_shots b
    on s.source = 'bsd'
   and s.shot_id = 'bsd_' || b.bsd_shot_id
  left join players p
    on p.lens_player_id = s.lens_player_id
  where gm.gk_side is not null
    and s.side is not null
    and s.side <> gm.gk_side
    and s.result in ('SavedShot', 'Goal')
    and not s.is_own_goal
    and s.situation is distinct from 'shootout'
    and s.minute between gm.on_min and gm.off_min
  order by m.match_date, s.minute;
$function$;

-- create or replace keeps the existing grants; restated so a fresh database
-- matches production.
grant execute on function public.get_goalkeeper_shots_faced(uuid, text, integer) to anon, authenticated, service_role;
