-- 0146: stop the match timeline inventing own goals.
--
-- ─────────────────────────────────────────────────────────────────────────
-- THE BUG
--
-- get_match_key_events did not read an own-goal flag from anywhere. It
-- GUESSED: any WhoScored goal with no Understat goal in the SAME MINUTE for
-- the same side was declared an own goal and moved to the other team.
--
-- The two providers count minutes differently. WhoScored stores the minute
-- that has started (4:59 is minute 4); Understat stores the minute being
-- played (4:59 is minute 5). A goal in the last second of a minute therefore
-- "had no Understat match", and a normal goal became an own goal on the
-- wrong side of the timeline:
--
--   Bournemouth 2-0 Sunderland, 2026-10-18   Tavernier 4:59 -> "Tavernier (OG)"
--   Bournemouth v Wolves,       2025-08-23   Tavernier 3:59 -> same bug
--
-- ─────────────────────────────────────────────────────────────────────────
-- THE FIX: use what the providers SAY, never the absence of something
--
-- A goal is an own goal when either provider explicitly records it as one:
--
--   1. WhoScored's is_own_goal flag. Reliable from the 2026/27 season, where
--      it agrees with Understat on every own goal (EPL 8 of 8, LaLiga 10 of 10).
--      Rows scraped in 2025/26 predate the flag and carry false throughout,
--      which is why it cannot be the only source.
--   2. An Understat shot with result 'OwnGoal' within a minute either way (the
--      minute conventions differ by one) AND by the same player, matched
--      through player_external_ids. The player check is not optional: in
--      Burnley v Brentford (2026-02-28) Jaidon Anthony scored at 46' and
--      Michael Kayode put through his own net at 47', and a minute-only match
--      makes Anthony's goal an own goal too. If either side of the bridge is
--      unmapped the minute alone decides, which is the old behaviour's
--      strictest case rather than its loosest.
--
-- Checked against every goal before applying. 2026/27: EPL 8 own goals and
-- LaLiga 10, both equal to WhoScored and to Understat (the old guess had 9 in
-- the EPL, the extra one being Tavernier). 2025/26 EPL: 40, against the old
-- guess's 42. The two it no longer flags are Tavernier's 3:59 goal above and
-- Anthony's, both wrongly flagged before. The one real difference of opinion
-- is Leeds v Arsenal (2026-01-31, 37'): WhoScored credits Madueke, Understat
-- calls it a Darlow own goal. It now shows as Madueke's goal for Arsenal; the
-- old guess showed "Madueke (OG)" in the Leeds column, which is wrong under
-- either reading.
--
-- Everything else in the function is unchanged, including the side flip:
-- WhoScored files an own goal under the scorer's own team, so it still moves
-- to the team that benefited (the same rule as get_team_goal_timeline, 0139).

create or replace function public.get_match_key_events(p_ws_match_id text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $function$
declare
  v_home_team_match text;
  v_home_ws text;
  v_us_match_id text;
  v_result jsonb;
begin
  -- Step 1: canonical home_team + Understat match id
  select m.home_team, us.external_id into v_home_team_match, v_us_match_id
  from match_external_ids ws
  join matches m on m.lens_match_id = ws.lens_match_id
  left join match_external_ids us on us.lens_match_id = m.lens_match_id and us.provider = 'understat'
  where ws.provider = 'whoscored' and ws.external_id = p_ws_match_id;

  -- Step 2: resolve the WhoScored home team name from the events
  select e.team_name_ws into v_home_ws
  from (select distinct team_name_ws from raw_whoscored_events_players where match_id_ws = p_ws_match_id) e
  join team_external_ids te on te.provider_name = e.team_name_ws and te.provider = 'whoscored'
  join teams t on t.lens_team_id = te.lens_team_id
  where exists (
    select 1 from team_external_ids te2
    where te2.lens_team_id = t.lens_team_id and te2.provider_name = v_home_team_match
  )
  limit 1;

  -- Fallback: direct name match
  if v_home_ws is null then
    select e.team_name_ws into v_home_ws
    from (select distinct team_name_ws from raw_whoscored_events_players where match_id_ws = p_ws_match_id) e
    where e.team_name_ws = v_home_team_match
    limit 1;
  end if;

  with
  -- Understat's explicit own goals for this match, with the scorer's lens id
  us_own_goals as (
    select u.minute, pu.lens_player_id
    from raw_understat_shots_players u
    left join player_external_ids pu on pu.provider = 'understat' and pu.external_id = u.player_id_us
    where u.match_id_us = v_us_match_id and u.result = 'OwnGoal'
  ),
  raw_events as (
    select
      e.event_type, e.player_id_ws, e.team_name_ws, e.minute, e.second, e.card_type,
      coalesce(e.is_own_goal, false) as ws_own_goal
    from raw_whoscored_events_players e
    where e.match_id_ws = p_ws_match_id
      and e.event_type in ('Goal', 'Card', 'SubstitutionOn', 'SubstitutionOff')
  ),
  with_names as (
    select
      re.*,
      pe.lens_player_id as scorer_lens_id,
      coalesce(p.name, 'Unknown') as player_name,
      replace(p.normalized_name, ' ', '-') as player_slug,
      case when re.team_name_ws = v_home_ws then 'home' else 'away' end as raw_side
    from raw_events re
    left join player_external_ids pe on pe.provider = 'whoscored' and pe.external_id = re.player_id_ws
    left join players p on p.lens_player_id = pe.lens_player_id
  ),
  -- An own goal only when a provider SAYS so. See the header for why.
  goals_with_og as (
    select
      wn.*,
      (
        wn.event_type = 'Goal'
        and (
          wn.ws_own_goal
          or exists (
            select 1 from us_own_goals og
            where abs(og.minute - wn.minute) <= 1
              and (og.lens_player_id = wn.scorer_lens_id
                   or og.lens_player_id is null
                   or wn.scorer_lens_id is null)
          )
        )
      ) as is_own_goal
    from with_names wn
  ),
  -- Own goals are filed under the scorer's team; move them to the team that benefited
  events_with_side as (
    select
      g.*,
      case
        when g.is_own_goal then
          case when g.raw_side = 'home' then 'away' else 'home' end
        else g.raw_side
      end as side
    from goals_with_og g
  ),
  subs_off as (
    select *, row_number() over (partition by team_name_ws, minute order by second) as rn
    from events_with_side where event_type = 'SubstitutionOff'
  ),
  subs_on as (
    select *, row_number() over (partition by team_name_ws, minute order by second) as rn
    from events_with_side where event_type = 'SubstitutionOn'
  ),
  paired_subs as (
    select
      'Substitution' as event_type,
      soff.team_name_ws as team,
      soff.side,
      soff.minute,
      soff.second,
      null::text as card_type,
      false as is_own_goal,
      soff.player_name as player_off_name,
      soff.player_slug as player_off_slug,
      son.player_name as player_on_name,
      son.player_slug as player_on_slug
    from subs_off soff
    join subs_on son on son.team_name_ws = soff.team_name_ws and son.minute = soff.minute and son.rn = soff.rn
  ),
  goals_and_cards as (
    select
      event_type, team_name_ws as team, side, minute, second, card_type, is_own_goal,
      player_name, player_slug,
      null::text as player_off_name, null::text as player_off_slug
    from events_with_side
    where event_type in ('Goal', 'Card')
  ),
  all_events as (
    select event_type, team, side, minute, second, card_type, is_own_goal,
      player_name, player_slug,
      player_off_name as secondary_name, player_off_slug as secondary_slug
    from goals_and_cards
    union all
    select event_type, team, side, minute, second, card_type, is_own_goal,
      player_on_name, player_on_slug,
      player_off_name, player_off_slug
    from paired_subs
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'event_type', ae.event_type,
      'team', ae.team,
      'side', ae.side,
      'minute', ae.minute,
      'second', ae.second,
      'card_type', ae.card_type,
      'is_own_goal', ae.is_own_goal,
      'player_name', ae.player_name,
      'player_slug', ae.player_slug,
      'secondary_name', ae.secondary_name,
      'secondary_slug', ae.secondary_slug
    ) order by ae.minute, ae.second
  ), '[]'::jsonb) into v_result
  from all_events ae;

  return v_result;
end;
$function$;
