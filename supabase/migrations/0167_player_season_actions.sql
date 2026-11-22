-- 0167: season action counts for the home page's Season Player Comparison.
--
-- The redesigned scatter compares players on four stats the scatter RPC did
-- not have: shots, progressive passes, progressive carries, and tackles won
-- plus interceptions. Shots come from club_shots (Understat or BSD, own goals
-- excluded); the rest from WhoScored events, stored per WhoScored player,
-- competition and season in club_player_season_actions and refreshed by the
-- daily pipeline (~4s a league for a full season).
--
--   prog_passes   completed passes WhoScored flags as progressive
--   prog_carries  derived: WhoScored has no carry events. A carry is the
--                 ball moving with one player between two of his on-ball
--                 events: from where a team-mate's completed pass to him
--                 ended (or where his own recovery, interception, tackle,
--                 take-on or touch happened) to where his next action starts,
--                 within the same half. It is progressive when it moves the
--                 ball at least 10 units (about 10 m) towards goal, starts
--                 outside the side's own 40%, and is under 60 units (longer
--                 gaps are missing events, not carries).
--   tackles_won   successful tackles
--   interceptions interceptions
--
-- get_season_player_scatter is recreated with five more columns (shots,
-- prog_passes, prog_carries, tackles_won, interceptions) and the player's
-- page slug; every existing
-- column is unchanged.

create table if not exists public.club_player_season_actions (
  player_id_ws      text not null,
  competition_code  text not null,
  season_start_year smallint not null,
  prog_passes       int not null default 0,
  prog_carries      int not null default 0,
  tackles_won       int not null default 0,
  interceptions     int not null default 0,
  refreshed_at      timestamptz not null default now(),
  primary key (player_id_ws, competition_code, season_start_year)
);

alter table public.club_player_season_actions enable row level security;

create or replace function public.refresh_club_player_season_actions()
returns int
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  r record;
  v_n int := 0;
begin
  for r in
    select c.code, s.start_year
    from competitions c
    join seasons s on s.season_id = display_season_id(c.competition_id)
    where c.code in ('EPL', 'LALIGA')
  loop
    delete from club_player_season_actions
     where competition_code = r.code and season_start_year = r.start_year;

    insert into club_player_season_actions
      (player_id_ws, competition_code, season_start_year, prog_passes, prog_carries, tackles_won, interceptions)
    with ev as (
      select e.match_id_ws, e.player_id_ws, e.team_name_ws, e.event_type, e.outcome, e.period,
             e.x, e.y, e.end_x, e.end_y, e.receiver_player_id_ws, e.is_progressive,
             split_part(e.whoscored_event_id, '_', 2)::int as idx
      from raw_whoscored_events_players e
      where e.competition_code = r.code and e.season_start_year = r.start_year
        and e.x is not null
        and e.event_type in ('Pass', 'BallTouch', 'TakeOn', 'SavedShot', 'MissedShots', 'ShotOnPost', 'Goal',
                             'Dispossessed', 'BallRecovery', 'Interception', 'Tackle', 'Clearance', 'Foul',
                             'Aerial', 'Challenge', 'BlockedPass', 'KeeperPickup', 'Claim')
    ),
    seq as (
      select ev.*,
             lag(player_id_ws) over w as pp, lag(team_name_ws) over w as pt,
             lag(event_type) over w as pe, lag(outcome) over w as po,
             lag(x) over w as px, lag(end_x) over w as pex,
             lag(receiver_player_id_ws) over w as prc, lag(period) over w as pper
      from ev
      window w as (partition by match_id_ws order by idx)
    ),
    carries as (
      select player_id_ws, x,
        case
          when pe = 'Pass' and po = 'Successful' and pt = team_name_ws
               and (prc = player_id_ws or prc is null) and pp <> player_id_ws then pex
          when pp = player_id_ws and pe in ('BallRecovery', 'Interception', 'TakeOn', 'BallTouch', 'Tackle') then px
        end as sx
      from seq
      where pper = period
        and event_type in ('Pass', 'BallTouch', 'TakeOn', 'SavedShot', 'MissedShots', 'ShotOnPost', 'Goal', 'Dispossessed')
    ),
    prog_carries as (
      select player_id_ws, count(*)::int as n
      from carries
      where sx is not null and sx >= 40 and x - sx >= 10 and x - sx <= 60
      group by 1
    ),
    counts as (
      select player_id_ws,
             (count(*) filter (where event_type = 'Pass' and outcome = 'Successful' and is_progressive))::int as prog_passes,
             (count(*) filter (where event_type = 'Tackle' and outcome = 'Successful'))::int as tackles_won,
             (count(*) filter (where event_type = 'Interception'))::int as interceptions
      from ev
      group by 1
    )
    select c.player_id_ws, r.code, r.start_year, c.prog_passes, coalesce(pc.n, 0), c.tackles_won, c.interceptions
    from counts c
    left join prog_carries pc using (player_id_ws)
    where c.player_id_ws is not null;

    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$function$;

revoke all on function public.refresh_club_player_season_actions() from public, anon, authenticated;

drop function if exists public.get_season_player_scatter(integer, text);

create function public.get_season_player_scatter(min_minutes integer default 450, p_competition_code text default 'EPL'::text)
 returns table(lens_player_id uuid, name text, photo_url text, cutout_url text, position_raw text, position_cat text,
               team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text,
               market_value_eur integer, games_us integer, minutes_us integer, goals_us integer, npg_us integer,
               assists_us integer, npxg_us double precision, xa_us double precision, key_passes_us integer,
               xg_chain_us double precision, xg_buildup_us double precision, yellow_cards_us integer,
               red_cards_us integer, overall_rating_ws numeric, successful_take_ons integer,
               shots integer, prog_passes integer, prog_carries integer, tackles_won integer, interceptions integer,
               slug text)
 language sql
 stable security definer
 set search_path to 'public'
 set statement_timeout to '60s'
as $function$
  with season as materialized (
    select s.start_year, c.name as competition_name
    from competitions c
    join seasons s on s.season_id = display_season_id(c.competition_id)
    where c.code = p_competition_code
  ),
  dribble_counts as (
    select ev.player_id_ws, count(*)::integer as successful_take_ons
    from raw_whoscored_events_players ev, season se
    where ev.event_type = 'TakeOn'
      and ev.outcome = 'Successful'
      and ev.competition_code = p_competition_code
      and ev.season_start_year = se.start_year
    group by ev.player_id_ws
  ),
  shot_counts as (
    select s.lens_player_id, count(*)::integer as shots
    from club_shots s
    join matches m on m.lens_match_id = s.lens_match_id
    join season se on m.competition = se.competition_name and m.season = se.start_year::text
    where not s.is_own_goal and s.lens_player_id is not null
    group by 1
  ),
  ranked as (
    select distinct on (p.lens_player_id)
      p.lens_player_id,
      p.name,
      p.photo_url,
      p.cutout_url,
      p."position" as position_raw,
      normalize_position(p."position") as position_cat,
      t.name as team_name,
      t.badge_url,
      t.logo_url,
      t.colour_primary,
      t.colour_secondary,
      (replace(replace(replace(coalesce(tm.market_value_tm, '0'), '€', ''), 'm', ''), 'k', '')::numeric *
       case
        when tm.market_value_tm ilike '%m' then 1000000
        when tm.market_value_tm ilike '%k' then 1000
        else 1
       end)::integer as market_value_eur,
      us.games_us,
      us.minutes_us,
      us.goals_us,
      us.npg_us,
      us.assists_us,
      us.npxg_us,
      us.xa_us,
      us.key_passes_us,
      us.xg_chain_us,
      us.xg_buildup_us,
      us.yellow_cards_us,
      us.red_cards_us,
      ws.overall_rating_ws,
      coalesce(dc.successful_take_ons, 0)::integer as successful_take_ons,
      coalesce(sc.shots, 0)::integer as shots,
      coalesce(pa.prog_passes, 0)::integer as prog_passes,
      coalesce(pa.prog_carries, 0)::integer as prog_carries,
      coalesce(pa.tackles_won, 0)::integer as tackles_won,
      coalesce(pa.interceptions, 0)::integer as interceptions,
      replace(p.normalized_name, ' ', '-') as slug
    from season se
    join mv_player_season_totals us
      on us.competition_code = p_competition_code and us.season_start_year = se.start_year
    join players p on p.lens_player_id = us.lens_player_id
    join teams t on t.lens_team_id = p.current_team_id
    left join player_external_ids pei_ws
      on pei_ws.lens_player_id = p.lens_player_id and pei_ws.provider = 'whoscored'
    left join raw_whoscored_player_profiles ws
      on ws.player_id_ws = pei_ws.external_id
     and ws.season_start_year = se.start_year
     and ws.competition_code = p_competition_code
    left join dribble_counts dc
      on dc.player_id_ws = pei_ws.external_id
    left join club_player_season_actions pa
      on pa.player_id_ws = pei_ws.external_id
     and pa.competition_code = p_competition_code
     and pa.season_start_year = se.start_year
    left join shot_counts sc
      on sc.lens_player_id = p.lens_player_id
    left join player_external_ids pei_tm
      on pei_tm.lens_player_id = p.lens_player_id and pei_tm.provider = 'transfermarkt'
    left join raw_transfermarkt_players tm
      on tm.player_id_tm = pei_tm.external_id
    where us.minutes_us >= min_minutes
      and normalize_position(p."position") is not null
    order by p.lens_player_id, us.minutes_us desc nulls last, us.npxg_us desc nulls last
  )
  select * from ranked
  order by npxg_us desc;
$function$;

grant execute on function public.get_season_player_scatter(integer, text) to anon, authenticated;
