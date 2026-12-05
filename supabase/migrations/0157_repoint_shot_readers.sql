-- 0157: point every shot reader at club_shots, so BSD shots show wherever
-- Understat shots do.
--
-- Plan: docs/BSD_SHOTS_FALLBACK_PLAN.md, section 5.3. Requires 0156.
--
-- WHERE THE OLD BODIES CAME FROM. Twelve of these 19 functions predate
-- supabase/migrations/, and 0067 rewrote bodies in place with a regex over
-- pg_get_functiondef, so the migration files are not a reliable record. Every
-- body below was rewritten from the LIVE definition, dumped read-only on
-- 18 Nov 2026 into docs/bsd_shots_fallback_dump.txt. That file is also the
-- rollback: running it restores every function exactly as it was.
--
-- THE RULE. Each function reads club_shots instead of
-- raw_understat_shots_players and reaches canonical ids through the view's
-- lens_match_id / lens_player_id instead of joining the Understat bridges
-- itself. Return columns, argument names and defaults are unchanged, so no
-- frontend type moves; the one exception is get_match_shots (no caller yet),
-- which gains columns for frontend item 9.1.
--
-- WHAT DOES NOT CHANGE FOR A MATCH UNDERSTAT COVERS. The view's Understat
-- branch is the raw table joined to the same bridges these functions joined.
-- Checked against live data before writing (18 Nov 2026): every Understat
-- shot's match is bridged (0 orphans), no canonical match or player has two
-- Understat ids, and last_action is never null. So, for Understat matches,
-- each rewritten function returns what the old one did, except where a
-- comment below says otherwise.
--
-- Every function here was already SECURITY DEFINER (owner postgres), which is
-- what the security_invoker view needs. Those without a pinned search_path
-- get one now, as 0143 did for the raw readers. CREATE OR REPLACE keeps each
-- function's existing grants; the one dropped and recreated is re-granted.


-- ════════════════════════════════════════════════════════════════════════
-- MATCH PAGE
-- ════════════════════════════════════════════════════════════════════════

-- ─── get_match_shots ────────────────────────────────────────────────────────
-- No caller yet: the match page reads the raw table by hand (frontend
-- lib/queries/match.ts). Frontend item 9.1 moves it here, so this returns
-- everything that page needs: the shooter's photo, the provider, and the
-- own-goal flag. New columns go at the end; the old ones keep their names
-- (understat_shot_id and player_id_us carry the BSD ids for BSD rows).
-- Changing a function's result columns needs DROP + CREATE.
drop function if exists public.get_match_shots(text);

create function public.get_match_shots(p_ws_match_id text)
returns table (
  understat_shot_id text,
  player_id_us      text,
  player_name       text,
  team_name         text,
  minute            integer,
  x                 double precision,
  y                 double precision,
  xg                double precision,
  result            text,
  situation         text,
  shot_type         text,
  last_action       text,
  side              text,
  lens_player_id    uuid,
  player_photo_url  text,
  source            text,
  is_own_goal       boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select
    s.shot_id,
    s.provider_player_id,
    -- An unmatched BSD shooter is still named, by BSD.
    coalesce(p.name, s.provider_player_name),
    coalesce(s.side, ''),
    s.minute,
    s.x,
    s.y,
    s.xg,
    s.result,
    s.situation,
    s.shot_type,
    coalesce(s.last_action, ''),
    s.side,
    s.lens_player_id,
    coalesce(nullif(p.cutout_url, ''), p.photo_url),
    s.source,
    s.is_own_goal
  from club_shots s
  join match_external_ids mei_ws
    on mei_ws.lens_match_id = s.lens_match_id
   and mei_ws.provider = 'whoscored'
  left join players p on p.lens_player_id = s.lens_player_id
  where mei_ws.external_id = p_ws_match_id
  order by s.minute;
$function$;

grant execute on function public.get_match_shots(text) to anon, authenticated, service_role;


-- ─── get_match_team_stats ───────────────────────────────────────────────────
create or replace function public.get_match_team_stats(p_ws_match_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
DECLARE
  v_home_team_match TEXT;
  v_home_ws TEXT;
  v_lens_match_id UUID;
  v_result JSONB;
BEGIN
  -- Resolve canonical home team + match
  SELECT m.home_team, m.lens_match_id INTO v_home_team_match, v_lens_match_id
  FROM match_external_ids ws
  JOIN matches m ON m.lens_match_id = ws.lens_match_id
  WHERE ws.provider = 'whoscored' AND ws.external_id = p_ws_match_id;

  -- Resolve WS home team name (handles short name mismatches)
  SELECT e.team_name_ws INTO v_home_ws
  FROM (SELECT DISTINCT team_name_ws FROM raw_whoscored_events_players WHERE match_id_ws = p_ws_match_id) e
  JOIN team_external_ids te ON te.provider_name = e.team_name_ws AND te.provider = 'whoscored'
  JOIN teams t ON t.lens_team_id = te.lens_team_id
  WHERE EXISTS (
    SELECT 1 FROM team_external_ids te2
    WHERE te2.lens_team_id = t.lens_team_id AND te2.provider_name = v_home_team_match
  )
  LIMIT 1;

  IF v_home_ws IS NULL THEN
    SELECT e.team_name_ws INTO v_home_ws
    FROM (SELECT DISTINCT team_name_ws FROM raw_whoscored_events_players WHERE match_id_ws = p_ws_match_id) e
    WHERE e.team_name_ws = v_home_team_match
    LIMIT 1;
  END IF;

  WITH
  ws_events AS (
    SELECT
      event_type,
      outcome,
      is_key_pass,
      CASE WHEN team_name_ws = v_home_ws THEN 'home' ELSE 'away' END AS side
    FROM raw_whoscored_events_players
    WHERE match_id_ws = p_ws_match_id
  ),
  ws_agg AS (
    SELECT
      COUNT(*) FILTER (WHERE event_type = 'Pass' AND side = 'home') AS home_passes,
      COUNT(*) FILTER (WHERE event_type = 'Pass' AND side = 'away') AS away_passes,
      COUNT(*) FILTER (WHERE event_type = 'Pass' AND side = 'home' AND outcome = 'Successful') AS home_passes_acc,
      COUNT(*) FILTER (WHERE event_type = 'Pass' AND side = 'away' AND outcome = 'Successful') AS away_passes_acc,
      COUNT(*) FILTER (WHERE is_key_pass = true AND side = 'home') AS home_key_passes,
      COUNT(*) FILTER (WHERE is_key_pass = true AND side = 'away') AS away_key_passes,
      COUNT(*) FILTER (WHERE event_type = 'CornerAwarded' AND side = 'home') AS home_corners,
      COUNT(*) FILTER (WHERE event_type = 'CornerAwarded' AND side = 'away') AS away_corners,
      COUNT(*) FILTER (WHERE event_type = 'Tackle' AND side = 'home') AS home_tackles,
      COUNT(*) FILTER (WHERE event_type = 'Tackle' AND side = 'away') AS away_tackles,
      COUNT(*) FILTER (WHERE event_type = 'Interception' AND side = 'home') AS home_interceptions,
      COUNT(*) FILTER (WHERE event_type = 'Interception' AND side = 'away') AS away_interceptions,
      COUNT(*) FILTER (WHERE event_type = 'Foul' AND side = 'home') AS home_fouls,
      COUNT(*) FILTER (WHERE event_type = 'Foul' AND side = 'away') AS away_fouls,
      COUNT(*) FILTER (WHERE event_type = 'Aerial' AND outcome = 'Successful' AND side = 'home') AS home_aerials,
      COUNT(*) FILTER (WHERE event_type = 'Aerial' AND outcome = 'Successful' AND side = 'away') AS away_aerials,
      COUNT(*) FILTER (WHERE event_type = 'Clearance' AND side = 'home') AS home_clearances,
      COUNT(*) FILTER (WHERE event_type = 'Clearance' AND side = 'away') AS away_clearances
    FROM ws_events
  ),
  us_agg AS (
    SELECT
      COUNT(*) FILTER (WHERE side = 'h') AS home_shots,
      COUNT(*) FILTER (WHERE side = 'a') AS away_shots,
      COUNT(*) FILTER (WHERE side = 'h' AND result IN ('Goal', 'SavedShot')) AS home_sot,
      COUNT(*) FILTER (WHERE side = 'a' AND result IN ('Goal', 'SavedShot')) AS away_sot
    FROM club_shots
    WHERE lens_match_id = v_lens_match_id
  )
  SELECT jsonb_build_object(
    'possession_home', ROUND(ws.home_passes::numeric / NULLIF(ws.home_passes + ws.away_passes, 0) * 100, 1),
    'possession_away', ROUND(ws.away_passes::numeric / NULLIF(ws.home_passes + ws.away_passes, 0) * 100, 1),
    'shots_home', COALESCE(us.home_shots, 0),
    'shots_away', COALESCE(us.away_shots, 0),
    'shots_on_target_home', COALESCE(us.home_sot, 0),
    'shots_on_target_away', COALESCE(us.away_sot, 0),
    'passes_home', ws.home_passes,
    'passes_away', ws.away_passes,
    'pass_accuracy_home', ROUND(ws.home_passes_acc::numeric / NULLIF(ws.home_passes, 0) * 100, 1),
    'pass_accuracy_away', ROUND(ws.away_passes_acc::numeric / NULLIF(ws.away_passes, 0) * 100, 1),
    'key_passes_home', ws.home_key_passes,
    'key_passes_away', ws.away_key_passes,
    'corners_home', ws.home_corners,
    'corners_away', ws.away_corners,
    'tackles_home', ws.home_tackles,
    'tackles_away', ws.away_tackles,
    'interceptions_home', ws.home_interceptions,
    'interceptions_away', ws.away_interceptions,
    'fouls_home', ws.home_fouls,
    'fouls_away', ws.away_fouls,
    'aerials_won_home', ws.home_aerials,
    'aerials_won_away', ws.away_aerials,
    'clearances_home', ws.home_clearances,
    'clearances_away', ws.away_clearances
  ) INTO v_result
  FROM ws_agg ws, us_agg us;

  RETURN COALESCE(v_result, '{}'::jsonb);
END;
$function$;


-- ─── get_match_flank_stats ──────────────────────────────────────────────────
create or replace function public.get_match_flank_stats(p_ws_match_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
DECLARE
  v_home_team_match TEXT;
  v_home_ws TEXT;
  v_lens_match_id UUID;
  v_result JSONB;
BEGIN
  -- Resolve canonical home team + match
  SELECT m.home_team, m.lens_match_id INTO v_home_team_match, v_lens_match_id
  FROM match_external_ids ws
  JOIN matches m ON m.lens_match_id = ws.lens_match_id
  WHERE ws.provider = 'whoscored' AND ws.external_id = p_ws_match_id;

  -- Resolve WS home team name
  SELECT e.team_name_ws INTO v_home_ws
  FROM (SELECT DISTINCT team_name_ws FROM raw_whoscored_events_players WHERE match_id_ws = p_ws_match_id) e
  JOIN team_external_ids te ON te.provider_name = e.team_name_ws AND te.provider = 'whoscored'
  JOIN teams t ON t.lens_team_id = te.lens_team_id
  WHERE EXISTS (
    SELECT 1 FROM team_external_ids te2
    WHERE te2.lens_team_id = t.lens_team_id AND te2.provider_name = v_home_team_match
  )
  LIMIT 1;

  IF v_home_ws IS NULL THEN
    SELECT e.team_name_ws INTO v_home_ws
    FROM (SELECT DISTINCT team_name_ws FROM raw_whoscored_events_players WHERE match_id_ws = p_ws_match_id) e
    WHERE e.team_name_ws = v_home_team_match
    LIMIT 1;
  END IF;

  WITH
  -- WhoScored: successful passes into the final third (end_x >= 66.67)
  -- y-axis inverted: y=0 = right, y=100 = left
  ws_attacks AS (
    SELECT
      CASE WHEN team_name_ws = v_home_ws THEN 'home' ELSE 'away' END AS side,
      CASE
        WHEN end_y > 66.67 THEN 'left'
        WHEN end_y < 33.33 THEN 'right'
        ELSE 'center'
      END AS zone
    FROM raw_whoscored_events_players
    WHERE match_id_ws = p_ws_match_id
      AND event_type = 'Pass'
      AND outcome = 'Successful'
      AND end_x >= 66.67
  ),
  attack_agg AS (
    SELECT side, zone, COUNT(*) AS attacks
    FROM ws_attacks
    GROUP BY side, zone
  ),
  -- Shots per zone (Understat orientation: y 0→1, y<0.333=left, y>0.667=right;
  -- BSD rows are converted to it by club_shots)
  us_shots AS (
    SELECT
      CASE WHEN side = 'h' THEN 'home' ELSE 'away' END AS side,
      CASE
        WHEN y < 0.333 THEN 'left'
        WHEN y > 0.667 THEN 'right'
        ELSE 'center'
      END AS zone,
      xg
    FROM club_shots
    WHERE lens_match_id = v_lens_match_id
  ),
  shot_agg AS (
    SELECT side, zone, COUNT(*) AS shots, ROUND(SUM(xg)::numeric, 2) AS total_xg
    FROM us_shots
    GROUP BY side, zone
  ),
  all_zones AS (
    SELECT s.side, s.zone,
      COALESCE(a.attacks, 0) AS attacks,
      COALESCE(sh.shots, 0) AS shots,
      COALESCE(sh.total_xg, 0) AS xg
    FROM (
      VALUES ('home','left'),('home','center'),('home','right'),
             ('away','left'),('away','center'),('away','right')
    ) s(side, zone)
    LEFT JOIN attack_agg a ON a.side = s.side AND a.zone = s.zone
    LEFT JOIN shot_agg sh ON sh.side = s.side AND sh.zone = s.zone
  )
  SELECT jsonb_build_object(
    'home', jsonb_agg(
      jsonb_build_object('flank', zone, 'attacks', attacks, 'shots', shots, 'xg', xg)
      ORDER BY CASE zone WHEN 'left' THEN 1 WHEN 'center' THEN 2 WHEN 'right' THEN 3 END
    ) FILTER (WHERE side = 'home'),
    'away', jsonb_agg(
      jsonb_build_object('flank', zone, 'attacks', attacks, 'shots', shots, 'xg', xg)
      ORDER BY CASE zone WHEN 'left' THEN 1 WHEN 'center' THEN 2 WHEN 'right' THEN 3 END
    ) FILTER (WHERE side = 'away')
  ) INTO v_result
  FROM all_zones;

  RETURN COALESCE(v_result, '{}'::jsonb);
END;
$function$;


-- ─── get_match_key_events ───────────────────────────────────────────────────
-- Own-goal detection (0146) cross-checks WhoScored goals against shots flagged
-- as own goals. It now uses club_shots.is_own_goal, so a BSD match gets the
-- same detection.
create or replace function public.get_match_key_events(p_ws_match_id text)
returns jsonb
language plpgsql
stable
security definer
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
  raw_events as (
    select
      e.event_type, e.player_id_ws, e.team_name_ws, e.minute, e.second, e.card_type,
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
      ) as is_own_goal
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
      null::text as card_type,
      false as is_own_goal,
      soff.player_name as player_off_name,
      soff.player_slug as player_off_slug,
      son.player_name as player_on_name,
      son.player_slug as player_on_slug
    from subs_off soff
    join subs_on son on son.team_name_ws = soff.team_name_ws and son.minute = soff.minute and son.rn = soff.rn
  ),
  goals_and_cards as (
    select
      event_type, team_name_ws as team, side, minute, second, card_type, is_own_goal,
      player_name, player_slug,
      null::text as player_off_name, null::text as player_off_slug
    from events_with_side
    where event_type in ('Goal', 'Card')
  ),
  all_events as (
    select event_type, team, side, minute, second, card_type, is_own_goal,
      player_name, player_slug,
      player_off_name as secondary_name, player_off_slug as secondary_slug
    from goals_and_cards
    union all
    select event_type, team, side, minute, second, card_type, is_own_goal,
      player_on_name, player_on_slug,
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
      'card_type', ae.card_type,
      'is_own_goal', ae.is_own_goal,
      'player_name', ae.player_name,
      'player_slug', ae.player_slug,
      'secondary_name', ae.secondary_name,
      'secondary_slug', ae.secondary_slug
    ) order by ae.minute, ae.second
  ), '[]'::jsonb) into v_result
  from all_events ae;

  return v_result;
end;
$function$;


-- ─── get_match_goalkeeper_events ────────────────────────────────────────────
-- No caller in the repo. The third argument was an Understat match id, and a
-- caller that passed null got no xG. The match now comes from p_match_id_ws,
-- which every match has; p_match_id_us is used only if the WhoScored id is
-- not bridged. The argument stays so the signature does not change.
create or replace function public.get_match_goalkeeper_events(
  p_match_id_ws text,
  p_player_id_ws text,
  p_match_id_us text default null::text
)
returns table (x double precision, y double precision, event_type text, outcome text, minute integer, xg double precision, shot_player_name text)
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
DECLARE
  v_lens_match_id uuid;
BEGIN
  SELECT mei.lens_match_id INTO v_lens_match_id
  FROM match_external_ids mei
  WHERE mei.provider = 'whoscored' AND mei.external_id = p_match_id_ws;

  IF v_lens_match_id IS NULL AND p_match_id_us IS NOT NULL THEN
    SELECT mei.lens_match_id INTO v_lens_match_id
    FROM match_external_ids mei
    WHERE mei.provider = 'understat' AND mei.external_id = p_match_id_us;
  END IF;

  RETURN QUERY
  WITH ws_events AS (
    SELECT
      e.x, e.y, e.event_type, e.outcome, e.minute,
      ROW_NUMBER() OVER (PARTITION BY e.minute ORDER BY e.whoscored_event_id) as rn
    FROM raw_whoscored_events_players e
    WHERE e.match_id_ws = p_match_id_ws
      AND e.player_id_ws = p_player_id_ws
  ),
  us_shots AS (
    SELECT
      s.xg, s.lens_player_id, s.provider_player_name, s.minute,
      ROW_NUMBER() OVER (PARTITION BY s.minute ORDER BY s.shot_id) as rn
    FROM club_shots s
    WHERE s.lens_match_id = v_lens_match_id
      AND s.result = 'SavedShot'
  )
  SELECT
    w.x,
    w.y,
    w.event_type,
    w.outcome,
    w.minute,
    u.xg,
    coalesce(p.name, u.provider_player_name) as shot_player_name
  FROM ws_events w
  LEFT JOIN us_shots u ON
    w.event_type = 'Save' AND
    u.minute = w.minute AND
    u.rn = w.rn
  LEFT JOIN players p ON
    p.lens_player_id = u.lens_player_id
  ORDER BY w.minute ASC, w.rn ASC;
END;
$function$;


-- ════════════════════════════════════════════════════════════════════════
-- PLAYER PAGES
-- ════════════════════════════════════════════════════════════════════════

-- ─── get_player_shots(uuid, ...) ────────────────────────────────────────────
-- The canonical-id version. A BSD row has no Understat match or assister id:
-- match_id_us and assisted_by_id_us are null for it, and player_id_us holds
-- the BSD id (grouping key only, as frontend item 9.6 notes).
--
-- The player shot map moves to this version (frontend item 9.5), and it
-- needs each shot's fixture for its match filter, so the old text version's
-- home_team / away_team / match_date are added, with source and is_own_goal.
-- The function had no caller (site or database), so changing its columns
-- breaks nothing; that needs DROP + CREATE.
--
-- OWN GOALS ARE LEFT OUT. An own goal is not a shot the player took at the
-- goal he attacks. Understat files it under him at his own end (x near 0),
-- so on his shot map it counted as a shot and a miss, lowered his
-- conversion, and was drawn off the half-pitch. The match shot map still
-- shows it, marked as an own goal.
drop function if exists public.get_player_shots(uuid, text, integer);

create function public.get_player_shots(
  p_lens_player_id uuid,
  p_competition_code text default null::text,
  p_season_start_year integer default null::integer
)
returns table (understat_shot_id text, match_id_us text, player_id_us text, assisted_by_id_us text, minute integer, x double precision, y double precision, xg double precision, result text, situation text, shot_type text, last_action text, side text, home_team text, away_team text, match_date date, source text, is_own_goal boolean)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with scope as materialized (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  )
  SELECT
    s.shot_id, s.match_id_us, s.provider_player_id, s.assisted_by_id_us,
    s.minute, s.x, s.y, s.xg, s.result, s.situation, s.shot_type,
    coalesce(s.last_action, ''), s.side,
    m.home_team, m.away_team, m.match_date, s.source, s.is_own_goal
  FROM club_shots s
  JOIN matches m ON m.lens_match_id = s.lens_match_id
  JOIN competitions c ON c.competition_id = m.competition_id
  JOIN seasons se ON se.season_id = m.season_id
  CROSS JOIN scope sc
  WHERE s.lens_player_id = p_lens_player_id
    AND c.code = sc.cc
    AND se.start_year = sc.yr
    AND NOT s.is_own_goal
  ORDER BY s.minute;
$function$;

grant execute on function public.get_player_shots(uuid, text, integer) to anon, authenticated, service_role;


-- ─── get_player_shots(text, ...) ────────────────────────────────────────────
-- Keyed on an Understat player id, so it can never see a BSD shot (nor any
-- shot by a player Understat has not listed). Moved to the view so nothing
-- reads the raw table, but its only caller (frontend lib/queries/player.ts)
-- should move to the uuid version (frontend item 9.5); then drop this one.
create or replace function public.get_player_shots(
  p_player_id_us text,
  p_competition_code text default null::text,
  p_season_start_year integer default null::integer
)
returns table (x double precision, y double precision, xg double precision, result text, situation text, shot_type text, last_action text, minute integer, player_id_us text, home_team text, away_team text, match_date date)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with scope as materialized (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(
      (select pe.lens_player_id from player_external_ids pe
        where pe.provider = 'understat' and pe.external_id = p_player_id_us
        limit 1)
    ) d on true
  )
  SELECT
    s.x, s.y, s.xg, s.result, s.situation, s.shot_type, coalesce(s.last_action, ''),
    s.minute, s.player_id_us, m.home_team, m.away_team, m.match_date
  FROM club_shots s
  JOIN matches m ON m.lens_match_id = s.lens_match_id
  JOIN competitions c ON c.competition_id = m.competition_id
  JOIN seasons se ON se.season_id = m.season_id
  CROSS JOIN scope sc
  WHERE s.player_id_us = p_player_id_us
    AND c.code = sc.cc
    AND se.start_year = sc.yr
  ORDER BY s.minute ASC;
$function$;


-- ─── get_shots_by_player_ids(text[]) ────────────────────────────────────────
-- Understat ids again, so Understat shots only. No caller in the repo; the
-- landing page reads the raw table by hand and should move to
-- get_shots_by_lens_player_ids (below, frontend item 9.4). The old body did
-- not join a match bridge; the view does, which changes nothing today
-- because no Understat shot belongs to an unbridged match.
create or replace function public.get_shots_by_player_ids(p_player_ids_us text[])
returns table (understat_shot_id text, player_id_us text, minute integer, x double precision, y double precision, xg double precision, result text, situation text, shot_type text)
language sql
security definer
set search_path = public, pg_temp
as $function$
  SELECT
    s.shot_id,
    s.player_id_us,
    s.minute,
    s.x,
    s.y,
    s.xg,
    s.result,
    s.situation,
    s.shot_type
  FROM club_shots s
  WHERE s.player_id_us = ANY(p_player_ids_us)
  ORDER BY s.xg DESC;
$function$;


-- ─── get_player_set_piece_shots ─────────────────────────────────────────────
-- Match date now comes from club_match_dates (WhoScored's date) rather than
-- raw_understat_matches, which a BSD shot has no row in. The two agree on
-- every match Understat covers. NOT matches.match_date: that is stale for
-- rescheduled fixtures (see 0156).
create or replace function public.get_player_set_piece_shots(player_lens_id uuid)
returns table (x double precision, y double precision, xg double precision, result text, situation text, shot_type text, minute integer, match_date date)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  SELECT
    s.x,
    s.y,
    s.xg,
    s.result,
    s.situation,
    s.shot_type,
    s.minute,
    d.match_date
  FROM club_shots s
  JOIN club_match_dates d ON d.lens_match_id = s.lens_match_id
  WHERE s.lens_player_id = player_lens_id
    AND s.situation IS NOT NULL
    AND s.situation <> 'OpenPlay'
  ORDER BY d.match_date DESC, s.minute ASC;
$function$;


-- ─── get_player_match_performance(uuid) and (text) ──────────────────────────
-- Only per_match_xg changes: xG per club_match_dates date (WhoScored's, equal
-- to Understat's wherever Understat has the match) instead of per Understat
-- match date. The join to the schedule was already by date. The rest,
-- including the hard-coded 'Premier League' / '2025' schedule filter, is
-- untouched; that filter is a separate, older problem.
create or replace function public.get_player_match_performance(p_lens_player_id uuid)
returns table (match_date date, opponent text, is_home boolean, did_play boolean, is_starter boolean, passes integer, accurate_passes integer, key_passes integer, shots integer, goals integer, tackles integer, interceptions integer, recoveries integer, clearances integer, successful_dribbles integer, aerials_won integer, fouls_committed integer, match_xg double precision)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  WITH player_team AS (
    -- Resolve the player's current team via WhoScored lineup data
    SELECT DISTINCT l.team_name_ws
    FROM raw_whoscored_lineups l
    JOIN player_external_ids pei
      ON pei.external_id = l.player_id_ws AND pei.provider = 'whoscored'
    WHERE pei.lens_player_id = p_lens_player_id
    LIMIT 1
  ),
  team_schedule AS (
    SELECT
      wsm.whoscored_match_id,
      wsm.match_date,
      CASE
        WHEN wsm.home_team = pt.team_name_ws THEN wsm.away_team
        ELSE wsm.home_team
      END AS opponent,
      (wsm.home_team = pt.team_name_ws) AS is_home
    FROM raw_whoscored_matches wsm
    CROSS JOIN player_team pt
    WHERE wsm.competition = 'Premier League'
      AND wsm.season = '2025'
      AND (wsm.home_team = pt.team_name_ws OR wsm.away_team = pt.team_name_ws)
  ),
  player_appearances AS (
    SELECT DISTINCT
      l.match_id_ws,
      l.is_starter
    FROM raw_whoscored_lineups l
    JOIN player_external_ids pei
      ON pei.external_id = l.player_id_ws AND pei.provider = 'whoscored'
    WHERE pei.lens_player_id = p_lens_player_id
  ),
  per_match_events AS (
    SELECT
      e.match_id_ws,
      COUNT(*) FILTER (WHERE e.event_type = 'Pass')::int AS passes,
      COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.outcome = 'Successful')::int AS accurate_passes,
      COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.is_key_pass = true)::int AS key_passes,
      COUNT(*) FILTER (WHERE e.event_type IN ('MissedShots','SavedShot','ShotOnPost','Goal'))::int AS shots,
      COUNT(*) FILTER (WHERE e.event_type = 'Goal')::int AS goals,
      COUNT(*) FILTER (WHERE e.event_type = 'Tackle')::int AS tackles,
      COUNT(*) FILTER (WHERE e.event_type = 'Interception')::int AS interceptions,
      COUNT(*) FILTER (WHERE e.event_type = 'BallRecovery')::int AS recoveries,
      COUNT(*) FILTER (WHERE e.event_type = 'Clearance')::int AS clearances,
      COUNT(*) FILTER (WHERE e.event_type = 'TakeOn' AND e.outcome = 'Successful')::int AS successful_dribbles,
      COUNT(*) FILTER (WHERE e.event_type = 'Aerial' AND e.outcome = 'Successful')::int AS aerials_won,
      COUNT(*) FILTER (WHERE e.event_type = 'Foul' AND e.outcome = 'Unsuccessful')::int AS fouls_committed
    FROM raw_whoscored_events_players e
    JOIN player_external_ids pei
      ON pei.external_id = e.player_id_ws AND pei.provider = 'whoscored'
    WHERE pei.lens_player_id = p_lens_player_id
    GROUP BY e.match_id_ws
  ),
  per_match_xg AS (
    SELECT
      d.match_date,
      SUM(s.xg) AS match_xg
    FROM club_shots s
    JOIN club_match_dates d ON d.lens_match_id = s.lens_match_id
    WHERE s.lens_player_id = p_lens_player_id
    GROUP BY d.match_date
  )
  SELECT
    ts.match_date,
    ts.opponent,
    ts.is_home,
    (pa.match_id_ws IS NOT NULL) AS did_play,
    COALESCE(pa.is_starter, false) AS is_starter,
    pme.passes,
    pme.accurate_passes,
    pme.key_passes,
    pme.shots,
    pme.goals,
    pme.tackles,
    pme.interceptions,
    pme.recoveries,
    pme.clearances,
    pme.successful_dribbles,
    pme.aerials_won,
    pme.fouls_committed,
    pmx.match_xg
  FROM team_schedule ts
  LEFT JOIN player_appearances pa ON pa.match_id_ws = ts.whoscored_match_id::text
  LEFT JOIN per_match_events pme ON pme.match_id_ws = ts.whoscored_match_id::text
  LEFT JOIN per_match_xg pmx ON pmx.match_date = ts.match_date
  ORDER BY ts.match_date ASC;
$function$;

create or replace function public.get_player_match_performance(p_lens_player_id text)
returns table (match_date date, opponent text, is_home boolean, did_play boolean, is_starter boolean, passes integer, accurate_passes integer, key_passes integer, shots integer, goals integer, tackles integer, interceptions integer, recoveries integer, clearances integer, successful_dribbles integer, aerials_won integer, fouls_committed integer, match_xg numeric)
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
  WITH player_team AS (
    -- Resolve the player's team name as it appears in the matches table.
    -- We join one match from lineups to the matches table and use a fuzzy match
    -- on the first/last characters to handle "Man City" vs "Manchester City".
    SELECT
      DISTINCT CASE
        WHEN (SUBSTRING(m.home_team FROM 1 FOR 3) = SUBSTRING(l.team_name_ws FROM 1 FOR 3)
              AND RIGHT(m.home_team, 2) = RIGHT(l.team_name_ws, 2)) THEN m.home_team
        ELSE m.away_team
      END as team_name_ws
    FROM raw_whoscored_lineups l
    JOIN raw_whoscored_matches m ON m.whoscored_match_id = l.match_id_ws::int
    JOIN player_external_ids pei ON pei.external_id = l.player_id_ws AND pei.provider = 'whoscored'
    WHERE pei.lens_player_id = p_lens_player_id::uuid
    LIMIT 1
  ),
  team_schedule AS (
    SELECT
      wsm.whoscored_match_id,
      wsm.match_date,
      CASE
        WHEN wsm.home_team = pt.team_name_ws THEN wsm.away_team
        ELSE wsm.home_team
      END AS opponent,
      (wsm.home_team = pt.team_name_ws) AS is_home
    FROM raw_whoscored_matches wsm
    CROSS JOIN player_team pt
    WHERE wsm.competition = 'Premier League'
      AND wsm.season = '2025'
      AND (wsm.home_team = pt.team_name_ws OR wsm.away_team = pt.team_name_ws)
  ),
  player_appearances AS (
    SELECT DISTINCT
      l.match_id_ws,
      l.is_starter
    FROM raw_whoscored_lineups l
    JOIN player_external_ids pei
      ON pei.external_id = l.player_id_ws AND pei.provider = 'whoscored'
    WHERE pei.lens_player_id = p_lens_player_id::uuid
  ),
  per_match_events AS (
    SELECT
      e.match_id_ws,
      COUNT(*) FILTER (WHERE e.event_type = 'Pass')::int AS passes,
      COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.outcome = 'Successful')::int AS accurate_passes,
      COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.is_key_pass = true)::int AS key_passes,
      COUNT(*) FILTER (WHERE e.event_type IN ('MissedShots','SavedShot','ShotOnPost','Goal'))::int AS shots,
      COUNT(*) FILTER (WHERE e.event_type = 'Goal')::int AS goals,
      COUNT(*) FILTER (WHERE e.event_type = 'Tackle')::int AS tackles,
      COUNT(*) FILTER (WHERE e.event_type = 'Interception')::int AS interceptions,
      COUNT(*) FILTER (WHERE e.event_type = 'BallRecovery')::int AS recoveries,
      COUNT(*) FILTER (WHERE e.event_type = 'Clearance')::int AS clearances,
      COUNT(*) FILTER (WHERE e.event_type = 'TakeOn' AND e.outcome = 'Successful')::int AS successful_dribbles,
      COUNT(*) FILTER (WHERE e.event_type = 'Aerial' AND e.outcome = 'Successful')::int AS aerials_won,
      COUNT(*) FILTER (WHERE e.event_type = 'Foul' AND e.outcome = 'Unsuccessful')::int AS fouls_committed
    FROM raw_whoscored_events_players e
    JOIN player_external_ids pei
      ON pei.external_id = e.player_id_ws AND pei.provider = 'whoscored'
    WHERE pei.lens_player_id = p_lens_player_id::uuid
    GROUP BY e.match_id_ws
  ),
  per_match_xg AS (
    SELECT
      d.match_date,
      SUM(s.xg) AS match_xg
    FROM club_shots s
    JOIN club_match_dates d ON d.lens_match_id = s.lens_match_id
    WHERE s.lens_player_id = p_lens_player_id::uuid
    GROUP BY d.match_date
  )
  SELECT
    ts.match_date,
    ts.opponent,
    ts.is_home,
    (pa.match_id_ws IS NOT NULL) AS did_play,
    COALESCE(pa.is_starter, false) AS is_starter,
    pme.passes,
    pme.accurate_passes,
    pme.key_passes,
    pme.shots,
    pme.goals,
    pme.tackles,
    pme.interceptions,
    pme.recoveries,
    pme.clearances,
    pme.successful_dribbles,
    pme.aerials_won,
    pme.fouls_committed,
    pmx.match_xg
  FROM team_schedule ts
  LEFT JOIN player_appearances pa ON pa.match_id_ws = ts.whoscored_match_id::text
  LEFT JOIN per_match_events pme ON pme.match_id_ws = ts.whoscored_match_id::text
  LEFT JOIN per_match_xg pmx ON pmx.match_date = ts.match_date
  ORDER BY ts.match_date ASC;
$function$;


-- ─── get_goalkeeper_match_stats ─────────────────────────────────────────────
-- Penalties faced/saved now come from whichever provider has the match's
-- shots. A match with no shots contributes zero, as before.
create or replace function public.get_goalkeeper_match_stats(
  p_lens_player_id uuid,
  p_competition_code text default null::text,
  p_season_start_year integer default null::integer
)
returns table (matches_played integer, goals_conceded integer, clean_sheets integer, penalties_faced integer, penalties_saved integer)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with scope as materialized (
    select coalesce(p_competition_code,  d.competition_code)  as cc,
           coalesce(p_season_start_year, d.season_start_year) as yr
    from (values (1)) v(dummy)
    left join lateral player_default_scope(p_lens_player_id) d on true
  ),
  gk_matches AS (
    SELECT DISTINCT
      ev.match_id_ws,
      ev.team_name_ws AS gk_team_ws,
      CASE
        WHEN wsm.home_team = ev.team_name_ws THEN 'h'
        WHEN wsm.away_team = ev.team_name_ws THEN 'a'
        ELSE NULL
      END AS gk_side
    FROM raw_whoscored_events_players ev
    JOIN player_external_ids pei
      ON pei.external_id = ev.player_id_ws
      AND pei.provider = 'whoscored'
      AND pei.lens_player_id = p_lens_player_id
    CROSS JOIN scope s
    LEFT JOIN raw_whoscored_matches wsm
      ON wsm.whoscored_match_id::text = ev.match_id_ws
    WHERE ev.match_id_ws IS NOT NULL
      AND ev.competition_code = s.cc
      AND ev.season_start_year = s.yr
  ),
  match_scores AS (
    SELECT
      gm.match_id_ws,
      gm.gk_side,
      CASE
        WHEN gm.gk_side = 'h' THEN m.away_score
        WHEN gm.gk_side = 'a' THEN m.home_score
        ELSE NULL
      END AS goals_conceded
    FROM gk_matches gm
    LEFT JOIN match_external_ids mei
      ON mei.external_id = gm.match_id_ws
      AND mei.provider = 'whoscored'
    LEFT JOIN matches m
      ON m.lens_match_id = mei.lens_match_id
  ),
  match_penalties AS (
    SELECT
      gm.match_id_ws,
      COUNT(*) FILTER (
        WHERE sh.situation = 'Penalty'
          AND sh.side IS NOT NULL
          AND sh.side <> gm.gk_side
      )::int AS penalties_faced,
      COUNT(*) FILTER (
        WHERE sh.situation = 'Penalty'
          AND sh.side IS NOT NULL
          AND sh.side <> gm.gk_side
          AND sh.result = 'SavedShot'
      )::int AS penalties_saved
    FROM gk_matches gm
    JOIN match_external_ids mei_ws
      ON mei_ws.external_id = gm.match_id_ws
      AND mei_ws.provider = 'whoscored'
    LEFT JOIN club_shots sh
      ON sh.lens_match_id = mei_ws.lens_match_id
    WHERE gm.gk_side IS NOT NULL
    GROUP BY gm.match_id_ws
  )
  SELECT
    COUNT(DISTINCT ms.match_id_ws)::int,
    COALESCE(SUM(ms.goals_conceded), 0)::int,
    COUNT(*) FILTER (WHERE ms.goals_conceded = 0)::int,
    COALESCE(SUM(mp.penalties_faced), 0)::int,
    COALESCE(SUM(mp.penalties_saved), 0)::int
  FROM match_scores ms
  LEFT JOIN match_penalties mp ON mp.match_id_ws = ms.match_id_ws;
$function$;


-- ════════════════════════════════════════════════════════════════════════
-- LEAGUE AND LANDING PAGES
-- ════════════════════════════════════════════════════════════════════════

-- ─── get_gameweek_top_shooter ───────────────────────────────────────────────
-- Groups by canonical player instead of Understat id. An unmatched shooter is
-- grouped by provider id, so he still competes, as an unmatched Understat
-- shooter did before. player_id_us is the player's Understat id where he has
-- one (the landing page's mini shot map is keyed on it until item 9.4).
create or replace function public.get_gameweek_top_shooter(
  lookback_days integer default 7,
  p_competition_code text default 'EPL'::text
)
returns table (lens_player_id uuid, name text, normalized_name text, "position" text, photo_url text, player_id_us text, player_id_ws text, team_name text, badge_url text, colour_primary text, colour_secondary text, market_value_tm text, shots integer, goals integer, match_home text, match_away text, match_date date, match_count integer, window_start date, window_end date)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  WITH win AS (
    SELECT MAX(m.match_date) AS d FROM (SELECT * FROM v_display_matches WHERE competition_code = p_competition_code) m WHERE m.home_score IS NOT NULL
  ),
  wm AS (
    SELECT m.lens_match_id, m.home_team, m.away_team, m.match_date
    FROM (SELECT * FROM v_display_matches WHERE competition_code = p_competition_code) m, win
    WHERE m.match_date BETWEEN gameweek_window_start(p_competition_code, win.d) AND win.d
      AND m.home_score IS NOT NULL
  ),
  evs AS (
    SELECT coalesce(s.lens_player_id::text, s.source || ':' || s.provider_player_id) AS pkey,
           s.lens_player_id, s.player_id_us, s.lens_match_id, s.result, s.xg,
           wm.home_team, wm.away_team, wm.match_date
    FROM club_shots s
    JOIN wm ON wm.lens_match_id = s.lens_match_id
  ),
  tot AS (
    SELECT pkey,
           (array_agg(lens_player_id))[1] AS lens_player_id,
           max(player_id_us) AS player_id_us,
           COUNT(*)::int AS shots,
           COUNT(*) FILTER (WHERE result = 'Goal')::int AS goals,
           COALESCE(SUM(xg), 0)::numeric AS total_xg,
           COUNT(DISTINCT lens_match_id)::int AS match_count,
           (array_agg(home_team ORDER BY match_date DESC))[1] AS match_home,
           (array_agg(away_team ORDER BY match_date DESC))[1] AS match_away,
           MAX(match_date) AS match_date
    FROM evs
    GROUP BY pkey
  ),
  top1 AS (
    SELECT *
    FROM tot
    ORDER BY goals DESC, (goals::numeric - total_xg) DESC, shots DESC
    LIMIT 1
  )
  SELECT
    p.lens_player_id, p.name, p.normalized_name, p."position", p.photo_url,
    coalesce(t1.player_id_us, pei_us.external_id), pei_ws.external_id,
    t.name, t.badge_url, t.colour_primary, t.colour_secondary,
    tm.market_value_tm,
    t1.shots, t1.goals,
    t1.match_home, t1.match_away, t1.match_date, t1.match_count,
    gameweek_window_start(p_competition_code, (SELECT d FROM win)) AS window_start,
    (SELECT d FROM win) AS window_end
  FROM top1 t1
  LEFT JOIN players p ON p.lens_player_id = t1.lens_player_id
  LEFT JOIN player_external_ids pei_us ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  LEFT JOIN player_external_ids pei_ws ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_tm ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id;
$function$;


-- ─── get_month_top_scorers / get_month_overperformers ───────────────────────
-- No caller in the repo. "The month" was the 30 days before the latest
-- raw_understat_matches date, which froze it at Understat's outage. It is now
-- the 30 days before the latest match that has shots, with dates from
-- club_match_dates (equal to Understat's wherever Understat has the match).
-- Both stay unscoped by competition, as they were.
create or replace function public.get_month_top_scorers(lim integer default 10)
returns table (lens_player_id uuid, name text, photo_url text, cutout_url text, position_cat text, team_name text, badge_url text, colour_primary text, colour_secondary text, month_goals integer, month_xg numeric)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  WITH anchor AS (
    SELECT ((SELECT MAX(d.match_date) FROM club_match_dates d
             WHERE EXISTS (SELECT 1 FROM club_shots s WHERE s.lens_match_id = d.lens_match_id))
            - INTERVAL '30 days')::date AS cutoff
  ),
  month_goals AS (
    SELECT
      s.lens_player_id,
      COUNT(*) FILTER (WHERE s.result = 'Goal')::int AS goals,
      COALESCE(SUM(s.xg), 0)::numeric                 AS xg_sum
    FROM club_shots s
    JOIN club_match_dates d ON d.lens_match_id = s.lens_match_id
    WHERE d.match_date >= (SELECT cutoff FROM anchor)
      AND s.lens_player_id IS NOT NULL
    GROUP BY s.lens_player_id
    HAVING COUNT(*) FILTER (WHERE s.result = 'Goal') > 0
  )
  SELECT
    p.lens_player_id,
    p.name,
    p.photo_url,
    p.cutout_url,
    normalize_position(p."position") AS position_cat,
    t.name AS team_name,
    t.badge_url,
    t.colour_primary,
    t.colour_secondary,
    mg.goals AS month_goals,
    mg.xg_sum AS month_xg
  FROM month_goals mg
  JOIN players p ON p.lens_player_id = mg.lens_player_id
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  ORDER BY mg.goals DESC, mg.xg_sum DESC
  LIMIT lim;
$function$;

create or replace function public.get_month_overperformers(lim integer default 10, min_xg numeric default 1.0)
returns table (lens_player_id uuid, name text, photo_url text, cutout_url text, position_cat text, team_name text, badge_url text, colour_primary text, colour_secondary text, month_goals integer, month_xg numeric, month_diff numeric)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  WITH anchor AS (
    SELECT ((SELECT MAX(d.match_date) FROM club_match_dates d
             WHERE EXISTS (SELECT 1 FROM club_shots s WHERE s.lens_match_id = d.lens_match_id))
            - INTERVAL '30 days')::date AS cutoff
  ),
  month_shots AS (
    SELECT
      s.lens_player_id,
      COUNT(*) FILTER (WHERE s.result = 'Goal')::int AS goals,
      COALESCE(SUM(s.xg), 0)::numeric                 AS xg_sum
    FROM club_shots s
    JOIN club_match_dates d ON d.lens_match_id = s.lens_match_id
    WHERE d.match_date >= (SELECT cutoff FROM anchor)
      AND s.lens_player_id IS NOT NULL
    GROUP BY s.lens_player_id
    HAVING COALESCE(SUM(s.xg), 0) >= min_xg
  )
  SELECT
    p.lens_player_id,
    p.name,
    p.photo_url,
    p.cutout_url,
    normalize_position(p."position") AS position_cat,
    t.name AS team_name,
    t.badge_url,
    t.colour_primary,
    t.colour_secondary,
    ms.goals                         AS month_goals,
    ms.xg_sum                        AS month_xg,
    (ms.goals::numeric - ms.xg_sum)  AS month_diff
  FROM month_shots ms
  JOIN players p ON p.lens_player_id = ms.lens_player_id
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  ORDER BY (ms.goals::numeric - ms.xg_sum) DESC
  LIMIT lim;
$function$;


-- ════════════════════════════════════════════════════════════════════════
-- TEAM PAGES
-- ════════════════════════════════════════════════════════════════════════

-- ─── get_team_xg_table ──────────────────────────────────────────────────────
create or replace function public.get_team_xg_table(p_competition_code text default 'EPL'::text)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
DECLARE
  v_result JSONB;
BEGIN
  WITH team_match_names AS (
    SELECT t.lens_team_id, t.name AS team_name, t.normalized_name,
           t.badge_url, t.colour_primary,
           ARRAY_AGG(DISTINCT te.provider_name)
             FILTER (WHERE te.provider_name IS NOT NULL) || ARRAY[t.name] AS match_names
    FROM teams t
    LEFT JOIN team_external_ids te ON te.lens_team_id = t.lens_team_id
    GROUP BY t.lens_team_id, t.name, t.normalized_name, t.badge_url, t.colour_primary
  ),
  match_xg AS (
    SELECT
      s.lens_match_id,
      COALESCE(SUM(s.xg) FILTER (WHERE s.side = 'h'), 0) AS home_xg,
      COALESCE(SUM(s.xg) FILTER (WHERE s.side = 'a'), 0) AS away_xg
    FROM club_shots s
    GROUP BY s.lens_match_id
  ),
  linked AS (
    SELECT
      m.home_team, m.away_team,
      m.home_score, m.away_score,
      mx.home_xg, mx.away_xg
    FROM v_display_matches m
    JOIN match_xg mx ON mx.lens_match_id = m.lens_match_id
    WHERE m.home_score IS NOT NULL
      AND m.competition_code = p_competition_code
  ),
  team_xg AS (
    SELECT
      tmn.lens_team_id,
      ROUND(SUM(CASE
        WHEN l.home_team = ANY(tmn.match_names) THEN l.home_xg
        WHEN l.away_team = ANY(tmn.match_names) THEN l.away_xg
        ELSE 0 END)::numeric, 2) AS xg_for,
      ROUND(SUM(CASE
        WHEN l.home_team = ANY(tmn.match_names) THEN l.away_xg
        WHEN l.away_team = ANY(tmn.match_names) THEN l.home_xg
        ELSE 0 END)::numeric, 2) AS xg_against,
      SUM(CASE
        WHEN l.home_team = ANY(tmn.match_names) THEN l.home_score
        WHEN l.away_team = ANY(tmn.match_names) THEN l.away_score
        ELSE 0 END)::int AS goals_for,
      SUM(CASE
        WHEN l.home_team = ANY(tmn.match_names) THEN l.away_score
        WHEN l.away_team = ANY(tmn.match_names) THEN l.home_score
        ELSE 0 END)::int AS goals_against,
      COUNT(*)::int AS matches_played
    FROM team_match_names tmn
    JOIN linked l ON (l.home_team = ANY(tmn.match_names) OR l.away_team = ANY(tmn.match_names))
    GROUP BY tmn.lens_team_id
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'team_name', tmn.team_name, 'lens_team_id', tmn.lens_team_id,
      'badge_url', tmn.badge_url, 'colour_primary', tmn.colour_primary,
      'normalized_name', tmn.normalized_name,
      'xg_for', tx.xg_for, 'xg_against', tx.xg_against,
      'xg_diff', tx.xg_for - tx.xg_against,
      'goals_for', tx.goals_for, 'goals_against', tx.goals_against,
      'goals_diff', tx.goals_for - tx.goals_against,
      'matches_played', tx.matches_played
    ) ORDER BY (tx.xg_for - tx.xg_against) DESC
  ) INTO v_result
  FROM team_match_names tmn
  JOIN team_xg tx ON tx.lens_team_id = tmn.lens_team_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$function$;


-- ─── get_team_fixture_details ───────────────────────────────────────────────
create or replace function public.get_team_fixture_details(
  p_lens_team_id uuid,
  p_competition_code text default null::text,
  p_season_start_year integer default null::integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_cc text;
  v_yr integer;
  v_match_names text[];
  v_result jsonb;
begin
  select coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  into v_cc, v_yr
  from team_default_scope(p_lens_team_id) d;

  select array_agg(distinct te.provider_name)
         || array[(select name from teams where lens_team_id = p_lens_team_id)]
  into v_match_names
  from team_external_ids te
  where te.lens_team_id = p_lens_team_id and te.provider_name is not null;

  with md as (
    select
      m.lens_match_id,
      (select te.lens_team_id
         from team_external_ids te
        where te.provider_name = m.home_team
        limit 1) as home_lens,
      max(case when x.provider = 'whoscored' then x.external_id end) as ws_id
    from matches m
    join competitions c on c.competition_id = m.competition_id
    join seasons s on s.season_id = m.season_id
    left join match_external_ids x on x.lens_match_id = m.lens_match_id
    where (m.home_team = any(v_match_names) or m.away_team = any(v_match_names))
      and c.code = v_cc
      and s.start_year = v_yr
      and m.home_score is not null
      and m.away_score is not null
    group by m.lens_match_id, m.home_team
  ),
  us as (
    select
      md.lens_match_id,
      count(*) filter (where s.side = 'h') as shots_h,
      count(*) filter (where s.side = 'a') as shots_a,
      round(coalesce(sum(s.xg) filter (where s.side = 'h'), 0)::numeric, 2) as xg_h,
      round(coalesce(sum(s.xg) filter (where s.side = 'a'), 0)::numeric, 2) as xg_a
    from md
    join club_shots s on s.lens_match_id = md.lens_match_id
    group by md.lens_match_id
  ),
  goals as (
    select
      md.lens_match_id,
      jsonb_agg(
        jsonb_build_object(
          'minute', s.minute,
          'side', case
                    when s.result = 'OwnGoal'
                      then case when s.side = 'h' then 'away' else 'home' end
                    else case when s.side = 'h' then 'home' else 'away' end
                  end,
          'player_name', coalesce(pl.name, s.provider_player_name),
          'is_own_goal', (s.result = 'OwnGoal')
        )
        order by s.minute
      ) as goals
    from md
    join club_shots s
      on s.lens_match_id = md.lens_match_id and s.result in ('Goal', 'OwnGoal')
    left join players pl on pl.lens_player_id = s.lens_player_id
    group by md.lens_match_id
  ),
  poss as (
    select
      md.lens_match_id,
      round(
        100.0 * count(*) filter (where e.event_type = 'Pass' and te.lens_team_id = md.home_lens)
        / nullif(count(*) filter (where e.event_type = 'Pass'), 0)
      , 1) as poss_h
    from md
    join raw_whoscored_events_players e on e.match_id_ws = md.ws_id
    left join team_external_ids te
      on te.provider = 'whoscored' and te.provider_name = e.team_name_ws
    group by md.lens_match_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'lens_match_id',    md.lens_match_id,
    'possession_home',  p.poss_h,
    'possession_away',  case when p.poss_h is null then null else round(100 - p.poss_h, 1) end,
    'shots_home',       coalesce(u.shots_h, 0),
    'shots_away',       coalesce(u.shots_a, 0),
    'xg_home',          u.xg_h,
    'xg_away',          u.xg_a,
    'goals',            coalesce(g.goals, '[]'::jsonb)
  )), '[]'::jsonb)
  into v_result
  from md
  left join us   u on u.lens_match_id = md.lens_match_id
  left join goals g on g.lens_match_id = md.lens_match_id
  left join poss p on p.lens_match_id = md.lens_match_id;

  return v_result;
end;
$function$;


-- ─── get_team_chance_creation ───────────────────────────────────────────────
-- Creators come from WhoScored key passes, not from the shot table, so BSD's
-- missing assister (plan 11.3) does not affect this. Shots only supply each
-- chance's situation and xG, matched by shooter and minute.
create or replace function public.get_team_chance_creation(
  p_lens_team_id uuid,
  p_competition_code text default null::text,
  p_season_start_year integer default null::integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_cc text;
  v_yr integer;
  v_ws_names text[];
  v_result jsonb;
begin
  select coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  into v_cc, v_yr
  from team_default_scope(p_lens_team_id) d;

  select array_agg(distinct te.provider_name)
  into v_ws_names
  from team_external_ids te
  where te.lens_team_id = p_lens_team_id
    and te.provider = 'whoscored'
    and te.provider_name is not null;

  with ms as (
    select
      m.lens_match_id,
      max(case when x.provider = 'whoscored' then x.external_id end) as ws_id,
      m.match_date, m.home_team, m.away_team,
      (m.home_team = any(v_ws_names)) as we_are_home,
      lower(regexp_replace(m.home_team, '\s+', '-', 'g')) || '-vs-' ||
        lower(regexp_replace(m.away_team, '\s+', '-', 'g')) || '-' ||
        m.match_date::text as match_slug
    from matches m
    join competitions c on c.competition_id = m.competition_id
    join seasons s on s.season_id = m.season_id
    join match_external_ids x on x.lens_match_id = m.lens_match_id
    where c.code = v_cc and s.start_year = v_yr and m.home_score is not null
      and (m.home_team = any(v_ws_names) or m.away_team = any(v_ws_names))
    group by m.lens_match_id, m.match_date, m.home_team, m.away_team
  ),
  kp as (
    select
      ms.lens_match_id, ms.ws_id, ms.we_are_home, ms.match_slug,
      case when ms.we_are_home then ms.away_team else ms.home_team end as opponent,
      e.whoscored_event_id,
      split_part(e.whoscored_event_id, '_', 2)::int as seq,
      e.minute, e.x, e.y, e.team_name_ws,
      pc.lens_player_id as creator_id
    from ms
    join raw_whoscored_events_players e
      on e.match_id_ws = ms.ws_id and e.is_key_pass
     and e.team_name_ws = any(v_ws_names)
     and e.x is not null and e.y is not null
    left join player_external_ids pc
      on pc.provider = 'whoscored' and pc.external_id = e.player_id_ws
  ),
  shot as (
    select distinct on (kp.whoscored_event_id)
      kp.whoscored_event_id, s.event_type, s.minute as shot_minute,
      ps.lens_player_id as shooter_id
    from kp
    join raw_whoscored_events_players s
      on s.match_id_ws = kp.ws_id and s.team_name_ws = kp.team_name_ws
     and s.event_type in ('Goal', 'SavedShot', 'MissedShots', 'ShotOnPost')
     and split_part(s.whoscored_event_id, '_', 2)::int between kp.seq + 1 and kp.seq + 4
     and s.minute between kp.minute and kp.minute + 1
    left join player_external_ids ps
      on ps.provider = 'whoscored' and ps.external_id = s.player_id_ws
    order by kp.whoscored_event_id, split_part(s.whoscored_event_id, '_', 2)::int
  ),
  rows as (
    select
      kp.x, kp.y, kp.minute,
      pl.name as creator,
      case shot.event_type
        when 'Goal' then 'goal'
        when 'SavedShot' then 'on'
        when 'MissedShots' then 'off'
        when 'ShotOnPost' then 'off'
      end as outcome,
      us.situation, us.xg,
      kp.opponent, kp.we_are_home, kp.match_slug, kp.lens_match_id
    from kp
    left join shot on shot.whoscored_event_id = kp.whoscored_event_id
    left join players pl on pl.lens_player_id = kp.creator_id
    left join lateral (
      select u.situation, round(u.xg::numeric, 3) as xg
      from club_shots u
      where u.lens_match_id = kp.lens_match_id
        and u.lens_player_id = shot.shooter_id
        and abs(u.minute - shot.shot_minute) <= 1
      limit 1
    ) us on true
  ),
  match_list as (
    select row_number() over (order by lens_match_id) - 1 as idx,
           lens_match_id, opponent, we_are_home, match_slug
    from (select distinct lens_match_id, opponent, we_are_home, match_slug from rows) d
  ),
  creator_list as (
    select row_number() over (order by creator) - 1 as idx, creator
    from (select distinct creator from rows where creator is not null) d
  )
  select jsonb_build_object(
    'matches', coalesce((
      select jsonb_agg(jsonb_build_object(
        'opponent', opponent, 'is_home', we_are_home, 'match_slug', match_slug
      ) order by idx) from match_list), '[]'::jsonb),
    'creators', coalesce((
      select jsonb_agg(creator order by idx) from creator_list), '[]'::jsonb),
    'chances', coalesce((
      select jsonb_agg(jsonb_build_object(
        'x', r.x, 'y', r.y, 'minute', r.minute,
        'c', cl.idx, 'm', ml.idx,
        'outcome', r.outcome, 'situation', r.situation, 'xg', r.xg
      ) order by ml.idx, r.minute)
      from rows r
      join match_list ml on ml.lens_match_id = r.lens_match_id
      left join creator_list cl on cl.creator = r.creator
    ), '[]'::jsonb)
  )
  into v_result;

  return v_result;
end;
$function$;


-- ─── get_team_goals_list ────────────────────────────────────────────────────
-- No caller in the repo. The old body could not survive the move: it found a
-- team's goals through each scorer's Understat PROFILE (raw team name, current
-- club), so a BSD shot, which has no Understat profile, could never appear,
-- and a player who had changed clubs had his old club's goals listed under
-- his new one. It now lists goals scored FOR the team: the shot's side,
-- resolved through the canonical match. p_team_name may be any provider's
-- name for the team or teams.name. Own goals are left out, as before.
create or replace function public.get_team_goals_list(p_team_name text)
returns table (scorer text, match_date date, home_team text, away_team text, minute integer, situation text, xg double precision)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  with team as (
    select t.lens_team_id
    from teams t
    where t.name = p_team_name
       or exists (select 1 from team_external_ids te
                  where te.lens_team_id = t.lens_team_id and te.provider_name = p_team_name)
    limit 1
  ),
  names as (
    select te.provider_name as n
    from team_external_ids te join team on team.lens_team_id = te.lens_team_id
    where te.provider_name is not null
    union
    select t.name from teams t join team on team.lens_team_id = t.lens_team_id
  )
  select
    coalesce(pl.name, s.provider_player_name) as scorer,
    m.match_date,
    m.home_team,
    m.away_team,
    s.minute,
    s.situation,
    s.xg
  from club_shots s
  join matches m on m.lens_match_id = s.lens_match_id
  left join players pl on pl.lens_player_id = s.lens_player_id
  where s.result = 'Goal'
    and (case when s.side = 'h' then m.home_team else m.away_team end) in (select n from names)
  order by m.match_date desc, s.minute asc;
$function$;


-- ════════════════════════════════════════════════════════════════════════
-- NEW READERS (frontend items 9.3 and 9.4)
-- ════════════════════════════════════════════════════════════════════════

-- ─── get_shots_by_lens_player_ids ───────────────────────────────────────────
-- Replaces the landing page's direct read of the raw table keyed on Understat
-- ids (lib/queries/landing.ts getShotsForPlayers). Same columns that query
-- selects, plus the canonical id and the provider.
create or replace function public.get_shots_by_lens_player_ids(p_lens_player_ids uuid[])
returns table (
  lens_player_id uuid,
  player_id_us   text,
  x              double precision,
  y              double precision,
  xg             double precision,
  result         text,
  situation      text,
  shot_type      text,
  last_action    text,
  minute         integer,
  source         text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select s.lens_player_id, s.provider_player_id, s.x, s.y, s.xg, s.result,
         s.situation, s.shot_type, coalesce(s.last_action, ''), s.minute, s.source
  from club_shots s
  where s.lens_player_id = any(p_lens_player_ids)
  order by s.xg desc;
$function$;

grant execute on function public.get_shots_by_lens_player_ids(uuid[]) to anon, authenticated, service_role;


-- ─── get_match_xg_totals ────────────────────────────────────────────────────
-- Replaces the landing page's two-step bridge + raw-table read
-- (lib/queries/landing.ts getMatchXgTotals). One row per match that has
-- shots; a match without shots is absent, as before. One source per match by
-- construction of club_shots.
create or replace function public.get_match_xg_totals(p_lens_match_ids uuid[])
returns table (
  lens_match_id uuid,
  home_xg       double precision,
  away_xg       double precision,
  source        text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $function$
  select s.lens_match_id,
         coalesce(sum(s.xg) filter (where s.side = 'h'), 0),
         coalesce(sum(s.xg) filter (where s.side <> 'h' or s.side is null), 0),
         s.source
  from club_shots s
  where s.lens_match_id = any(p_lens_match_ids)
  group by s.lens_match_id, s.source;
$function$;

grant execute on function public.get_match_xg_totals(uuid[]) to anon, authenticated, service_role;


-- ─── Provider values ────────────────────────────────────────────────────────
-- No check constraint limits `provider` on the bridges; these comments are
-- the list. 'bsd' is written by backend/resolver/resolver_bsd.py (plan 7).
comment on column public.match_external_ids.provider is
  'whoscored | understat | fpl | bsd. bsd external_id = BSD event id (raw_bsd_league_matches.bsd_event_id).';
comment on column public.player_external_ids.provider is
  'transfermarkt | whoscored | understat | thesportsdb | fpl | bsd. bsd external_id = bsd_api_id, the id BSD shots carry.';
comment on column public.team_external_ids.provider is
  'transfermarkt | whoscored | understat | thesportsdb | fpl | bsd. bsd external_id = BSD team id.';
