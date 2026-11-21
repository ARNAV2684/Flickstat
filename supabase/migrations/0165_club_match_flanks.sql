-- 0165: how each side attacked, by route, for the club match page's
-- "How They Attacked" card. Replaces get_match_flank_stats for club matches.
--
-- The old RPC got three things wrong (see the flank-viz notes):
--   1. it mirrored left and right for shots (Understat y < 0.333 is the RIGHT
--      touchline, as WhoScored y = 0 is);
--   2. it counted every completed pass ending in the final third as an
--      "attack", passes already inside it included;
--   3. it bucketed xG by where the shot was taken, which puts ~90% in the
--      centre and says nothing about how the team attacked.
--
-- The method here:
--   * Possessions are rebuilt from WhoScored event order (the number after
--     the underscore in whoscored_event_id), on-ball events only. A new
--     possession starts when the team or the half changes.
--   * An attack is a possession's first entry into the final third
--     (x >= 66.67, WhoScored coordinates are per team, attacking to x = 100):
--       - a completed pass from below the line: a pass entry, channel from
--         where it ended (end_y > 66.67 is the LEFT, < 33.33 the RIGHT);
--       - the ball crossing the line between two events: a carry entry,
--         channel from where it arrived;
--       - a possession that starts in the final third: won_high, a fourth
--         route that is not a channel.
--   * Every open-play shot (club_shots, so Understat or BSD) is matched to
--     the shooter's WhoScored shot event within a minute, and its xG credited
--     to the route its possession came in by. A shot whose possession never
--     entered is kept under 'none'. Set pieces and penalties are left out.
--
-- Validated against the Barcelona 2026/27 numbers worked out by hand: entries
-- left/centre/right/won_high 173/84/139/230 against 172/83/139/230, every
-- open-play shot credited to a route.
--
-- Computing this needs every event of a match, so it is stored per match in
-- club_match_flanks, filled by refresh_club_match_flanks() from the daily
-- pipeline. get_match_attack_routes() reads the match and the side's season
-- so far from the table.

create table if not exists public.club_match_flanks (
  lens_match_id uuid not null references public.matches (lens_match_id) on delete cascade,
  team_name_ws  text not null,
  side          text not null check (side in ('home', 'away')),
  lens_team_id  uuid,
  channel       text not null check (channel in ('left', 'centre', 'right', 'won_high', 'none')),
  attacks       int not null default 0,
  by_pass       int not null default 0,
  by_carry      int not null default 0,
  op_shots      int not null default 0,
  op_xg         numeric not null default 0,
  refreshed_at  timestamptz not null default now(),
  primary key (lens_match_id, team_name_ws, channel)
);

create index if not exists club_match_flanks_team_idx on public.club_match_flanks (lens_team_id);

-- Read only through the SECURITY DEFINER functions below.
alter table public.club_match_flanks enable row level security;

-- ─── One match ─────────────────────────────────────────────────────────────
create or replace function public.compute_match_flanks(p_ws_match_id text)
returns table (team_name_ws text, channel text, attacks int, by_pass int, by_carry int, op_shots int, op_xg numeric)
language sql
stable security definer
set search_path to 'public'
as $function$
with ev as (
  select e.*, split_part(e.whoscored_event_id, '_', 2)::int as idx
  from raw_whoscored_events_players e
  where e.match_id_ws = p_ws_match_id
    and e.event_type in ('Pass', 'BallTouch', 'TakeOn', 'SavedShot', 'MissedShots', 'ShotOnPost', 'Goal',
                         'Dispossessed', 'BallRecovery', 'Interception', 'KeeperPickup', 'Clearance', 'Claim', 'Punch')
    and not (e.event_type = 'Goal' and coalesce(e.is_own_goal, false))
),
seq as (
  select ev.*,
         case when lag(ev.team_name_ws) over w is distinct from ev.team_name_ws
                or lag(ev.period) over w is distinct from ev.period then 1 else 0 end as brk,
         lag(ev.x) over w as prev_x
  from ev
  window w as (order by idx)
),
pos as (
  select seq.*, sum(brk) over (order by idx) as pid from seq
),
first_ev as (
  select distinct on (pid) pid, x as x0 from pos order by pid, idx
),
cand as (
  select p.pid, p.team_name_ws, p.idx,
    case
      when fe.x0 >= 66.67 then 'won_high'
      when p.event_type = 'Pass' and p.outcome = 'Successful' and p.x < 66.67 and p.end_x >= 66.67 then 'pass'
      when p.x >= 66.67 and p.prev_x < 66.67 and p.brk = 0 then 'carry'
    end as how,
    case
      when p.event_type = 'Pass' and p.outcome = 'Successful' and p.x < 66.67 and p.end_x >= 66.67 then p.end_y
      else p.y
    end as yy
  from pos p
  join first_ev fe using (pid)
),
entries as (
  select distinct on (pid) pid, team_name_ws, idx, how,
    case when how = 'won_high' then 'won_high'
         when yy > 66.67 then 'left'
         when yy < 33.33 then 'right'
         else 'centre' end as channel
  from cand
  where how is not null
  order by pid, idx
),
mm as (
  select lens_match_id from match_external_ids
  where provider = 'whoscored' and external_id = p_ws_match_id
),
shots as (
  select s.xg, s.minute, pe.external_id as player_ws
  from club_shots s
  join mm using (lens_match_id)
  left join player_external_ids pe on pe.lens_player_id = s.lens_player_id and pe.provider = 'whoscored'
  where s.situation = 'OpenPlay' and not s.is_own_goal
),
linked as (
  select s.xg,
    (select p.pid from pos p
      where p.player_id_ws = s.player_ws
        and p.event_type in ('SavedShot', 'MissedShots', 'ShotOnPost', 'Goal')
        and abs(p.minute - s.minute) <= 1
      order by abs(p.minute - s.minute), p.idx
      limit 1) as pid,
    (select p.team_name_ws from pos p where p.player_id_ws = s.player_ws limit 1) as team
  from shots s
),
shot_rows as (
  select coalesce(en.team_name_ws, l.team) as team_name_ws,
         coalesce(en.channel, 'none') as channel,
         count(*)::int as op_shots,
         coalesce(sum(l.xg), 0)::numeric as op_xg
  from linked l
  left join entries en on en.pid = l.pid
  group by 1, 2
),
entry_rows as (
  select team_name_ws, channel,
         count(*)::int as attacks,
         (count(*) filter (where how = 'pass'))::int as by_pass,
         (count(*) filter (where how = 'carry'))::int as by_carry
  from entries
  group by 1, 2
)
select coalesce(e.team_name_ws, s.team_name_ws), coalesce(e.channel, s.channel),
       coalesce(e.attacks, 0), coalesce(e.by_pass, 0), coalesce(e.by_carry, 0),
       coalesce(s.op_shots, 0), coalesce(s.op_xg, 0)
from entry_rows e
full join shot_rows s on s.team_name_ws = e.team_name_ws and s.channel = e.channel
where coalesce(e.team_name_ws, s.team_name_ws) is not null;
$function$;

-- ─── Store it ──────────────────────────────────────────────────────────────
-- Recomputes every played club match from the last p_days days (shots and
-- their xG can land a day or two after the events), plus any played match
-- that has no rows yet. Returns how many matches it wrote.
create or replace function public.refresh_club_match_flanks(p_days int default 14)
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
           or not exists (select 1 from club_match_flanks f where f.lens_match_id = m.lens_match_id))
      and exists (select 1 from raw_whoscored_events_players e where e.match_id_ws = x.external_id)
  loop
    select e.team_name_ws into v_home_ws
    from (select distinct team_name_ws from raw_whoscored_events_players where match_id_ws = r.ws) e
    join team_external_ids te on te.provider_name = e.team_name_ws and te.provider = 'whoscored'
    where exists (select 1 from team_external_ids te2
                  where te2.lens_team_id = te.lens_team_id and te2.provider_name = r.home_team)
    limit 1;
    v_home_ws := coalesce(v_home_ws, r.home_team);

    delete from club_match_flanks where lens_match_id = r.lens_match_id;
    insert into club_match_flanks (lens_match_id, team_name_ws, side, lens_team_id, channel,
                                   attacks, by_pass, by_carry, op_shots, op_xg)
    select r.lens_match_id, f.team_name_ws,
           case when f.team_name_ws = v_home_ws then 'home' else 'away' end,
           (select te.lens_team_id from team_external_ids te
             where te.provider = 'whoscored' and te.provider_name = f.team_name_ws limit 1),
           f.channel, f.attacks, f.by_pass, f.by_carry, f.op_shots, f.op_xg
    from compute_match_flanks(r.ws) f;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$function$;

revoke all on function public.refresh_club_match_flanks(int) from public, anon, authenticated;
revoke all on function public.compute_match_flanks(text) from public, anon, authenticated;

-- ─── The card ──────────────────────────────────────────────────────────────
-- { home: { routes, season, season_matches, last_actions, set_pieces }, away }
--   routes / season: { left|centre|right|won_high|none: {attacks, by_pass,
--                      by_carry, shots, xg} }  (season = the side's matches
--                      this season before this one, summed)
--   last_actions:    open-play shots by Understat's last action; null when
--                    the shots came from BSD, which does not record it
--   set_pieces:      { shots, xg } of everything that was not open play
create or replace function public.get_match_attack_routes(p_lens_match_id uuid)
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $function$
with m as (
  select lens_match_id, match_date, season, competition from matches where lens_match_id = p_lens_match_id
),
here as (
  select f.* from club_match_flanks f join m using (lens_match_id)
),
sides as (
  select distinct side, team_name_ws, lens_team_id from here
),
prior as (
  select sd.side, f.channel,
         sum(f.attacks) as attacks, sum(f.by_pass) as by_pass, sum(f.by_carry) as by_carry,
         sum(f.op_shots) as shots, sum(f.op_xg) as xg,
         count(distinct f.lens_match_id) as n
  from sides sd
  join club_match_flanks f on f.lens_team_id = sd.lens_team_id
  join matches pm on pm.lens_match_id = f.lens_match_id
  join m on pm.season = m.season and pm.competition = m.competition and pm.match_date < m.match_date
  group by 1, 2
),
shots as (
  select case when s.side = 'h' then 'home' else 'away' end as team_side, s.*
  from club_shots s join m using (lens_match_id)
  where not s.is_own_goal
)
select jsonb_object_agg(sd.side, jsonb_build_object(
  'routes', coalesce((
    select jsonb_object_agg(h.channel, jsonb_build_object(
      'attacks', h.attacks, 'by_pass', h.by_pass, 'by_carry', h.by_carry,
      'shots', h.op_shots, 'xg', round(h.op_xg, 3)))
    from here h where h.side = sd.side), '{}'::jsonb),
  'season', coalesce((
    select jsonb_object_agg(p.channel, jsonb_build_object(
      'attacks', p.attacks, 'by_pass', p.by_pass, 'by_carry', p.by_carry,
      'shots', p.shots, 'xg', round(p.xg, 3)))
    from prior p where p.side = sd.side), '{}'::jsonb),
  'season_matches', coalesce((
    select count(distinct f.lens_match_id)
    from club_match_flanks f
    join matches pm on pm.lens_match_id = f.lens_match_id
    join m on pm.season = m.season and pm.competition = m.competition and pm.match_date < m.match_date
    where f.lens_team_id = sd.lens_team_id), 0),
  'last_actions', case
    when exists (select 1 from shots s where s.team_side = sd.side and s.situation = 'OpenPlay' and s.source = 'bsd') then null
    else coalesce((
      select jsonb_agg(jsonb_build_object('action', a.act, 'n', a.n) order by a.n desc)
      from (select coalesce(nullif(s.last_action, 'None'), 'Other') as act, count(*) as n
              from shots s where s.team_side = sd.side and s.situation = 'OpenPlay' group by 1) a
    ), '[]'::jsonb)
  end,
  'set_pieces', (
    select jsonb_build_object('shots', count(*), 'xg', round(coalesce(sum(s.xg), 0)::numeric, 3))
    from shots s where s.team_side = sd.side and s.situation <> 'OpenPlay')
))
from sides sd;
$function$;

grant execute on function public.get_match_attack_routes(uuid) to anon, authenticated;

comment on function public.get_match_attack_routes(uuid) is
  'How each side of a club match attacked: entries into the final third by route, open-play shots and xG credited to the route, the side''s season so far, how the chances were made, set pieces. See migration 0165.';
