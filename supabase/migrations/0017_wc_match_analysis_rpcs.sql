-- World Cup 2026 — match-page analysis RPCs (WhoScored event-derived cards).
--
-- Ports the EPL match RPCs (get_match_pass_network / _heatmap / _momentum_events
-- / _key_events) to the isolated wc_ raw layer so the match page can reuse the
-- same EPL viz components. Server-side aggregation is required because a single
-- match has ~1.3k WhoScored events — well past PostgREST's 1000-row default cap,
-- which would silently truncate a client-side JS aggregation.
--
-- All four are keyed by the FIFA match_no (the page param + card-1 reader key),
-- resolving the WhoScored match id + home-team name internally. Unlike EPL the
-- WC bridge stores both directly on wc_match_external_ids (provider='whoscored':
-- external_id = ws match id, provider_home/away = the WS team names), so the
-- brittle EPL team-name reconciliation isn't needed.
--
-- Convention (matches 0016_wc_homepage_rpcs): SECURITY INVOKER + STABLE + pinned
-- search_path over anon-readable wc_ tables, granted to anon + authenticated.
-- Names resolve via wc_player_external_ids(provider='whoscored'); key-event slugs
-- via the collision-safe wc_player_slug_map().

grant execute on function public.wc_player_slug_map() to anon, authenticated;

-- ── 1. Pass network (player avg positions + top passing connections) ──────────
create or replace function public.get_wc_match_pass_network(p_match_no int)
returns jsonb
language plpgsql
security invoker
stable
set search_path = public
as $$
declare
  v_ws_match_id text;
  v_home_ws     text;
begin
  select x.external_id, x.provider_home
    into v_ws_match_id, v_home_ws
    from wc_match_external_ids x
    join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
   where m.match_no = p_match_no and x.provider = 'whoscored'
   limit 1;

  if v_ws_match_id is null then return null; end if;

  return jsonb_build_object(
    'home', jsonb_build_object(
      'players', coalesce((
        select jsonb_agg(row_to_json(p))
        from (
          select e.player_id_ws as player_id,
            coalesce(pei.provider_player_name, 'Unknown') as name,
            coalesce(
              case when pei.provider_player_name like '% %'
                   then split_part(pei.provider_player_name, ' ', -1)
                   else pei.provider_player_name end, 'Unknown') as short_name,
            round(avg(e.x)::numeric, 1) as avg_x,
            round(avg(e.y)::numeric, 1) as avg_y,
            count(*)::int as passes
          from wc_raw_whoscored_events_players e
          left join wc_player_external_ids pei
            on pei.provider = 'whoscored' and pei.external_id = e.player_id_ws
          where e.match_id_ws = v_ws_match_id and e.team_name_ws = v_home_ws
            and e.event_type = 'Pass' and e.x is not null and e.y is not null
          group by e.player_id_ws, pei.provider_player_name
          having count(*) >= 5
          order by count(*) desc
        ) p
      ), '[]'::jsonb),
      'connections', coalesce((
        select jsonb_agg(row_to_json(c))
        from (
          select e1.player_id_ws as from_id, e2.player_id_ws as to_id, count(*)::int as count
          from wc_raw_whoscored_events_players e1
          join wc_raw_whoscored_events_players e2
            on e2.match_id_ws = e1.match_id_ws and e2.team_name_ws = e1.team_name_ws
            and e2.player_id_ws != e1.player_id_ws and e2.minute = e1.minute
            and e2.second between e1.second and e1.second + 4
            and e2.event_type in ('Pass','BallTouch','TakeOn','SavedShot','MissedShots','Goal','ShotOnPost')
          where e1.match_id_ws = v_ws_match_id and e1.team_name_ws = v_home_ws
            and e1.event_type = 'Pass' and e1.outcome = 'Successful'
          group by e1.player_id_ws, e2.player_id_ws
          having count(*) >= 2
          order by count(*) desc limit 50
        ) c
      ), '[]'::jsonb)
    ),
    'away', jsonb_build_object(
      'players', coalesce((
        select jsonb_agg(row_to_json(p))
        from (
          select e.player_id_ws as player_id,
            coalesce(pei.provider_player_name, 'Unknown') as name,
            coalesce(
              case when pei.provider_player_name like '% %'
                   then split_part(pei.provider_player_name, ' ', -1)
                   else pei.provider_player_name end, 'Unknown') as short_name,
            round(avg(e.x)::numeric, 1) as avg_x,
            round(avg(e.y)::numeric, 1) as avg_y,
            count(*)::int as passes
          from wc_raw_whoscored_events_players e
          left join wc_player_external_ids pei
            on pei.provider = 'whoscored' and pei.external_id = e.player_id_ws
          where e.match_id_ws = v_ws_match_id and e.team_name_ws != v_home_ws
            and e.event_type = 'Pass' and e.x is not null and e.y is not null
          group by e.player_id_ws, pei.provider_player_name
          having count(*) >= 5
          order by count(*) desc
        ) p
      ), '[]'::jsonb),
      'connections', coalesce((
        select jsonb_agg(row_to_json(c))
        from (
          select e1.player_id_ws as from_id, e2.player_id_ws as to_id, count(*)::int as count
          from wc_raw_whoscored_events_players e1
          join wc_raw_whoscored_events_players e2
            on e2.match_id_ws = e1.match_id_ws and e2.team_name_ws = e1.team_name_ws
            and e2.player_id_ws != e1.player_id_ws and e2.minute = e1.minute
            and e2.second between e1.second and e1.second + 4
            and e2.event_type in ('Pass','BallTouch','TakeOn','SavedShot','MissedShots','Goal','ShotOnPost')
          where e1.match_id_ws = v_ws_match_id and e1.team_name_ws != v_home_ws
            and e1.event_type = 'Pass' and e1.outcome = 'Successful'
          group by e1.player_id_ws, e2.player_id_ws
          having count(*) >= 2
          order by count(*) desc limit 50
        ) c
      ), '[]'::jsonb)
    )
  );
end;
$$;

-- ── 2. Territorial heatmap (6 zones per team, % of team touches) ──────────────
create or replace function public.get_wc_match_heatmap(p_match_no int)
returns jsonb
language plpgsql
security invoker
stable
set search_path = public
as $$
declare
  v_ws_match_id text;
  v_home_ws     text;
begin
  select x.external_id, x.provider_home
    into v_ws_match_id, v_home_ws
    from wc_match_external_ids x
    join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
   where m.match_no = p_match_no and x.provider = 'whoscored'
   limit 1;

  if v_ws_match_id is null then return null; end if;

  return jsonb_build_object(
    'home', (
      select jsonb_agg(row_to_json(z) order by z.zone_order)
      from (
        select
          case when x < 33.33 and y > 50 then 'def_left' when x < 33.33 and y <= 50 then 'def_right'
               when x < 66.67 and y > 50 then 'mid_left' when x < 66.67 and y <= 50 then 'mid_right'
               when y > 50 then 'att_left' else 'att_right' end as zone,
          case when x < 33.33 and y > 50 then 1 when x < 33.33 and y <= 50 then 2
               when x < 66.67 and y > 50 then 3 when x < 66.67 and y <= 50 then 4
               when y > 50 then 5 else 6 end as zone_order,
          count(*)::int as touches,
          round(count(*)::numeric * 100.0 / nullif(sum(count(*)) over (), 0), 1) as pct
        from wc_raw_whoscored_events_players
        where match_id_ws = v_ws_match_id and team_name_ws = v_home_ws
          and x is not null and y is not null
          and event_type in ('Pass','BallTouch','TakeOn','SavedShot','MissedShots','Goal','ShotOnPost')
        group by 1, 2
      ) z
    ),
    'away', (
      select jsonb_agg(row_to_json(z) order by z.zone_order)
      from (
        select
          case when x < 33.33 and y > 50 then 'def_left' when x < 33.33 and y <= 50 then 'def_right'
               when x < 66.67 and y > 50 then 'mid_left' when x < 66.67 and y <= 50 then 'mid_right'
               when y > 50 then 'att_left' else 'att_right' end as zone,
          case when x < 33.33 and y > 50 then 1 when x < 33.33 and y <= 50 then 2
               when x < 66.67 and y > 50 then 3 when x < 66.67 and y <= 50 then 4
               when y > 50 then 5 else 6 end as zone_order,
          count(*)::int as touches,
          round(count(*)::numeric * 100.0 / nullif(sum(count(*)) over (), 0), 1) as pct
        from wc_raw_whoscored_events_players
        where match_id_ws = v_ws_match_id and team_name_ws != v_home_ws
          and x is not null and y is not null
          and event_type in ('Pass','BallTouch','TakeOn','SavedShot','MissedShots','Goal','ShotOnPost')
        group by 1, 2
      ) z
    )
  );
end;
$$;

-- ── 3. Momentum events (key passes + successful take-ons, by minute) ──────────
create or replace function public.get_wc_match_momentum_events(p_match_no int)
returns jsonb
language plpgsql
security invoker
stable
set search_path = public
as $$
declare
  v_ws_match_id text;
  v_home_ws     text;
begin
  select x.external_id, x.provider_home
    into v_ws_match_id, v_home_ws
    from wc_match_external_ids x
    join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
   where m.match_no = p_match_no and x.provider = 'whoscored'
   limit 1;

  if v_ws_match_id is null then return null; end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'minute', e.minute,
        'side', case when e.team_name_ws = v_home_ws then 'home' else 'away' end,
        'event_type', case
          when e.event_type = 'Pass' and e.is_key_pass = true then 'KeyPass'
          when e.event_type = 'TakeOn' then 'TakeOn'
        end
      ) order by e.minute, e.second
    )
    from wc_raw_whoscored_events_players e
    where e.match_id_ws = v_ws_match_id
      and (
        (e.event_type = 'Pass' and e.is_key_pass = true)
        or (e.event_type = 'TakeOn' and e.outcome = 'Successful')
      )
  ), '[]'::jsonb);
end;
$$;

-- ── 4. Key events (goals, cards, paired substitutions) ────────────────────────
-- Own-goal detection is dropped for WC (no Understat cross-check feed); is_own_goal
-- is always false. Player slugs use the collision-safe wc_player_slug_map().
create or replace function public.get_wc_match_key_events(p_match_no int)
returns jsonb
language plpgsql
security invoker
stable
set search_path = public
as $$
declare
  v_ws_match_id text;
  v_home_ws     text;
  v_result      jsonb;
begin
  select x.external_id, x.provider_home
    into v_ws_match_id, v_home_ws
    from wc_match_external_ids x
    join wc_matches m on m.lens_wc_match_id = x.lens_wc_match_id
   where m.match_no = p_match_no and x.provider = 'whoscored'
   limit 1;

  if v_ws_match_id is null then return '[]'::jsonb; end if;

  with raw_events as (
    select e.event_type, e.player_id_ws, e.team_name_ws, e.minute, e.second, e.card_type
    from wc_raw_whoscored_events_players e
    where e.match_id_ws = v_ws_match_id
      and e.event_type in ('Goal','Card','SubstitutionOn','SubstitutionOff')
  ),
  with_names as (
    select re.*,
      coalesce(pei.provider_player_name, 'Unknown') as player_name,
      slug.slug as player_slug,
      case when re.team_name_ws = v_home_ws then 'home' else 'away' end as side
    from raw_events re
    left join wc_player_external_ids pei
      on pei.provider = 'whoscored' and pei.external_id = re.player_id_ws
    left join wc_player_slug_map() slug on slug.lens_wc_player_id = pei.lens_wc_player_id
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
  ), '[]'::jsonb) into v_result
  from all_events ae;

  return v_result;
end;
$$;

grant execute on function public.get_wc_match_pass_network(int) to anon, authenticated;
grant execute on function public.get_wc_match_heatmap(int) to anon, authenticated;
grant execute on function public.get_wc_match_momentum_events(int) to anon, authenticated;
grant execute on function public.get_wc_match_key_events(int) to anon, authenticated;
