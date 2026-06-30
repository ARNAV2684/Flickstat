-- WC post-match: exclude penalty-shootout events from match aggregations.
--
-- A knockout decided on penalties (e.g. Germany–Paraguay, Netherlands–Morocco)
-- leaks shootout events into the post-match viz: WhoScored tags them
-- period='PenaltyShootout' (shootout goals showed up as header scorers + a
-- "90+33'" flurry in the timeline) and BSD tags them situation='shootout' (the
-- spot-kicks inflated xG + the flank/final-third card and littered the shot map).
-- Real ET play (91–120') is NOT affected — WhoScored uses normal event types in
-- the ExtraTime periods and BSD normal situations, so those keep flowing.
--
-- Two surgical filters; everything else in both functions is unchanged.

-- 1) Key events (header scorers + timeline): drop the shootout period.
create or replace function public.get_wc_match_key_events(p_match_no integer)
 returns jsonb
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare
  v_ws_match_id text;
  v_home_ws     text;
  v_result      jsonb;
begin
  select x.external_id, x.provider_home into v_ws_match_id, v_home_ws
    from wc_match_external_ids x
    join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
   where m.match_no = p_match_no and x.provider = 'whoscored' limit 1;
  if v_ws_match_id is null then return '[]'::jsonb; end if;

  with raw_events as (
    select e.event_type, e.player_id_ws, e.team_name_ws, e.minute, e.second, e.card_type, e.period
    from wc_raw_whoscored_events_players e
    where e.match_id_ws = v_ws_match_id
      and e.event_type in ('Goal','Card','SubstitutionOn','SubstitutionOff')
      and e.period is distinct from 'PenaltyShootout'   -- exclude shootout kicks
  ),
  with_names as (
    select re.*,
      coalesce(pei.provider_player_name, ln.player_name_ws, 'Unknown') as player_name,
      slug.slug as player_slug,
      case when re.team_name_ws = v_home_ws then 'home' else 'away' end as side
    from raw_events re
    left join wc_player_external_ids pei
      on pei.provider = 'whoscored' and pei.external_id = re.player_id_ws
    left join wc_player_slug_map() slug on slug.lens_wc_player_id = pei.lens_wc_player_id
    left join wc_raw_whoscored_lineups ln
      on ln.match_id_ws = v_ws_match_id and ln.player_id_ws = re.player_id_ws
  ),
  subs_off as (
    select *, row_number() over (partition by team_name_ws, minute order by second) as rn
    from with_names where event_type = 'SubstitutionOff'
  ),
  subs_on as (
    select *, row_number() over (partition by team_name_ws, minute order by second) as rn
    from with_names where event_type = 'SubstitutionOn'
  ),
  paired_subs as (
    select 'Substitution' as event_type, soff.team_name_ws as team, soff.side,
      soff.minute, soff.second, null::text as card_type, false as is_own_goal,
      son.player_name as player_name, son.player_slug as player_slug,
      soff.player_name as secondary_name, soff.player_slug as secondary_slug,
      soff.period as period
    from subs_off soff
    join subs_on son
      on son.team_name_ws = soff.team_name_ws and son.minute = soff.minute and son.rn = soff.rn
  ),
  goals_and_cards as (
    select event_type, team_name_ws as team, side, minute, second, card_type,
      false as is_own_goal, player_name, player_slug,
      null::text as secondary_name, null::text as secondary_slug, period
    from with_names where event_type in ('Goal','Card')
  ),
  all_events as (
    select * from goals_and_cards
    union all
    select event_type, team, side, minute, second, card_type, is_own_goal,
      player_name, player_slug, secondary_name, secondary_slug, period
    from paired_subs
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'event_type', ae.event_type, 'team', ae.team, 'side', ae.side,
      'minute', ae.minute, 'second', ae.second, 'card_type', ae.card_type,
      'is_own_goal', ae.is_own_goal, 'player_name', ae.player_name,
      'player_slug', ae.player_slug, 'secondary_name', ae.secondary_name,
      'secondary_slug', ae.secondary_slug,
      -- phase lets the timeline split regulation from extra time (penalty
      -- shootout is already excluded above). 'regular' | 'extra_time'.
      'phase', case when ae.period in ('FirstPeriodOfExtraTime','SecondPeriodOfExtraTime')
                    then 'extra_time' else 'regular' end
    ) order by ae.minute, ae.second
  ), '[]'::jsonb) into v_result from all_events ae;

  return v_result;
end;
$function$;

-- 2) Flank / xG / final-third card: drop shootout spot-kicks from the BSD shots.
create or replace function public.get_wc_match_flank_stats(p_match_no integer)
 returns jsonb
 language plpgsql
 stable
 set search_path to 'public'
as $function$
declare
  v_ws_match_id  text;
  v_home_ws      text;
  v_bsd_event_id bigint;
  v_result       jsonb;
begin
  select x.external_id, x.provider_home into v_ws_match_id, v_home_ws
    from wc_match_external_ids x
    join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
   where m.match_no = p_match_no and x.provider = 'whoscored' limit 1;
  select bsd_event_id into v_bsd_event_id from wc_matches where match_no = p_match_no;
  if v_ws_match_id is null then return '{}'::jsonb; end if;

  with attack_agg as (
    select case when team_name_ws = v_home_ws then 'home' else 'away' end as side,
      case when end_y > 66.67 then 'left' when end_y < 33.33 then 'right' else 'center' end as zone,
      count(*) as attacks
    from wc_raw_whoscored_events_players
    where match_id_ws = v_ws_match_id and event_type = 'Pass'
      and outcome = 'Successful' and end_x >= 66.67 and end_y is not null
    group by 1, 2
  ),
  shot_agg as (
    select case when is_home then 'home' else 'away' end as side,
      case when pos_y < 33.33 then 'left' when pos_y > 66.67 then 'right' else 'center' end as zone,
      count(*) as shots, round(sum(xg)::numeric, 2) as total_xg
    from wc_raw_bsd_shots
    where v_bsd_event_id is not null and bsd_event_id = v_bsd_event_id and pos_y is not null
      and situation is distinct from 'shootout'   -- exclude shootout spot-kicks
    group by 1, 2
  ),
  all_zones as (
    select s.side, s.zone,
      coalesce(a.attacks, 0) as attacks,
      coalesce(sh.shots, 0) as shots,
      coalesce(sh.total_xg, 0) as xg
    from (values ('home','left'),('home','center'),('home','right'),
                 ('away','left'),('away','center'),('away','right')) s(side, zone)
    left join attack_agg a on a.side = s.side and a.zone = s.zone
    left join shot_agg sh on sh.side = s.side and sh.zone = s.zone
  )
  select jsonb_build_object(
    'home', jsonb_agg(
      jsonb_build_object('flank', zone, 'attacks', attacks, 'shots', shots, 'xg', xg)
      order by case zone when 'left' then 1 when 'center' then 2 when 'right' then 3 end
    ) filter (where side = 'home'),
    'away', jsonb_agg(
      jsonb_build_object('flank', zone, 'attacks', attacks, 'shots', shots, 'xg', xg)
      order by case zone when 'left' then 1 when 'center' then 2 when 'right' then 3 end
    ) filter (where side = 'away')
  ) into v_result from all_zones;

  return coalesce(v_result, '{}'::jsonb);
end;
$function$;
