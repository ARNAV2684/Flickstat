-- 0166: zone control for the club match page's Zone Dominance card.
--
-- get_match_heatmap counted every on-ball touch in six zones (thirds split at
-- halfway), keepers included, over the whole match. As a measure of
-- "dominance" that had three problems:
--   * a side passing it around its own back line "won" its defensive third,
--     with goal kicks and keeper passes inflating it further;
--   * splitting at halfway put a midfielder on the centre line in one zone or
--     the other almost at random;
--   * one number for 90 minutes hides how the game changed after a goal.
--
-- This stores, per match and side, actions in nine zones (thirds by left /
-- centre / right lanes, in the side's own direction: third 0 is its own,
-- lane 0 its left, WhoScored y > 66.67), by half and by game state at the
-- time (level / ahead / behind for that side):
--   on_ball    passes, ball touches, take-ons and shots
--   defensive  successful tackles, interceptions and ball recoveries, i.e.
--              where the side won the ball back
-- Every goalkeeper action is left out: the lineup's GK and anyone who made a
-- keeper action (pick-up, claim, punch, save, smother, sweeper) that match.
-- Game state counts goals before the event in WhoScored's event order, own
-- goals credited to the other side.
--
-- Filled by refresh_club_match_zones() from the daily pipeline, read by
-- get_match_zone_control(), which also returns the goals (so the card can
-- time each game state) and each side's field tilt over its earlier matches.

create table if not exists public.club_match_zones (
  lens_match_id uuid not null references public.matches (lens_match_id) on delete cascade,
  team_name_ws  text not null,
  side          text not null check (side in ('home', 'away')),
  lens_team_id  uuid,
  third         smallint not null check (third between 0 and 2),
  lane          smallint not null check (lane between 0 and 2),
  half          smallint not null check (half in (1, 2)),
  state         text not null check (state in ('level', 'ahead', 'behind')),
  on_ball       int not null default 0,
  defensive     int not null default 0,
  refreshed_at  timestamptz not null default now(),
  primary key (lens_match_id, team_name_ws, third, lane, half, state)
);

create index if not exists club_match_zones_team_idx on public.club_match_zones (lens_team_id);

alter table public.club_match_zones enable row level security;

create or replace function public.compute_match_zones(p_ws_match_id text)
returns table (team_name_ws text, third int, lane int, half int, state text, on_ball int, defensive int)
language sql
stable security definer
set search_path to 'public'
as $function$
with ev as (
  select e.*, split_part(e.whoscored_event_id, '_', 2)::int as idx
  from raw_whoscored_events_players e
  where e.match_id_ws = p_ws_match_id
),
teams as (
  select distinct ev.team_name_ws from ev where ev.team_name_ws is not null
),
keepers as (
  select l.player_id_ws from raw_whoscored_lineups l
  where l.match_id_ws = p_ws_match_id and l.position_ws = 'GK'
  union
  select ev.player_id_ws from ev
  where ev.event_type in ('KeeperPickup', 'Claim', 'Punch', 'Save', 'Smother', 'KeeperSweeper')
    and ev.player_id_ws is not null
),
goals as (
  select g.idx,
    case when coalesce(g.is_own_goal, false)
         then (select t.team_name_ws from teams t where t.team_name_ws <> g.team_name_ws limit 1)
         else g.team_name_ws end as scorer
  from ev g
  where g.event_type = 'Goal'
),
acts as (
  select e.team_name_ws, e.idx, e.x, e.y, e.period,
    case when e.event_type in ('Pass', 'BallTouch', 'TakeOn', 'SavedShot', 'MissedShots', 'ShotOnPost')
              or (e.event_type = 'Goal' and not coalesce(e.is_own_goal, false)) then 'on'
         when (e.event_type = 'Tackle' and e.outcome = 'Successful')
              or e.event_type in ('Interception', 'BallRecovery') then 'def'
    end as kind
  from ev e
  where e.x is not null and e.y is not null
    and e.period in ('FirstHalf', 'SecondHalf')
    and (e.player_id_ws is null or e.player_id_ws not in (select k.player_id_ws from keepers k where k.player_id_ws is not null))
),
scored as (
  select a.*,
    (select count(*) from goals g where g.idx < a.idx and g.scorer = a.team_name_ws) as gf,
    (select count(*) from goals g where g.idx < a.idx and g.scorer <> a.team_name_ws) as ga
  from acts a
  where a.kind is not null
)
select s.team_name_ws,
  case when s.x < 33.33 then 0 when s.x < 66.67 then 1 else 2 end,
  case when s.y > 66.67 then 0 when s.y < 33.33 then 2 else 1 end,
  case when s.period = 'FirstHalf' then 1 else 2 end,
  case when s.gf > s.ga then 'ahead' when s.gf < s.ga then 'behind' else 'level' end,
  (count(*) filter (where s.kind = 'on'))::int,
  (count(*) filter (where s.kind = 'def'))::int
from scored s
group by 1, 2, 3, 4, 5;
$function$;

-- Same window as refresh_club_match_flanks: the last p_days of played
-- matches, plus any played match with no rows yet. Returns matches written.
create or replace function public.refresh_club_match_zones(p_days int default 14)
returns int
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  r record;
  v_home_ws text;
  v_n int := 0;
begin
  for r in
    select m.lens_match_id, m.home_team, x.external_id as ws
    from matches m
    join match_external_ids x on x.lens_match_id = m.lens_match_id and x.provider = 'whoscored'
    where m.home_score is not null
      and m.competition in ('Premier League', 'La Liga')
      and m.season = (select max(season) from matches where competition in ('Premier League', 'La Liga'))
      and (m.match_date >= current_date - p_days
           or not exists (select 1 from club_match_zones z where z.lens_match_id = m.lens_match_id))
      and exists (select 1 from raw_whoscored_events_players e where e.match_id_ws = x.external_id)
  loop
    select e.team_name_ws into v_home_ws
    from (select distinct team_name_ws from raw_whoscored_events_players where match_id_ws = r.ws) e
    join team_external_ids te on te.provider_name = e.team_name_ws and te.provider = 'whoscored'
    where exists (select 1 from team_external_ids te2
                  where te2.lens_team_id = te.lens_team_id and te2.provider_name = r.home_team)
    limit 1;
    v_home_ws := coalesce(v_home_ws, r.home_team);

    delete from club_match_zones where lens_match_id = r.lens_match_id;
    insert into club_match_zones (lens_match_id, team_name_ws, side, lens_team_id, third, lane, half, state, on_ball, defensive)
    select r.lens_match_id, z.team_name_ws,
           case when z.team_name_ws = v_home_ws then 'home' else 'away' end,
           (select te.lens_team_id from team_external_ids te
             where te.provider = 'whoscored' and te.provider_name = z.team_name_ws limit 1),
           z.third, z.lane, z.half, z.state, z.on_ball, z.defensive
    from compute_match_zones(r.ws) z;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$function$;

revoke all on function public.refresh_club_match_zones(int) from public, anon, authenticated;
revoke all on function public.compute_match_zones(text) from public, anon, authenticated;

-- { home: { zones: [{third, lane, half, state, on_ball, defensive}],
--           season_tilt, season_matches },
--   away: {...},
--   goals: [{minute, period, side}] }
-- season_tilt: the side's share of on-ball actions in the two final thirds
-- (its attacking third against the opponent's) over its earlier matches this
-- season; null before its first.
create or replace function public.get_match_zone_control(p_lens_match_id uuid)
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $function$
with m as (
  select lens_match_id, match_date, season, competition from matches where lens_match_id = p_lens_match_id
),
here as (
  select z.* from club_match_zones z join m using (lens_match_id)
),
sides as (
  select distinct side, lens_team_id from here
),
prior_matches as (
  select sd.side, z.lens_match_id
  from sides sd
  join club_match_zones z on z.lens_team_id = sd.lens_team_id
  join matches pm on pm.lens_match_id = z.lens_match_id
  join m on pm.season = m.season and pm.competition = m.competition and pm.match_date < m.match_date
  group by 1, 2
),
tilt as (
  select pmt.side,
         count(distinct pmt.lens_match_id) as n,
         sum(z.on_ball) filter (where z.third = 2 and z.lens_team_id = sd.lens_team_id) as own_att,
         sum(z.on_ball) filter (where z.third = 2 and z.lens_team_id is distinct from sd.lens_team_id) as opp_att
  from prior_matches pmt
  join sides sd on sd.side = pmt.side
  join club_match_zones z on z.lens_match_id = pmt.lens_match_id
  group by 1
),
ws as (
  select x.external_id from match_external_ids x join m using (lens_match_id) where x.provider = 'whoscored'
)
select jsonb_build_object(
  'home', jsonb_build_object(
    'zones', coalesce((select jsonb_agg(jsonb_build_object('third', h.third, 'lane', h.lane, 'half', h.half, 'state', h.state,
                                                           'on_ball', h.on_ball, 'defensive', h.defensive))
                       from here h where h.side = 'home'), '[]'::jsonb),
    'season_tilt', (select round(t.own_att::numeric / nullif(t.own_att + t.opp_att, 0), 4) from tilt t where t.side = 'home'),
    'season_matches', coalesce((select t.n from tilt t where t.side = 'home'), 0)),
  'away', jsonb_build_object(
    'zones', coalesce((select jsonb_agg(jsonb_build_object('third', h.third, 'lane', h.lane, 'half', h.half, 'state', h.state,
                                                           'on_ball', h.on_ball, 'defensive', h.defensive))
                       from here h where h.side = 'away'), '[]'::jsonb),
    'season_tilt', (select round(t.own_att::numeric / nullif(t.own_att + t.opp_att, 0), 4) from tilt t where t.side = 'away'),
    'season_matches', coalesce((select t.n from tilt t where t.side = 'away'), 0)),
  'goals', coalesce((
    select jsonb_agg(jsonb_build_object('minute', g->>'minute', 'period', g->>'period', 'side', g->>'side'))
    from ws, jsonb_array_elements(get_match_key_events(ws.external_id)) g
    where g->>'event_type' = 'Goal'), '[]'::jsonb)
)
where exists (select 1 from here);
$function$;

grant execute on function public.get_match_zone_control(uuid) to anon, authenticated;

comment on function public.get_match_zone_control(uuid) is
  'Zone control for a club match: on-ball and ball-winning actions in nine zones per side, by half and game state, keepers excluded; goals for timing; field tilt over earlier matches. See migration 0166.';
