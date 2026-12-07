-- 0163: get_match_key_events also returns the half, a photo and a penalty flag.
--
-- The redesigned Key Events card on the club match page needs three things the
-- function did not return:
--   period     WhoScored's "FirstHalf" / "SecondHalf". The minute alone cannot
--              place an event: first-half stoppage runs to 50' and the second
--              half starts at 45', so 47' could be either side of half-time.
--   photo_url  the primary player's cutout (or photo): the scorer, the booked
--              player, the player coming on.
--   is_penalty goals only, from club_shots (Understat or BSD), as in 0162.
--
-- Every existing key is unchanged, so get_match_header (0162) and the other
-- callers are unaffected. A substitution takes the period of its "off" event.
-- Events are now ordered by half, then minute, so first-half stoppage sorts
-- before the second half.

create or replace function public.get_match_key_events(p_ws_match_id text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_home_team_match text;
  v_home_ws text;
  v_lens_match_id uuid;
  v_result jsonb;
begin
  select m.home_team, m.lens_match_id into v_home_team_match, v_lens_match_id
  from match_external_ids ws
  join matches m on m.lens_match_id = ws.lens_match_id
  where ws.provider = 'whoscored' and ws.external_id = p_ws_match_id;

  select e.team_name_ws into v_home_ws
  from (select distinct team_name_ws from raw_whoscored_events_players where match_id_ws = p_ws_match_id) e
  join team_external_ids te on te.provider_name = e.team_name_ws and te.provider = 'whoscored'
  join teams t on t.lens_team_id = te.lens_team_id
  where exists (
    select 1 from team_external_ids te2
    where te2.lens_team_id = t.lens_team_id and te2.provider_name = v_home_team_match
  )
  limit 1;

  if v_home_ws is null then
    select e.team_name_ws into v_home_ws
    from (select distinct team_name_ws from raw_whoscored_events_players where match_id_ws = p_ws_match_id) e
    where e.team_name_ws = v_home_team_match
    limit 1;
  end if;

  with
  us_own_goals as (
    select u.minute, u.lens_player_id
    from club_shots u
    where u.lens_match_id = v_lens_match_id and u.is_own_goal
  ),
  penalty_goals as (
    select u.minute, u.lens_player_id
    from club_shots u
    where u.lens_match_id = v_lens_match_id and u.result = 'Goal' and u.situation = 'Penalty'
  ),
  raw_events as (
    select
      e.event_type, e.player_id_ws, e.team_name_ws, e.minute, e.second, e.card_type, e.period,
      coalesce(e.is_own_goal, false) as ws_own_goal
    from raw_whoscored_events_players e
    where e.match_id_ws = p_ws_match_id
      and e.event_type in ('Goal', 'Card', 'SubstitutionOn', 'SubstitutionOff')
  ),
  with_names as (
    select
      re.*,
      pe.lens_player_id as scorer_lens_id,
      coalesce(p.name, ws_player_display_name(re.player_id_ws), case when re.event_type = 'Card' and re.player_id_ws is null then 'Coaching staff' end, 'Unknown') as player_name,
      replace(p.normalized_name, ' ', '-') as player_slug,
      coalesce(nullif(p.cutout_url, ''), p.photo_url) as photo_url,
      case when re.team_name_ws = v_home_ws then 'home' else 'away' end as raw_side
    from raw_events re
    left join player_external_ids pe on pe.provider = 'whoscored' and pe.external_id = re.player_id_ws
    left join players p on p.lens_player_id = pe.lens_player_id
  ),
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
      ) as is_own_goal,
      (
        wn.event_type = 'Goal'
        and wn.scorer_lens_id is not null
        and exists (
          select 1 from penalty_goals pg
          where pg.lens_player_id = wn.scorer_lens_id
            and abs(pg.minute - wn.minute) <= 1
        )
      ) as is_penalty
    from with_names wn
  ),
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
      soff.period,
      null::text as card_type,
      false as is_own_goal,
      false as is_penalty,
      soff.player_name as player_off_name,
      soff.player_slug as player_off_slug,
      son.player_name as player_on_name,
      son.player_slug as player_on_slug,
      son.photo_url as player_on_photo
    from subs_off soff
    join subs_on son on son.team_name_ws = soff.team_name_ws and son.minute = soff.minute and son.rn = soff.rn
  ),
  goals_and_cards as (
    select
      event_type, team_name_ws as team, side, minute, second, period, card_type, is_own_goal, is_penalty,
      player_name, player_slug, photo_url,
      null::text as player_off_name, null::text as player_off_slug
    from events_with_side
    where event_type in ('Goal', 'Card')
  ),
  all_events as (
    select event_type, team, side, minute, second, period, card_type, is_own_goal, is_penalty,
      player_name, player_slug, photo_url,
      player_off_name as secondary_name, player_off_slug as secondary_slug
    from goals_and_cards
    union all
    select event_type, team, side, minute, second, period, card_type, is_own_goal, is_penalty,
      player_on_name, player_on_slug, player_on_photo,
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
      'period', ae.period,
      'card_type', ae.card_type,
      'is_own_goal', ae.is_own_goal,
      'is_penalty', ae.is_penalty,
      'player_name', ae.player_name,
      'player_slug', ae.player_slug,
      'photo_url', ae.photo_url,
      'secondary_name', ae.secondary_name,
      'secondary_slug', ae.secondary_slug
    ) order by
      -- Half first, then minute: first-half stoppage (45+3' is minute 48)
      -- belongs before a second-half 46'.
      case ae.period
        when 'FirstHalf' then 1 when 'SecondHalf' then 2
        when 'FirstPeriodOfExtraTime' then 3 when 'SecondPeriodOfExtraTime' then 4
        else case when ae.minute > 45 then 2 else 1 end
      end,
      ae.minute, ae.second
  ), '[]'::jsonb) into v_result
  from all_events ae;

  return v_result;
end;
$function$;
