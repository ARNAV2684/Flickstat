-- pg_actuals — formation dimension transform.
-- Source: wc_raw_whoscored_lineups.formation, joined to home/away via
-- wc_raw_whoscored_matches.home_team / away_team. Returns the {home,away}
-- shape that matches the prediction payload (e.g. {"home":"4-3-3","away":"4-2-3-1"}).

create or replace function public.wc_build_formation_actual(p_match_id_ws text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with teams as (
    -- one formation per (match, team) — group by + max guards against any
    -- duplicate rows that might exist for substitutes carrying the same value.
    select team_name_ws, max(formation) as formation
    from public.wc_raw_whoscored_lineups
    where match_id_ws = p_match_id_ws
      and formation is not null
    group by team_name_ws
  ),
  sided as (
    select
      case
        when t.team_name_ws = m.home_team then 'home'
        when t.team_name_ws = m.away_team then 'away'
        else null
      end as side,
      t.formation
    from teams t
    join public.wc_raw_whoscored_matches m on m.whoscored_match_id::text = p_match_id_ws
  )
  select jsonb_build_object(
    'home', (select formation from sided where side='home'),
    'away', (select formation from sided where side='away')
  );
$$;

grant execute on function public.wc_build_formation_actual(text) to anon, authenticated, service_role;
