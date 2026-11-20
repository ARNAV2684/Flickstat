-- 0162: get_goalkeeper_shots_faced — every on-target shot a keeper faced.
--
-- Feeds the goalkeeper Save Map (frontend/components/player/save-map-*.tsx),
-- which replaces the old goal-frame card. That card plotted the keeper's own
-- WhoScored `Save` events: it knew where he stood, but not who shot, from
-- where, or how good the chance was, and get_goalkeeper_events returns no
-- fixture, so its match filter could never work on club pages.
--
-- DEFINITION. A shot the keeper faced is an OPPONENT shot in one of his
-- matches, from club_shots (Understat, or BSD where Understat is missing —
-- see 0156), that
--   • was on target: result 'SavedShot' or 'Goal';
--   • was not an own goal (not a shot at him — and Understat files own goals
--     under the conceding side anyway);
--   • was not a shootout kick (BSD tags those situation = 'shootout');
--   • happened while he was on the pitch.
-- Starting from the shot rather than from his Save event means every row
-- already carries the shooter, xG, situation, body part and location, with
-- no fuzzy minute matching between providers. The cost: 'SavedShot' is the
-- shot provider's call, so the save count can differ by one or two from
-- WhoScored's `Save` count for the same keeper.
--
-- ON THE PITCH. From the minute of his own SubstitutionOn (0 if he started)
-- to the earliest of his SubstitutionOff, red card or second yellow (999 if
-- none). Minute-level, so a shot in the same minute as a keeper change can
-- land on either keeper; that is rare enough to accept.
--
-- xGOT. club_shots has no xGOT column (Understat has no such number). BSD
-- does, in raw_bsd_league_shots, and the view's BSD rows carry
-- shot_id = 'bsd_' || bsd_shot_id, so it is joined back here rather than
-- widening the view every shot reader depends on. Null for Understat shots;
-- the frontend only uses xGOT for a summary when every shot in view has it.
--
-- Same scope rules as the other player RPCs (0087–0090): NULL arguments
-- resolve to the player's default competition-season.

create or replace function public.get_goalkeeper_shots_faced(
  p_lens_player_id uuid,
  p_competition_code text default null::text,
  p_season_start_year integer default null::integer
)
returns table (
  shot_id text,
  minute integer,
  x double precision,
  y double precision,
  xg double precision,
  xgot double precision,
  result text,
  situation text,
  shot_type text,
  shooter_name text,
  shooter_slug text,
  home_team text,
  away_team text,
  match_date date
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
  gk_matches as (
    select
      ge.match_id_ws,
      case
        when wsm.home_team = min(ge.team_name_ws) then 'h'
        when wsm.away_team = min(ge.team_name_ws) then 'a'
      end as gk_side,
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

grant execute on function public.get_goalkeeper_shots_faced(uuid, text, integer)
  to anon, authenticated, service_role;
