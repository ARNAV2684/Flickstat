-- 0176: every event a player card draws carries its WhoScored event id.
--
-- The viz API (docs/VIZ_API_MCP_PLAN.md) lets a creator ask for ONE event:
-- "Anderson's key pass to Haaland v Chelsea", one tackle, one touch. The
-- card can already pick a single event when clicked, but only by its index
-- in the list, and get_player_passes ordered by minute alone, so two passes
-- in the same minute could swap places between two loads. An index is not
-- an address.
--
-- raw_whoscored_events_players.whoscored_event_id is: it is the table's key
-- and a re-scrape upserts the same id. These three readers now return it
-- (event_id) and the second, and order by minute, second, then id, so the
-- list itself is deterministic too. Both columns are added at the END of the
-- result, and the site's readers ignore columns they do not name, so nothing
-- on the site changes.
--
-- A changed result type means drop and create; the grants are restored.

-- ─── Passes ────────────────────────────────────────────────────────────────
drop function if exists public.get_player_passes(uuid, text, integer);

create function public.get_player_passes(p_lens_player_id uuid, p_competition_code text default null::text, p_season_start_year integer default null::integer)
 returns table(x double precision, y double precision, end_x double precision, end_y double precision, minute integer, outcome text, is_key_pass boolean, is_progressive boolean, home_team text, away_team text, match_date date, receiver_id text, receiver_name text, event_id text, second integer)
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
    rx.name,
    e.whoscored_event_id,
    e.second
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
  ORDER BY e.minute ASC, e.second ASC NULLS FIRST, e.whoscored_event_id
  LIMIT 10000;
$function$;

grant execute on function public.get_player_passes(uuid, text, integer) to anon, authenticated, service_role;

-- ─── Defensive actions ──────────────────────────────────────────────────────
drop function if exists public.get_player_defensive_actions(uuid, text, integer);

create function public.get_player_defensive_actions(p_lens_player_id uuid, p_competition_code text default null::text, p_season_start_year integer default null::integer)
 returns table(x double precision, y double precision, event_type text, outcome text, minute integer, home_team text, away_team text, match_date date, event_id text, second integer)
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
    e.x, e.y, e.event_type, e.outcome, e.minute,
    m.home_team, m.away_team, m.match_date,
    e.whoscored_event_id,
    e.second
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.provider = 'whoscored'
   AND pei.external_id = e.player_id_ws::TEXT
  CROSS JOIN scope s
  JOIN match_external_ids mei
    ON mei.external_id = e.match_id_ws
   AND mei.provider = 'whoscored'
  JOIN matches m
    ON m.lens_match_id = mei.lens_match_id
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr
    AND e.event_type IN ('Tackle', 'Interception', 'BallRecovery', 'Aerial', 'Clearance')
  ORDER BY e.minute, e.second NULLS FIRST, e.whoscored_event_id;
$function$;

grant execute on function public.get_player_defensive_actions(uuid, text, integer) to anon, authenticated, service_role;

-- ─── Touches (heatmap) ─────────────────────────────────────────────────────
drop function if exists public.get_player_touch_events(uuid, text, integer);

create function public.get_player_touch_events(p_lens_player_id uuid, p_competition_code text default null::text, p_season_start_year integer default null::integer)
 returns table(x double precision, y double precision, event_type text, outcome text, minute integer, is_key_pass boolean, is_progressive boolean, home_team text, away_team text, match_date date, event_id text, second integer)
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
    e.x, e.y, e.event_type, e.outcome, e.minute,
    e.is_key_pass, e.is_progressive,
    m.home_team, m.away_team, m.match_date,
    e.whoscored_event_id,
    e.second
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.external_id = e.player_id_ws
   AND pei.provider = 'whoscored'
  CROSS JOIN scope s
  LEFT JOIN match_external_ids mei
    ON mei.external_id = e.match_id_ws
   AND mei.provider = 'whoscored'
  LEFT JOIN matches m
    ON m.lens_match_id = mei.lens_match_id
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr
    AND e.event_type NOT IN (
      'SubstitutionOn','SubstitutionOff',
      'FormationChange','FormationSet',
      'Start','End','Card',
      'OffsideGiven','OffsidePass','OffsideProvoked'
    )
    AND e.x IS NOT NULL
    AND e.y IS NOT NULL
  ORDER BY e.minute, e.second NULLS FIRST, e.whoscored_event_id
  LIMIT 10000;
$function$;

grant execute on function public.get_player_touch_events(uuid, text, integer) to anon, authenticated, service_role;
