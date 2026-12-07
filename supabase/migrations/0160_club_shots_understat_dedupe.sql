-- 0160: club_shots shows each Understat shot once.
--
-- Understat stored two matches with every shot twice, under two different
-- shot ids: Villarreal v Deportivo La Coruna (2026-09-05, 49 rows for 26
-- shots) and Nottingham Forest v Brighton (2025-11-30, one shot doubled).
-- The match page showed doubled shots and xG for them, and once season totals
-- came from our own data (0159), four Villarreal and Deportivo scorers had one
-- goal more on their shot map than in their season total.
--
-- The raw rows are left alone (raw stays raw). The view keeps one row per
-- match, player, minute, position and outcome, the lowest shot id. Nothing
-- else changes: the view is 0156's apart from the Understat branch's source.

create or replace view public.club_shots
with (security_invoker = true)
as
select
  us.understat_shot_id                 as shot_id,
  'understat'::text                    as source,
  um.lens_match_id,
  up.lens_player_id,
  us.player_id_us                      as provider_player_id,
  up.provider_player_name,
  ua.lens_player_id                    as assist_lens_player_id,
  us.minute,
  us.x,
  us.y,
  us.xg,
  us.result,
  us.situation,
  us.shot_type,
  us.last_action,
  us.side,
  (us.result = 'OwnGoal')              as is_own_goal,
  us.match_id_us,
  us.player_id_us,
  us.assisted_by_id_us
from (
  select distinct on (u.match_id_us, u.player_id_us, u.minute, u.x, u.y, u.result) u.*
  from public.raw_understat_shots_players u
  order by u.match_id_us, u.player_id_us, u.minute, u.x, u.y, u.result, u.understat_shot_id
) us
join public.match_external_ids um
  on um.provider = 'understat' and um.external_id = us.match_id_us
left join public.player_external_ids up
  on up.provider = 'understat' and up.external_id = us.player_id_us
left join public.player_external_ids ua
  on ua.provider = 'understat' and ua.external_id = us.assisted_by_id_us

union all

select
  'bsd_' || s.bsd_shot_id              as shot_id,
  'bsd'::text                          as source,
  bm.lens_match_id,
  bp.lens_player_id,
  s.bsd_api_id::text                   as provider_player_id,
  coalesce(bp.provider_player_name, rp.name) as provider_player_name,
  null::uuid                           as assist_lens_player_id,
  s.minute,
  case when s.goal_type = 'own' then s.pos_x / 100
       else 1 - s.pos_x / 100 end::float8 as x,
  case when s.goal_type = 'own' then s.pos_y / 100
       else 1 - s.pos_y / 100 end::float8 as y,
  case when s.goal_type = 'own' then 0
       else s.xg end::float8           as xg,
  case
    when s.shot_type = 'goal' and s.goal_type = 'own' then 'OwnGoal'
    when s.shot_type = 'goal'  then 'Goal'
    when s.shot_type = 'save'  then 'SavedShot'
    when s.shot_type = 'miss'  then 'MissedShots'
    when s.shot_type = 'block' then 'BlockedShot'
    when s.shot_type = 'post'  then 'ShotOnPost'
    else s.shot_type
  end                                  as result,
  case
    when s.situation in ('assisted', 'regular', 'fast-break')       then 'OpenPlay'
    when s.situation = 'corner'                                     then 'FromCorner'
    when s.situation in ('set-piece', 'throw-in-set-piece')         then 'SetPiece'
    when s.situation = 'free-kick'                                  then 'DirectFreekick'
    when s.situation = 'penalty'                                    then 'Penalty'
    else s.situation
  end                                  as situation,
  case
    when s.body_part = 'right-foot' then 'RightFoot'
    when s.body_part = 'left-foot'  then 'LeftFoot'
    when s.body_part = 'head'       then 'Head'
    when s.body_part = 'other'      then 'OtherBodyPart'
    else s.body_part
  end                                  as shot_type,
  null::text                           as last_action,
  case when coalesce(s.goal_type = 'own', false) <> coalesce(s.is_home, false)
       then 'h' else 'a' end           as side,
  coalesce(s.goal_type = 'own', false) as is_own_goal,
  null::text                           as match_id_us,
  null::text                           as player_id_us,
  null::text                           as assisted_by_id_us
from public.raw_bsd_league_shots s
join public.match_external_ids bm
  on bm.provider = 'bsd' and bm.external_id = s.bsd_event_id::text
left join public.player_external_ids bp
  on bp.provider = 'bsd' and bp.external_id = s.bsd_api_id::text
left join public.raw_bsd_league_players rp
  on rp.bsd_api_id = s.bsd_api_id
where s.situation is distinct from 'shootout'
  and not exists (
    select 1
    from public.match_external_ids um
    join public.raw_understat_shots_players us
      on us.match_id_us = um.external_id
    where um.provider = 'understat'
      and um.lens_match_id = bm.lens_match_id
  );

revoke all on public.club_shots from anon, authenticated;
