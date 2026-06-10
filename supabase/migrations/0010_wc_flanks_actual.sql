-- pg_actuals — flanks dimension transform.
-- Source: wc_raw_whoscored_events_players for a WhoScored match_id_ws.
-- A final-third entry = a successful pass that crosses into the final third
-- (start_x <= 66.66, end_x > 66.66). Bucket end_y to L/C/R (0–33, 33–66, 66–100).
-- Returns the per-team L/C/R % shape that matches the prediction payload.

create or replace function public.wc_build_flanks_actual(p_match_id_ws text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with entries as (
    select
      e.team_name_ws,
      -- channel by end-y
      case
        when e.end_y <= 33.33 then 'left'
        when e.end_y <= 66.66 then 'center'
        else 'right'
      end as channel
    from public.wc_raw_whoscored_events_players e
    where e.match_id_ws = p_match_id_ws
      and e.event_type   = 'Pass'
      and e.outcome      = 'Successful'
      and e.x  <= 66.66
      and e.end_x > 66.66
      and e.end_y is not null
  ),
  per_team as (
    select
      team_name_ws,
      count(*) filter (where channel='left')   as l,
      count(*) filter (where channel='center') as c,
      count(*) filter (where channel='right')  as r,
      count(*) as total
    from entries
    group by team_name_ws
  ),
  -- attach home/away
  side as (
    select
      pt.team_name_ws,
      case
        when pt.team_name_ws = m.home_team then 'home'
        when pt.team_name_ws = m.away_team then 'away'
        else null
      end as side,
      pt.l, pt.c, pt.r, pt.total
    from per_team pt
    join public.wc_raw_whoscored_matches m on m.whoscored_match_id::text = p_match_id_ws
  ),
  normalised as (
    select side,
           round((l::numeric / nullif(total,0)) * 100)::int as l_pct,
           round((c::numeric / nullif(total,0)) * 100)::int as c_pct,
           -- right = 100 - l - c so each side sums to exactly 100
           (100
             - round((l::numeric / nullif(total,0)) * 100)::int
             - round((c::numeric / nullif(total,0)) * 100)::int) as r_pct
    from side where side is not null
  )
  select jsonb_build_object(
    'home', (select jsonb_build_object('left',l_pct,'center',c_pct,'right',r_pct)
             from normalised where side='home'),
    'away', (select jsonb_build_object('left',l_pct,'center',c_pct,'right',r_pct)
             from normalised where side='away')
  );
$$;

grant execute on function public.wc_build_flanks_actual(text) to anon, authenticated, service_role;
