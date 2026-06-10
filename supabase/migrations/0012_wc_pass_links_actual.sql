-- pg_actuals — pass_links dimension transform.
-- Source: wc_raw_whoscored_events_players (per-event passer + outcome).
-- Strategy: for each successful Pass, the receiver = the NEXT event of the
-- same team. Pair the passer + receiver, count by unordered pair, take top 3
-- per team. Resolve player_id_ws to canonical name via the resolver bridge
-- (TM master); fall back to wc_raw_whoscored_player_profiles.name_ws.
-- Returns {home:[[n1,n2],...], away:[...]} — alphabetically-sorted names so
-- the scoring engine's pair key (which sorts to compare) matches.

create or replace function public.wc_build_pass_links_actual(p_match_id_ws text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with ordered_events as (
    -- whoscored_event_id is "{game_id}_{idx}" where idx = soccerdata's strict
    -- chronological index. Use it as a stable tiebreaker after minute+second.
    select
      e.team_name_ws,
      e.player_id_ws,
      e.event_type,
      e.outcome,
      e.minute,
      e.second,
      nullif(split_part(e.whoscored_event_id, '_', 2), '')::int as evt_idx
    from public.wc_raw_whoscored_events_players e
    where e.match_id_ws = p_match_id_ws
  ),
  pairs as (
    select
      ev.team_name_ws,
      ev.player_id_ws as passer,
      lead(ev.player_id_ws) over (
        partition by ev.team_name_ws
        order by ev.minute nulls last, ev.second nulls last, ev.evt_idx nulls last
      ) as receiver
    from ordered_events ev
    where ev.event_type = 'Pass' and ev.outcome = 'Successful'
  ),
  valid as (
    select
      team_name_ws,
      least(passer, receiver)    as a,
      greatest(passer, receiver) as b
    from pairs
    where passer is not null and receiver is not null and passer <> receiver
  ),
  counts as (
    select team_name_ws, a, b, count(*) as n
    from valid group by team_name_ws, a, b
  ),
  ranked as (
    select team_name_ws, a, b, n,
           row_number() over (partition by team_name_ws order by n desc, a, b) as rk
    from counts
  ),
  with_names as (
    select
      r.team_name_ws, r.rk,
      coalesce(p_a.full_name, ws_a.name_ws) as name_a,
      coalesce(p_b.full_name, ws_b.name_ws) as name_b
    from ranked r
    left join public.wc_player_external_ids x_a
      on x_a.provider = 'whoscored' and x_a.external_id = r.a
    left join public.wc_players p_a on p_a.lens_wc_player_id = x_a.lens_wc_player_id
    left join public.wc_raw_whoscored_player_profiles ws_a on ws_a.player_id_ws = r.a
    left join public.wc_player_external_ids x_b
      on x_b.provider = 'whoscored' and x_b.external_id = r.b
    left join public.wc_players p_b on p_b.lens_wc_player_id = x_b.lens_wc_player_id
    left join public.wc_raw_whoscored_player_profiles ws_b on ws_b.player_id_ws = r.b
    where r.rk <= 3
  ),
  alpha as (
    -- alphabetical order within each pair so the scoring engine's pair key matches
    select
      team_name_ws, rk,
      case when name_a < name_b then name_a else name_b end as n1,
      case when name_a < name_b then name_b else name_a end as n2
    from with_names
    where name_a is not null and name_b is not null
  ),
  sided as (
    select
      ap.rk,
      case
        when ap.team_name_ws = m.home_team then 'home'
        when ap.team_name_ws = m.away_team then 'away'
        else null
      end as side,
      ap.n1, ap.n2
    from alpha ap
    join public.wc_raw_whoscored_matches m on m.whoscored_match_id::text = p_match_id_ws
  )
  select jsonb_build_object(
    'home', coalesce(
      (select jsonb_agg(jsonb_build_array(n1, n2) order by rk) from sided where side='home'),
      '[]'::jsonb
    ),
    'away', coalesce(
      (select jsonb_agg(jsonb_build_array(n1, n2) order by rk) from sided where side='away'),
      '[]'::jsonb
    )
  );
$$;

grant execute on function public.wc_build_pass_links_actual(text) to anon, authenticated, service_role;
