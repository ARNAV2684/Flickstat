-- World Cup 2026 — match-page analysis, round 2.
--
-- Adds the two remaining EPL "Stats tab" cards (flank attack + player scatter)
-- and closes the "Unknown" name gap.
--
-- Name gap: ~7 players/match feature in WhoScored events+lineups but aren't in
-- wc_player_external_ids (genuine resolver gaps — late call-ups / fringe players
-- with no TM profile). Their names live ONLY in WhoScored's matchCentreData, so
-- the lineups scraper now persists `player_name_ws` (new column). Every name
-- reader falls back to it: COALESCE(canonical bridge name, lineups name,
-- 'Unknown'). Since every event/scatter player is in the lineup, the lineups
-- name resolves them all once the (fast, cache-warm) lineups re-scrape runs.
--
-- Flank attack has no Understat for WC, so: attacks from WhoScored final-third
-- passes (end_y orientation: >66.67 left, <33.33 right) + shots/xG from BSD
-- shots. BSD pos_y is MIRRORED vs WhoScored (verified), so BSD maps inverted
-- (pos_y<33.33 left, >66.67 right) to keep both metrics on the same flank.

alter table public.wc_raw_whoscored_lineups
  add column if not exists player_name_ws text;

-- ── Pass network — recreated with the lineups name fallback ───────────────────
create or replace function public.get_wc_match_pass_network(p_match_no int)
returns jsonb language plpgsql security invoker stable set search_path = public
as $$
declare
  v_ws_match_id text;
  v_home_ws     text;
begin
  select x.external_id, x.provider_home into v_ws_match_id, v_home_ws
    from wc_match_external_ids x
    join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
   where m.match_no = p_match_no and x.provider = 'whoscored' limit 1;
  if v_ws_match_id is null then return null; end if;

  return jsonb_build_object(
    'home', jsonb_build_object(
      'players', coalesce((
        select jsonb_agg(row_to_json(p)) from (
          select e.player_id_ws as player_id,
            coalesce(pei.provider_player_name, ln.player_name_ws, 'Unknown') as name,
            coalesce(case
              when coalesce(pei.provider_player_name, ln.player_name_ws) like '% %'
              then split_part(coalesce(pei.provider_player_name, ln.player_name_ws), ' ', -1)
              else coalesce(pei.provider_player_name, ln.player_name_ws) end, 'Unknown') as short_name,
            round(avg(e.x)::numeric, 1) as avg_x, round(avg(e.y)::numeric, 1) as avg_y,
            count(*)::int as passes
          from wc_raw_whoscored_events_players e
          left join wc_player_external_ids pei
            on pei.provider = 'whoscored' and pei.external_id = e.player_id_ws
          left join wc_raw_whoscored_lineups ln
            on ln.match_id_ws = v_ws_match_id and ln.player_id_ws = e.player_id_ws
          where e.match_id_ws = v_ws_match_id and e.team_name_ws = v_home_ws
            and e.event_type = 'Pass' and e.x is not null and e.y is not null
          group by e.player_id_ws, pei.provider_player_name, ln.player_name_ws
          having count(*) >= 5 order by count(*) desc
        ) p
      ), '[]'::jsonb),
      'connections', coalesce((
        select jsonb_agg(row_to_json(c)) from (
          select e1.player_id_ws as from_id, e2.player_id_ws as to_id, count(*)::int as count
          from wc_raw_whoscored_events_players e1
          join wc_raw_whoscored_events_players e2
            on e2.match_id_ws = e1.match_id_ws and e2.team_name_ws = e1.team_name_ws
            and e2.player_id_ws != e1.player_id_ws and e2.minute = e1.minute
            and e2.second between e1.second and e1.second + 4
            and e2.event_type in ('Pass','BallTouch','TakeOn','SavedShot','MissedShots','Goal','ShotOnPost')
          where e1.match_id_ws = v_ws_match_id and e1.team_name_ws = v_home_ws
            and e1.event_type = 'Pass' and e1.outcome = 'Successful'
          group by e1.player_id_ws, e2.player_id_ws having count(*) >= 2
          order by count(*) desc limit 50
        ) c
      ), '[]'::jsonb)
    ),
    'away', jsonb_build_object(
      'players', coalesce((
        select jsonb_agg(row_to_json(p)) from (
          select e.player_id_ws as player_id,
            coalesce(pei.provider_player_name, ln.player_name_ws, 'Unknown') as name,
            coalesce(case
              when coalesce(pei.provider_player_name, ln.player_name_ws) like '% %'
              then split_part(coalesce(pei.provider_player_name, ln.player_name_ws), ' ', -1)
              else coalesce(pei.provider_player_name, ln.player_name_ws) end, 'Unknown') as short_name,
            round(avg(e.x)::numeric, 1) as avg_x, round(avg(e.y)::numeric, 1) as avg_y,
            count(*)::int as passes
          from wc_raw_whoscored_events_players e
          left join wc_player_external_ids pei
            on pei.provider = 'whoscored' and pei.external_id = e.player_id_ws
          left join wc_raw_whoscored_lineups ln
            on ln.match_id_ws = v_ws_match_id and ln.player_id_ws = e.player_id_ws
          where e.match_id_ws = v_ws_match_id and e.team_name_ws != v_home_ws
            and e.event_type = 'Pass' and e.x is not null and e.y is not null
          group by e.player_id_ws, pei.provider_player_name, ln.player_name_ws
          having count(*) >= 5 order by count(*) desc
        ) p
      ), '[]'::jsonb),
      'connections', coalesce((
        select jsonb_agg(row_to_json(c)) from (
          select e1.player_id_ws as from_id, e2.player_id_ws as to_id, count(*)::int as count
          from wc_raw_whoscored_events_players e1
          join wc_raw_whoscored_events_players e2
            on e2.match_id_ws = e1.match_id_ws and e2.team_name_ws = e1.team_name_ws
            and e2.player_id_ws != e1.player_id_ws and e2.minute = e1.minute
            and e2.second between e1.second and e1.second + 4
            and e2.event_type in ('Pass','BallTouch','TakeOn','SavedShot','MissedShots','Goal','ShotOnPost')
          where e1.match_id_ws = v_ws_match_id and e1.team_name_ws != v_home_ws
            and e1.event_type = 'Pass' and e1.outcome = 'Successful'
          group by e1.player_id_ws, e2.player_id_ws having count(*) >= 2
          order by count(*) desc limit 50
        ) c
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- ── Key events — recreated with the lineups name fallback ─────────────────────
create or replace function public.get_wc_match_key_events(p_match_no int)
returns jsonb language plpgsql security invoker stable set search_path = public
as $$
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
    select e.event_type, e.player_id_ws, e.team_name_ws, e.minute, e.second, e.card_type
    from wc_raw_whoscored_events_players e
    where e.match_id_ws = v_ws_match_id
      and e.event_type in ('Goal','Card','SubstitutionOn','SubstitutionOff')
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
      soff.player_name as secondary_name, soff.player_slug as secondary_slug
    from subs_off soff
    join subs_on son
      on son.team_name_ws = soff.team_name_ws and son.minute = soff.minute and son.rn = soff.rn
  ),
  goals_and_cards as (
    select event_type, team_name_ws as team, side, minute, second, card_type,
      false as is_own_goal, player_name, player_slug,
      null::text as secondary_name, null::text as secondary_slug
    from with_names where event_type in ('Goal','Card')
  ),
  all_events as (
    select * from goals_and_cards
    union all
    select event_type, team, side, minute, second, card_type, is_own_goal,
      player_name, player_slug, secondary_name, secondary_slug
    from paired_subs
  )
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'event_type', ae.event_type, 'team', ae.team, 'side', ae.side,
      'minute', ae.minute, 'second', ae.second, 'card_type', ae.card_type,
      'is_own_goal', ae.is_own_goal, 'player_name', ae.player_name,
      'player_slug', ae.player_slug, 'secondary_name', ae.secondary_name,
      'secondary_slug', ae.secondary_slug
    ) order by ae.minute, ae.second
  ), '[]'::jsonb) into v_result from all_events ae;

  return v_result;
end;
$$;

-- ── Player scatter — per-player WhoScored event tallies (pure WhoScored) ───────
create or replace function public.get_wc_match_player_stats(p_match_no int)
returns jsonb language plpgsql security invoker stable set search_path = public
as $$
declare
  v_ws_match_id text;
  v_home_ws     text;
  v_away_ws     text;
begin
  select x.external_id, x.provider_home, x.provider_away
    into v_ws_match_id, v_home_ws, v_away_ws
    from wc_match_external_ids x
    join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
   where m.match_no = p_match_no and x.provider = 'whoscored' limit 1;
  if v_ws_match_id is null then return null; end if;

  return (
    select jsonb_agg(row_to_json(p) order by p.passes desc)
    from (
      select
        coalesce(pei.provider_player_name, ln.player_name_ws, 'Unknown') as name,
        case when e.team_name_ws = v_home_ws then v_home_ws else v_away_ws end as team,
        case when e.team_name_ws = v_home_ws then 'home' else 'away' end as side,
        greatest(max(e.minute) - min(e.minute), 1)::int as minutes_played,
        count(*) filter (where e.event_type = 'Pass' and e.outcome = 'Successful')::int as passes,
        count(*) filter (where e.is_key_pass = true)::int as key_passes,
        count(*) filter (where e.event_type in ('Tackle','Interception','BallRecovery','Aerial','Clearance'))::int as defensive,
        count(*) filter (where e.event_type = 'TakeOn' and e.outcome = 'Successful')::int as dribbles,
        count(*) filter (where e.is_shot_assist = true)::int as shot_assists,
        count(*) filter (where e.is_goal = true)::int as goals,
        count(*) filter (where e.event_type = 'Aerial' and e.outcome = 'Successful')::int as aerials_won,
        count(*) filter (where e.event_type = 'Foul' and e.outcome = 'Successful')::int as fouls_drawn,
        count(*) filter (where e.event_type = 'Pass' and e.is_progressive = true)::int as progressive_passes
      from wc_raw_whoscored_events_players e
      left join wc_player_external_ids pei
        on pei.provider = 'whoscored' and pei.external_id = e.player_id_ws
      left join wc_raw_whoscored_lineups ln
        on ln.match_id_ws = v_ws_match_id and ln.player_id_ws = e.player_id_ws
      where e.match_id_ws = v_ws_match_id
        and e.team_name_ws is not null and e.player_id_ws is not null
      group by e.player_id_ws, pei.provider_player_name, ln.player_name_ws, e.team_name_ws
      having count(*) >= 5
    ) p
  );
end;
$$;

-- ── Flank attack — WhoScored final-third entries + BSD shots/xG per flank ──────
create or replace function public.get_wc_match_flank_stats(p_match_no int)
returns jsonb language plpgsql security invoker stable set search_path = public
as $$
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
    -- WhoScored successful passes into the final third (end_x >= 66.67).
    -- WS y inverted: end_y > 66.67 = left, < 33.33 = right.
    select case when team_name_ws = v_home_ws then 'home' else 'away' end as side,
      case when end_y > 66.67 then 'left' when end_y < 33.33 then 'right' else 'center' end as zone,
      count(*) as attacks
    from wc_raw_whoscored_events_players
    where match_id_ws = v_ws_match_id and event_type = 'Pass'
      and outcome = 'Successful' and end_x >= 66.67 and end_y is not null
    group by 1, 2
  ),
  shot_agg as (
    -- BSD shots. pos_y is MIRRORED vs WhoScored, so invert: pos_y < 33.33 = left.
    select case when is_home then 'home' else 'away' end as side,
      case when pos_y < 33.33 then 'left' when pos_y > 66.67 then 'right' else 'center' end as zone,
      count(*) as shots, round(sum(xg)::numeric, 2) as total_xg
    from wc_raw_bsd_shots
    where v_bsd_event_id is not null and bsd_event_id = v_bsd_event_id and pos_y is not null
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
$$;

grant execute on function public.get_wc_match_player_stats(int) to anon, authenticated;
grant execute on function public.get_wc_match_flank_stats(int) to anon, authenticated;
