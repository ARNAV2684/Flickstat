-- 0134: return the pass receiver from get_player_passes.
--
-- The receiver is already on the row (migration 0133, written at ingest), so
-- this adds two columns and two lookup joins, and NO new work per pass. The
-- frontend groups the result client-side for its receiver panel rather than
-- calling a second endpoint, so the whole feature costs one join on an already
-- unique index: player_external_ids is 1:1 on (provider, external_id) for
-- whoscored, verified before writing this, because a duplicate there would
-- silently double every pass on the map.
--
-- RETURNS TABLE changes, so this is DROP + CREATE rather than CREATE OR
-- REPLACE. That also drops the grants, which is why they are re-issued at the
-- bottom; the whole file runs in one transaction, so the RPC is never visibly
-- missing.
--
-- `with scope as materialized` is NOT decoration. Without it the planner
-- re-runs player_default_scope() once per returned row (observed loops=3870 on
-- a 3,870-row result) and the 686ms tail that caused comes straight back. See
-- migration 0132.
--
-- LEFT JOIN on the receiver, never INNER: a pass with no receiver is a real
-- and correct state (unsuccessful pass, or a match ingested before 0133), and
-- an inner join would silently drop those passes off the pass map entirely.

drop function if exists public.get_player_passes(uuid, text, integer);

create function public.get_player_passes(
  p_lens_player_id uuid,
  p_competition_code text default null::text,
  p_season_start_year integer default null::integer
)
returns table(
  x double precision,
  y double precision,
  end_x double precision,
  end_y double precision,
  minute integer,
  outcome text,
  is_key_pass boolean,
  is_progressive boolean,
  home_team text,
  away_team text,
  match_date date,
  receiver_id text,
  receiver_name text
)
language sql
stable security definer
set search_path to 'public'
as $function$
  with scope as materialized (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  )
  SELECT
    e.x, e.y, e.end_x, e.end_y, e.minute, e.outcome,
    COALESCE(e.is_key_pass, false),
    COALESCE(e.is_progressive, false),
    m.home_team, m.away_team, m.match_date,
    e.receiver_player_id_ws,
    rx.name
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.external_id = e.player_id_ws
   AND pei.provider = 'whoscored'
  CROSS JOIN scope s
  JOIN match_external_ids mei
    ON mei.external_id = e.match_id_ws
   AND mei.provider = 'whoscored'
  JOIN matches m
    ON m.lens_match_id = mei.lens_match_id
  LEFT JOIN player_external_ids rx_pei
    ON rx_pei.external_id = e.receiver_player_id_ws
   AND rx_pei.provider = 'whoscored'
  LEFT JOIN players rx
    ON rx.lens_player_id = rx_pei.lens_player_id
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr
    AND e.event_type = 'Pass'
    AND e.end_x IS NOT NULL
    AND e.end_y IS NOT NULL
  ORDER BY e.minute ASC
  LIMIT 10000;
$function$;

grant execute on function public.get_player_passes(uuid, text, integer) to anon, authenticated, service_role;
