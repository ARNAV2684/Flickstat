-- 0155: give get_goalkeeper_events the match its events came from.
--
-- ─────────────────────────────────────────────────────────────────────────
-- SYMPTOM
--
-- On every goalkeeper profile, the Key Numbers "Last 5 matches" sparkline for
-- Saves, Claims, Sweeper, Punches, Smothers and Pickups drew a flat line at
-- zero, beside a tile that correctly said "Saves 87". Pass Acc. was fine.
--
-- CAUSE
--
-- The sparkline (frontend/lib/utils/player-match-series.ts) assigns each event
-- to a match by (match_date, home_team, away_team) and skips any event missing
-- one of the three. 0088 defined this function returning only
-- x, y, event_type, outcome, minute -- unlike its sibling
-- get_player_defensive_actions, which joins `matches` and returns all three.
-- So every keeper event was skipped.
--
-- The chart still rendered because the appearance list is built from passes
-- and touches, which DO carry match context: a keeper cleared the five-match
-- gate, and then every match counted zero keeper events. The tile totals come
-- from get_player_event_stats, which counts directly, so they were right.
--
-- The frontend type (GoalkeeperEvent) already claimed home_team / away_team /
-- match_date existed, which is why nothing flagged it at compile time.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHAT THIS ADDS
--
-- The five existing columns are unchanged and keep their order. Appended:
--
--   match_id_ws     WhoScored match id, straight off the event row.
--   lens_match_id   Canonical match id.
--   match_date      \
--   home_team        > From `matches`, exactly as get_player_defensive_actions
--   away_team       /  returns them, so the sparkline's match key lines up
--                      with every other event array on the page.
--   home_team_id    lens_team_id of each side.
--   away_team_id
--   team_name       The keeper's own side, WhoScored name, and its
--   team_id         lens_team_id. Lets the page tell home from away by id
--                   (team_id = home_team_id) instead of matching names
--                   across providers.
--
-- The ids are there so later goalkeeper features (per-match drill-downs, a
-- link to the match page, goals conceded beside saves) can join on ids rather
-- than on team-name strings, which have bitten this schema repeatedly
-- (0079, 0112, 0138).
--
-- ─────────────────────────────────────────────────────────────────────────
-- DECISIONS
--
-- LEFT joins, not the inner joins get_player_defensive_actions uses. An event
-- whose match is missing from `matches`, or whose club has no WhoScored
-- alias, still comes back -- with nulls in the new columns -- so the save map
-- and sweeper map, which only need x/y, lose nothing. The sparkline already
-- skips events it cannot key.
--
-- No row multiplication. Every join is on a unique key:
--   match_external_ids  UNIQUE (provider, external_id)
--   matches             PRIMARY KEY (lens_match_id)
--   team_external_ids   UNIQUE (provider, external_id), and for 'whoscored'
--                       external_id holds the team NAME (see 0138).
--
-- DROP, then CREATE. Postgres will not change a function's return columns
-- through CREATE OR REPLACE. The migration runs in one transaction, so there
-- is no moment where the function is missing, and no other database object
-- depends on it. Dropping also drops its grants, so they are re-issued below.
--
-- The scope CTE keeps the MATERIALIZED that 0132 patched into the live body;
-- writing the plain form here would quietly undo that fix.

drop function if exists public.get_goalkeeper_events(uuid, text, integer);

create function public.get_goalkeeper_events(
  p_lens_player_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns table(
  x numeric,
  y numeric,
  event_type text,
  outcome text,
  minute smallint,
  match_id_ws text,
  lens_match_id uuid,
  match_date date,
  home_team text,
  away_team text,
  home_team_id uuid,
  away_team_id uuid,
  team_name text,
  team_id uuid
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
    e.x, e.y, e.event_type, e.outcome, e.minute,
    e.match_id_ws,
    m.lens_match_id,
    m.match_date,
    m.home_team,
    m.away_team,
    tei_h.lens_team_id,
    tei_a.lens_team_id,
    e.team_name_ws,
    tei_gk.lens_team_id
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.provider = 'whoscored'
   AND pei.external_id = e.player_id_ws::TEXT
  CROSS JOIN scope s
  LEFT JOIN match_external_ids mei
    ON mei.external_id = e.match_id_ws
   AND mei.provider = 'whoscored'
  LEFT JOIN matches m
    ON m.lens_match_id = mei.lens_match_id
  LEFT JOIN team_external_ids tei_h
    ON tei_h.external_id = m.home_team
   AND tei_h.provider = 'whoscored'
  LEFT JOIN team_external_ids tei_a
    ON tei_a.external_id = m.away_team
   AND tei_a.provider = 'whoscored'
  LEFT JOIN team_external_ids tei_gk
    ON tei_gk.external_id = e.team_name_ws
   AND tei_gk.provider = 'whoscored'
  WHERE pei.lens_player_id = p_lens_player_id
    AND e.competition_code = s.cc
    AND e.season_start_year = s.yr
    AND e.event_type IN ('Save', 'Claim', 'KeeperSweeper', 'Punch', 'KeeperPickup', 'Smother')
  ORDER BY e.minute;
$function$;

grant execute on function public.get_goalkeeper_events(uuid, text, integer) to anon, authenticated;

-- PostgREST caches function signatures; without this it keeps serving the
-- old five-column shape until its next schema reload.
notify pgrst, 'reload schema';
