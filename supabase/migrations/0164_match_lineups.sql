-- 0164: get_match_lineups, the club match page's Lineups card.
--
-- Both squads from WhoScored's lineup (raw_whoscored_lineups), each player
-- joined by WhoScored id to what he did in the match, so the pitch can badge
-- goals, cards and substitutions without matching players by name:
--
--   { home: { formation, players: [...] }, away: {...} }
--   player: player_id_ws, name, slug, photo_url, shirt, position, is_starter,
--           goals[]      { minute, period }  (own goals excluded)
--           own_goals[]  { minute, period }
--           yellow       { minute, period } | null
--           red          { minute, period, second_yellow } | null
--           sub_off      { minute, period, by }  | null
--           sub_on       { minute, period, for } | null
--
-- Home / away follows get_match_key_events: the WhoScored team name that maps
-- to the match's home team. Substitution pairs follow it too (same team, same
-- minute, in second order). Every 2026/27 club match has a lineup.

create or replace function public.get_match_lineups(p_ws_match_id text)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare
  v_home_team_match text;
  v_home_ws text;
  v_result jsonb;
begin
  select m.home_team into v_home_team_match
  from match_external_ids ws
  join matches m on m.lens_match_id = ws.lens_match_id
  where ws.provider = 'whoscored' and ws.external_id = p_ws_match_id;

  select e.team_name_ws into v_home_ws
  from (select distinct team_name_ws from raw_whoscored_lineups where match_id_ws = p_ws_match_id) e
  join team_external_ids te on te.provider_name = e.team_name_ws and te.provider = 'whoscored'
  join teams t on t.lens_team_id = te.lens_team_id
  where exists (
    select 1 from team_external_ids te2
    where te2.lens_team_id = t.lens_team_id and te2.provider_name = v_home_team_match
  )
  limit 1;

  if v_home_ws is null then
    v_home_ws := v_home_team_match;
  end if;

  with
  ev as (
    select e.event_type, e.player_id_ws, e.team_name_ws, e.minute, e.second, e.period, e.card_type,
           coalesce(e.is_own_goal, false) as is_own_goal
    from raw_whoscored_events_players e
    where e.match_id_ws = p_ws_match_id
      and e.event_type in ('Goal', 'Card', 'SubstitutionOn', 'SubstitutionOff')
  ),
  subs_off as (
    select *, row_number() over (partition by team_name_ws, minute order by second) as rn
    from ev where event_type = 'SubstitutionOff'
  ),
  subs_on as (
    select *, row_number() over (partition by team_name_ws, minute order by second) as rn
    from ev where event_type = 'SubstitutionOn'
  ),
  pairs as (
    select soff.player_id_ws as off_id, son.player_id_ws as on_id, soff.minute, soff.period
    from subs_off soff
    join subs_on son on son.team_name_ws = soff.team_name_ws and son.minute = soff.minute and son.rn = soff.rn
  ),
  squad as (
    select l.*,
           coalesce(p.name, l.player_name_ws) as display_name,
           replace(p.normalized_name, ' ', '-') as slug,
           coalesce(nullif(p.cutout_url, ''), p.photo_url) as photo_url
    from raw_whoscored_lineups l
    left join player_external_ids pe on pe.provider = 'whoscored' and pe.external_id = l.player_id_ws
    left join players p on p.lens_player_id = pe.lens_player_id
    where l.match_id_ws = p_ws_match_id
  ),
  players_json as (
    select
      s.team_name_ws,
      jsonb_build_object(
        'player_id_ws', s.player_id_ws,
        'name', s.display_name,
        'slug', s.slug,
        'photo_url', s.photo_url,
        'shirt', s.shirt_number_ws,
        'position', s.position_ws,
        'is_starter', s.is_starter,
        'goals', coalesce((
          select jsonb_agg(jsonb_build_object('minute', g.minute, 'period', g.period) order by g.period, g.minute, g.second)
          from ev g where g.event_type = 'Goal' and not g.is_own_goal and g.player_id_ws = s.player_id_ws), '[]'::jsonb),
        'own_goals', coalesce((
          select jsonb_agg(jsonb_build_object('minute', g.minute, 'period', g.period) order by g.period, g.minute, g.second)
          from ev g where g.event_type = 'Goal' and g.is_own_goal and g.player_id_ws = s.player_id_ws), '[]'::jsonb),
        'yellow', (
          select jsonb_build_object('minute', c.minute, 'period', c.period)
          from ev c where c.event_type = 'Card' and c.card_type = 'Yellow' and c.player_id_ws = s.player_id_ws
          order by c.period, c.minute, c.second limit 1),
        'red', (
          select jsonb_build_object('minute', c.minute, 'period', c.period, 'second_yellow', c.card_type = 'SecondYellow')
          from ev c where c.event_type = 'Card' and c.card_type in ('Red', 'SecondYellow') and c.player_id_ws = s.player_id_ws
          order by c.period, c.minute, c.second limit 1),
        'sub_off', (
          select jsonb_build_object('minute', pr.minute, 'period', pr.period, 'by', coalesce(on_s.display_name, ws_player_display_name(pr.on_id)))
          from pairs pr left join squad on_s on on_s.player_id_ws = pr.on_id
          where pr.off_id = s.player_id_ws limit 1),
        'sub_on', (
          select jsonb_build_object('minute', pr.minute, 'period', pr.period, 'for', coalesce(off_s.display_name, ws_player_display_name(pr.off_id)))
          from pairs pr left join squad off_s on off_s.player_id_ws = pr.off_id
          where pr.on_id = s.player_id_ws limit 1)
      ) as j,
      s.is_starter,
      s.shirt_number_ws
    from squad s
  ),
  sides as (
    select
      case when pj.team_name_ws = v_home_ws then 'home' else 'away' end as side,
      (select max(l.formation_ws) from raw_whoscored_lineups l
        where l.match_id_ws = p_ws_match_id and l.team_name_ws = pj.team_name_ws) as formation,
      jsonb_agg(pj.j order by pj.is_starter desc, pj.shirt_number_ws nulls last) as players
    from players_json pj
    group by pj.team_name_ws
  )
  select jsonb_object_agg(sd.side, jsonb_build_object('formation', sd.formation, 'players', sd.players))
  into v_result
  from sides sd;

  return v_result;
end;
$function$;

grant execute on function public.get_match_lineups(text) to anon, authenticated;

comment on function public.get_match_lineups(text) is
  'Both squads of a club match with each player''s goals, cards and substitution, joined by WhoScored id. See migration 0164.';
