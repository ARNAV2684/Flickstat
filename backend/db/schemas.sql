-- ============================================================
-- Lens Data Platform — Reference Schema (Supabase Postgres 17)
-- ============================================================
-- DOCUMENTATION ONLY. Never executed.
--
-- READ THIS BEFORE TRUSTING THE FILE: IT IS PARTIAL.
--
-- The header used to say "keep this in sync if you modify tables". That is a
-- manual instruction, nobody followed it, and the file drifted for months
-- without anything noticing — which is the whole reason this warning replaced
-- it. As of September 2026 the database has 88 tables and this file describes
-- 58. A third of the schema is absent, including whole subsystems, so a table
-- being missing here tells you NOTHING about whether it exists.
--
-- THE SOURCE OF TRUTH IS supabase/migrations/. Every table arrived through a
-- numbered migration. To see what is really there:
--
--   select tablename from pg_tables where schemaname = 'public' order by 1;
--
-- Kept rather than deleted because ~400 of its lines are hand-written
-- explanation the migrations do not repeat.
--
-- KNOWN ABSENT (September 2026), so nobody hunts for them:
--   competitions, seasons, team_competition_seasons, team_analytics_cache
--   pg_actuals, pg_entries, pg_items, pg_match_windows      (prediction game)
--   wc_live_ball, wc_live_events, wc_webhook_events, wc_media_*,
--   wc_raw_bsd_lineups, wc_raw_bsd_squads, wc_team_analytics_cache,
--   wc_trending_media                                       (World Cup live)
--
-- The FANTASY PREMIER LEAGUE block at the end of this file IS current
-- (migrations 0106-0111).
-- ============================================================

-- ─── RAW LAYER (no FK relationships) ────────────────────

CREATE TABLE IF NOT EXISTS raw_transfermarkt_teams (
    club_id_tm   TEXT PRIMARY KEY,
    name_tm      TEXT NOT NULL,
    league_tm    TEXT NOT NULL,
    country_tm   TEXT NOT NULL DEFAULT 'England',
    scraped_at   TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_transfermarkt_players (
    player_id_tm    TEXT PRIMARY KEY,
    name_tm         TEXT NOT NULL,
    dob_tm          DATE,
    age_tm          INT4,
    market_value_tm TEXT,
    position_tm     TEXT,
    club_id_tm      TEXT,
    citizenship_tm  TEXT,
    current_international_tm TEXT,
    height_tm       TEXT,
    scraped_at      TIMESTAMPTZ DEFAULT now()
);


CREATE TABLE IF NOT EXISTS raw_whoscored_events_players (
    whoscored_event_id TEXT PRIMARY KEY,
    match_id_ws     TEXT,
    player_id_ws    TEXT,
    team_name_ws    TEXT,
    minute          INT4,
    second          INT4,
    period          TEXT,
    event_type      TEXT,
    outcome         TEXT,
    x               FLOAT8,
    y               FLOAT8,
    end_x           FLOAT8,
    end_y           FLOAT8,
    is_goal         BOOLEAN DEFAULT false,
    card_type       TEXT,
    is_key_pass     BOOLEAN DEFAULT false,
    is_progressive  BOOLEAN DEFAULT false,
    is_shot_assist  BOOLEAN DEFAULT false,
    scraped_at      TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_whoscored_player_profiles (
  player_id_ws text not null,
  name_ws text not null,
  full_name_ws text null,
  team_name_ws text null,
  shirt_number_ws integer null,
  dob_ws date null,
  age_ws integer null,
  height_ws text null,
  nationality_ws text null,
  positions_ws text null,
  season_stats_ws jsonb null,
  position_stats_ws jsonb null,
  strengths_ws jsonb null,
  weaknesses_ws jsonb null,
  style_of_play_ws jsonb null,
  overall_rating_ws double precision null,
  scraped_at timestamp with time zone not null default now(),
  constraint raw_whoscored_player_profiles_pkey primary key (player_id_ws)
)TABLESPACE pg_default;


CREATE TABLE IF NOT EXISTS whoscored_matches (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    whoscored_match_id    INTEGER UNIQUE NOT NULL,
    competition           TEXT,
    season                TEXT,
    match_date            DATE,
    home_team             TEXT,
    away_team             TEXT
);

CREATE TABLE IF NOT EXISTS raw_understat_shots_players (
    understat_shot_id TEXT PRIMARY KEY,
    match_id_us     TEXT,
    player_id_us    TEXT,
    assisted_by_id_us TEXT,
    minute          INT4,
    x               FLOAT8,
    y               FLOAT8,
    xg              FLOAT8,
    result          TEXT,
    situation       TEXT,
    shot_type       TEXT,
    last_action     TEXT,
    side            TEXT,
    scraped_at      TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_understat_matches (
    match_id_us     TEXT PRIMARY KEY,
    home_team_us    TEXT,
    away_team_us    TEXT,
    home_goals_us   INT4,
    away_goals_us   INT4,
    match_date_us   DATE,
    season_us       TEXT,
    scraped_at      TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_understat_player_profiles (
    player_id_us    TEXT PRIMARY KEY,
    name_us         TEXT NOT NULL,
    team_name_us    TEXT,
    position_us     TEXT,
    games_us        INT4,
    minutes_us      INT4,
    goals_us        INT4,
    assists_us      INT4,
    xa_us           FLOAT8,
    key_passes_us   INT4,
    yellow_cards_us INT4,
    red_cards_us    INT4,
    npg_us          INT4,
    npxg_us         FLOAT8,
    xg_chain_us     FLOAT8,
    xg_buildup_us   FLOAT8,
    scraped_at      TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_thesportsdb_players (
    thesportsdb_id      TEXT PRIMARY KEY,
    name_tsdb           TEXT NOT NULL,
    team_name_tsdb      TEXT,
    nationality_tsdb    TEXT,
    date_born_tsdb      DATE,
    position_tsdb       TEXT,
    original_thumb_url      TEXT,
    original_cutout_url     TEXT,
    original_cartoon_url    TEXT,
    creative_commons_tsdb   TEXT,
    scraped_at              TIMESTAMPTZ DEFAULT now()
);

-- ─── CANONICAL LAYER (FK-linked) ───────────────────────

CREATE TABLE IF NOT EXISTS teams (
    lens_team_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                TEXT NOT NULL,
    normalized_name     TEXT NOT NULL,
    country             TEXT,
    league              TEXT,
    badge_url           TEXT,
    created_at          TIMESTAMPTZ DEFAULT now(),
    updated_at          TIMESTAMPTZ DEFAULT now()
);

-- RLS Policy for teams table
CREATE POLICY anon_read_teams ON teams FOR SELECT TO anon USING (true);

CREATE TABLE IF NOT EXISTS team_external_ids (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_team_id    UUID NOT NULL REFERENCES teams(lens_team_id) ON DELETE CASCADE,
    provider        TEXT NOT NULL,       -- 'transfermarkt', 'whoscored', 'understat'
    external_id     TEXT NOT NULL,
    provider_name   TEXT,
    last_synced     TIMESTAMPTZ DEFAULT now(),
    UNIQUE (provider, external_id)
);

CREATE TABLE IF NOT EXISTS players (
    lens_player_id      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name                TEXT NOT NULL,
    normalized_name     TEXT NOT NULL,
    first_name          TEXT,
    last_name           TEXT,
    date_of_birth       DATE,
    nationality         TEXT,
    position            TEXT,
    height              TEXT,
    current_international TEXT,
    photo_url           TEXT,
    cutout_url          TEXT,
    cartoon_url         TEXT,
    created_at          TIMESTAMPTZ DEFAULT now(),
    updated_at          TIMESTAMPTZ DEFAULT now(),
    deleted_at          TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS player_external_ids (
    id              UUID PRIMARY KEY,
    lens_player_id  UUID NOT NULL REFERENCES players(lens_player_id) ON DELETE CASCADE,
    provider        TEXT NOT NULL,       -- 'transfermarkt', 'whoscored', 'understat', 'thesportsdb'
    external_id     TEXT NOT NULL,
    provider_player_name TEXT,
    provider_team_name   TEXT,
    last_synced     TIMESTAMPTZ DEFAULT now(),
    UNIQUE (provider, external_id)
);

CREATE TABLE IF NOT EXISTS player_aliases (
    id              UUID PRIMARY KEY,
    lens_player_id  UUID NOT NULL REFERENCES players(lens_player_id) ON DELETE CASCADE,
    alias           TEXT NOT NULL,
    source          TEXT
);
-- CANONICAL MATCHES
CREATE TABLE IF NOT EXISTS matches (
    lens_match_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_date        DATE,
    home_team         TEXT,
    away_team         TEXT,
    competition       TEXT,
    season            TEXT,
    home_score        INTEGER,
    away_score        INTEGER,
    created_at        TIMESTAMPTZ DEFAULT now(),
    updated_at        TIMESTAMPTZ DEFAULT now()
);

-- MATCH EXTERNAL IDs (bridges providers to canonical)
CREATE TABLE IF NOT EXISTS match_external_ids (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_match_id     UUID REFERENCES matches(lens_match_id) ON DELETE CASCADE,
    provider          TEXT NOT NULL,    -- 'whoscored' | 'understat'
    external_id       TEXT NOT NULL,
    provider_home     TEXT,             -- home team name as provider calls it
    provider_away     TEXT,             -- away team name as provider calls it
    last_synced       TIMESTAMPTZ DEFAULT now(),
    UNIQUE(provider, external_id)
);

-- ─── INDEXES ───────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_player_external_ids_lens_player_id
    ON player_external_ids(lens_player_id);

CREATE INDEX IF NOT EXISTS idx_player_external_ids_provider_external
    ON player_external_ids(provider, external_id);

CREATE INDEX IF NOT EXISTS idx_player_aliases_lens_player_id
    ON player_aliases(lens_player_id);

CREATE INDEX IF NOT EXISTS idx_players_normalized_name
    ON players(normalized_name);

CREATE INDEX IF NOT EXISTS idx_players_last_name
    ON players(last_name);

CREATE INDEX IF NOT EXISTS idx_whoscored_player_id
    ON raw_whoscored_events_players(player_id_ws);

CREATE INDEX IF NOT EXISTS idx_understat_player_id
    ON raw_understat_shots_players(player_id_us);

CREATE INDEX IF NOT EXISTS idx_understat_profile_name
    ON raw_understat_player_profiles(name_us);

CREATE INDEX IF NOT EXISTS idx_understat_match_date
    ON raw_understat_matches(match_date_us);

CREATE INDEX IF NOT EXISTS idx_thesportsdb_name
    ON raw_thesportsdb_players(name_tsdb);
CREATE INDEX idx_match_external_ids_lens_match ON match_external_ids(lens_match_id);
CREATE INDEX idx_match_external_ids_provider   ON match_external_ids(provider, external_id);
create index IF not exists idx_ws_profiles_name on raw_whoscored_player_profiles using btree (name_ws) TABLESPACE pg_default;

create index IF not exists idx_ws_profiles_team on raw_whoscored_player_profiles using btree (team_name_ws) TABLESPACE pg_default;

CREATE INDEX IF NOT EXISTS idx_team_external_ids_lens_team ON team_external_ids(lens_team_id);
CREATE INDEX IF NOT EXISTS idx_team_external_ids_provider ON team_external_ids(provider, external_id);
CREATE INDEX IF NOT EXISTS idx_teams_normalized_name ON teams(normalized_name);
CREATE INDEX IF NOT EXISTS idx_raw_tm_teams_league ON raw_transfermarkt_teams(league_tm);

-- ============================================================
-- RPCs used by the frontend landing stat cards
-- (DOCUMENTATION MIRROR — actual deploys happen via Supabase migrations)
-- ============================================================

-- get_top_scorers / get_top_creators
-- Signature now includes npg_us, key_passes_us, xg_chain_us, xg_buildup_us,
-- player_id_ws and positions_ws (previously omitted — caused Bruno's card
-- to display key passes = 0 and xG chain = 0).

DROP FUNCTION IF EXISTS public.get_top_scorers(integer);
CREATE OR REPLACE FUNCTION public.get_top_scorers(lim integer DEFAULT 20)
RETURNS TABLE(
  lens_player_id uuid,
  name text,
  normalized_name text,
  "position" text,
  nationality text,
  photo_url text,
  player_id_us text,
  player_id_ws text,
  positions_ws text,
  team_name text,
  badge_url text,
  logo_url text,
  colour_primary text,
  colour_secondary text,
  goals_us integer,
  npg_us integer,
  assists_us integer,
  npxg_us numeric,
  xa_us numeric,
  key_passes_us integer,
  xg_chain_us numeric,
  xg_buildup_us numeric,
  minutes_us integer,
  overall_rating_ws numeric,
  market_value_tm text
)
LANGUAGE sql STABLE AS $function$
  SELECT
    p.lens_player_id, p.name, p.normalized_name, p."position", p.nationality, p.photo_url,
    pei_us.external_id AS player_id_us,
    pei_ws.external_id AS player_id_ws,
    ws.positions_ws,
    t.name AS team_name, t.badge_url, t.logo_url, t.colour_primary, t.colour_secondary,
    us.goals_us::int, us.npg_us::int, us.assists_us::int,
    us.npxg_us::numeric, us.xa_us::numeric,
    us.key_passes_us::int, us.xg_chain_us::numeric, us.xg_buildup_us::numeric,
    us.minutes_us::int, ws.overall_rating_ws::numeric, tm.market_value_tm
  FROM players p
  JOIN player_external_ids pei_us
    ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  JOIN raw_understat_player_profiles us ON us.player_id_us = pei_us.external_id
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_ws
    ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  LEFT JOIN raw_whoscored_player_profiles ws ON ws.player_id_ws = pei_ws.external_id
  LEFT JOIN player_external_ids pei_tm
    ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  WHERE us.goals_us IS NOT NULL
  ORDER BY us.goals_us DESC, us.npxg_us DESC
  LIMIT lim;
$function$;

DROP FUNCTION IF EXISTS public.get_top_creators(integer);
CREATE OR REPLACE FUNCTION public.get_top_creators(lim integer DEFAULT 5)
RETURNS TABLE(
  lens_player_id uuid, name text, normalized_name text, "position" text, nationality text, photo_url text,
  player_id_us text, player_id_ws text, positions_ws text,
  team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text,
  goals_us integer, npg_us integer, assists_us integer, npxg_us numeric, xa_us numeric,
  key_passes_us integer, xg_chain_us numeric, xg_buildup_us numeric,
  minutes_us integer, overall_rating_ws numeric, market_value_tm text
)
LANGUAGE sql STABLE AS $function$
  SELECT
    p.lens_player_id, p.name, p.normalized_name, p."position", p.nationality, p.photo_url,
    pei_us.external_id AS player_id_us, pei_ws.external_id AS player_id_ws, ws.positions_ws,
    t.name AS team_name, t.badge_url, t.logo_url, t.colour_primary, t.colour_secondary,
    us.goals_us::int, us.npg_us::int, us.assists_us::int,
    us.npxg_us::numeric, us.xa_us::numeric,
    us.key_passes_us::int, us.xg_chain_us::numeric, us.xg_buildup_us::numeric,
    us.minutes_us::int, ws.overall_rating_ws::numeric, tm.market_value_tm
  FROM players p
  JOIN player_external_ids pei_us
    ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  JOIN raw_understat_player_profiles us ON us.player_id_us = pei_us.external_id
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_ws
    ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  LEFT JOIN raw_whoscored_player_profiles ws ON ws.player_id_ws = pei_ws.external_id
  LEFT JOIN player_external_ids pei_tm
    ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  WHERE us.xa_us IS NOT NULL
  ORDER BY us.xa_us DESC
  LIMIT lim;
$function$;

-- get_top_dribblers
-- Counts successful TakeOn events from raw_whoscored_events_players,
-- ranked by successful dribbles with a minimum-minutes floor.

DROP FUNCTION IF EXISTS public.get_top_dribblers(integer, integer);
CREATE OR REPLACE FUNCTION public.get_top_dribblers(
  lim integer DEFAULT 5,
  min_minutes integer DEFAULT 900
)
RETURNS TABLE(
  lens_player_id uuid, name text, normalized_name text, "position" text, nationality text, photo_url text,
  player_id_us text, player_id_ws text, positions_ws text,
  team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text,
  goals_us integer, assists_us integer, minutes_us integer,
  overall_rating_ws numeric, market_value_tm text,
  dribbles_successful integer, dribbles_attempted integer, dribbles_success_pct numeric
)
LANGUAGE sql STABLE AS $function$
  WITH dribble_counts AS (
    SELECT
      ev.player_id_ws,
      COUNT(*) FILTER (WHERE ev.outcome = 'Successful')::int AS dribbles_successful,
      COUNT(*)::int AS dribbles_attempted
    FROM raw_whoscored_events_players ev
    WHERE ev.event_type = 'TakeOn'
    GROUP BY ev.player_id_ws
  )
  SELECT
    p.lens_player_id, p.name, p.normalized_name, p."position", p.nationality, p.photo_url,
    pei_us.external_id, pei_ws.external_id, ws.positions_ws,
    t.name, t.badge_url, t.logo_url, t.colour_primary, t.colour_secondary,
    us.goals_us::int, us.assists_us::int, us.minutes_us::int,
    ws.overall_rating_ws::numeric, tm.market_value_tm,
    dc.dribbles_successful, dc.dribbles_attempted,
    CASE WHEN dc.dribbles_attempted > 0
      THEN ROUND((dc.dribbles_successful::numeric / dc.dribbles_attempted::numeric) * 100, 1)
      ELSE 0
    END
  FROM players p
  JOIN player_external_ids pei_ws
    ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  JOIN dribble_counts dc ON dc.player_id_ws = pei_ws.external_id
  LEFT JOIN player_external_ids pei_us
    ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  LEFT JOIN raw_understat_player_profiles us ON us.player_id_us = pei_us.external_id
  LEFT JOIN raw_whoscored_player_profiles ws ON ws.player_id_ws = pei_ws.external_id
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_tm
    ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  WHERE COALESCE(us.minutes_us, 0) >= min_minutes
  ORDER BY dc.dribbles_successful DESC, dc.dribbles_attempted DESC
  LIMIT lim;
$function$;

-- get_top_defensive_workhorses
-- Sum of tackles + interceptions + recoveries + clearances + blocks from WS events,
-- with a minimum-minutes floor. Returns a breakdown for card display.

DROP FUNCTION IF EXISTS public.get_top_defensive_workhorses(integer, integer);
CREATE OR REPLACE FUNCTION public.get_top_defensive_workhorses(
  lim integer DEFAULT 5,
  min_minutes integer DEFAULT 1200
)
RETURNS TABLE(
  lens_player_id uuid, name text, normalized_name text, "position" text, nationality text, photo_url text,
  player_id_us text, player_id_ws text, positions_ws text,
  team_name text, badge_url text, logo_url text, colour_primary text, colour_secondary text,
  goals_us integer, assists_us integer, minutes_us integer,
  overall_rating_ws numeric, market_value_tm text,
  def_actions_total integer, tackles integer, interceptions integer,
  ball_recoveries integer, clearances integer, blocks integer, aerials_won integer
)
LANGUAGE sql STABLE AS $function$
  WITH def_counts AS (
    SELECT
      ev.player_id_ws,
      COUNT(*) FILTER (WHERE ev.event_type = 'Tackle' AND ev.outcome = 'Successful')::int AS tackles,
      COUNT(*) FILTER (WHERE ev.event_type = 'Interception')::int AS interceptions,
      COUNT(*) FILTER (WHERE ev.event_type = 'BallRecovery')::int AS ball_recoveries,
      COUNT(*) FILTER (WHERE ev.event_type = 'Clearance')::int AS clearances,
      COUNT(*) FILTER (WHERE ev.event_type = 'BlockedPass')::int AS blocks,
      COUNT(*) FILTER (WHERE ev.event_type = 'Aerial' AND ev.outcome = 'Successful')::int AS aerials_won
    FROM raw_whoscored_events_players ev
    WHERE ev.event_type IN ('Tackle','Interception','BallRecovery','Clearance','BlockedPass','Aerial')
    GROUP BY ev.player_id_ws
  )
  SELECT
    p.lens_player_id, p.name, p.normalized_name, p."position", p.nationality, p.photo_url,
    pei_us.external_id, pei_ws.external_id, ws.positions_ws,
    t.name, t.badge_url, t.logo_url, t.colour_primary, t.colour_secondary,
    us.goals_us::int, us.assists_us::int, us.minutes_us::int,
    ws.overall_rating_ws::numeric, tm.market_value_tm,
    (dc.tackles + dc.interceptions + dc.ball_recoveries + dc.clearances + dc.blocks)::int,
    dc.tackles, dc.interceptions, dc.ball_recoveries, dc.clearances, dc.blocks, dc.aerials_won
  FROM players p
  JOIN player_external_ids pei_ws
    ON pei_ws.lens_player_id = p.lens_player_id AND pei_ws.provider = 'whoscored'
  JOIN def_counts dc ON dc.player_id_ws = pei_ws.external_id
  LEFT JOIN player_external_ids pei_us
    ON pei_us.lens_player_id = p.lens_player_id AND pei_us.provider = 'understat'
  LEFT JOIN raw_understat_player_profiles us ON us.player_id_us = pei_us.external_id
  LEFT JOIN raw_whoscored_player_profiles ws ON ws.player_id_ws = pei_ws.external_id
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_tm
    ON pei_tm.lens_player_id = p.lens_player_id AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  WHERE COALESCE(us.minutes_us, 0) >= min_minutes
  ORDER BY (dc.tackles + dc.interceptions + dc.ball_recoveries + dc.clearances + dc.blocks) DESC
  LIMIT lim;
$function$;

-- ============================================================
-- Compare-flow RPCs — used by the player-comparison page
-- ============================================================

-- get_player_long_ball_stats
-- Counts a player's long-ball pass attempts + completions for the season.
-- Used by MID / DEF / GK rows in the compare-stats table.
--
-- Long ball = a Pass event whose start->end Pythagorean distance covers
-- 30+ in WhoScored's 0-100 normalized pitch coords (~30 yards on a
-- 100m pitch — the conventional cutoff). We don't filter corners or
-- free-kicks separately; long balls from set pieces still count toward
-- a player's long-passing ability.
--
-- Returns a single row. Zero counts when the player has no WS mapping
-- or no Pass events.

-- SECURITY DEFINER: tables joined here (raw_whoscored_events_players,
-- player_external_ids) are RLS-locked from the anon role at the table
-- level. Running the function as the owner bypasses that so the curated
-- read query works for the public app. Safe because the function is
-- read-only, pure SQL (no dynamic EXECUTE), and the data is public.
-- search_path is pinned so it can't be hijacked by a caller-side
-- shadow function.
DROP FUNCTION IF EXISTS public.get_player_long_ball_stats(uuid);
CREATE OR REPLACE FUNCTION public.get_player_long_ball_stats(
  p_lens_player_id uuid
)
RETURNS TABLE(
  total_long_balls integer,
  successful_long_balls integer
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH pass_events AS (
    SELECT
      ev.outcome,
      SQRT(POWER(ev.end_x - ev.x, 2) + POWER(ev.end_y - ev.y, 2)) AS distance
    FROM raw_whoscored_events_players ev
    JOIN player_external_ids pei
      ON pei.external_id = ev.player_id_ws
      AND pei.provider = 'whoscored'
      AND pei.lens_player_id = p_lens_player_id
    WHERE ev.event_type = 'Pass'
      AND ev.x IS NOT NULL AND ev.y IS NOT NULL
      AND ev.end_x IS NOT NULL AND ev.end_y IS NOT NULL
  )
  SELECT
    COUNT(*) FILTER (WHERE distance >= 30)::int AS total_long_balls,
    COUNT(*) FILTER (WHERE distance >= 30 AND outcome = 'Successful')::int AS successful_long_balls
  FROM pass_events;
$function$;

-- get_goalkeeper_match_stats
-- Match-level GK aggregates: matches played, goals conceded, clean
-- sheets, penalties faced, penalties saved. Used by the GK rows on
-- the compare page.
--
-- Resolution chain (this is the careful join — read the comments):
--
--   1. The GK's whoscored player_id comes from player_external_ids.
--      If the player has no WS mapping we return zeros.
--
--   2. gk_matches: every match the GK appeared in (any event counts —
--      we use DISTINCT on match_id_ws). Each row carries the GK's
--      WS team name (ev.team_name_ws) AND the side they were on
--      ('h' or 'a') derived by string-comparing against
--      raw_whoscored_matches.home_team / away_team. Side is NULL if
--      the WS team string doesn't match either home or away exactly
--      — those matches are excluded from penalty counts but can
--      still contribute matches_played.
--
--   3. match_scores: joins each match to the canonical `matches`
--      table via match_external_ids (provider='whoscored'). Goals
--      conceded for the GK = the OPPOSING side's score (away_score
--      if GK was home, home_score if GK was away). NULL gk_side
--      yields NULL goals_conceded — those matches drop out of
--      goals_conceded / clean_sheets aggregates.
--
--   4. match_penalties: bridges WS match_id -> lens_match_id ->
--      understat match_id, then counts penalty shots in that match
--      that were on the OPPOSING side (us_shots.side <> gk_side).
--      Penalty shots tagged as 'SavedShot' are also tallied as
--      penalties_saved. Matches with no understat link contribute 0.
--
-- Sanity caveats:
--
--   - matches_played counts WS matches the GK appeared in, regardless
--     of whether they played the full 90 (a GK subbed on at minute
--     85 still has events => still counts as a match).
--   - Clean sheets are counted only on matches we successfully
--     resolved goals_conceded for (gk_side known + canonical match
--     score available).
--   - Penalty stats only cover matches that exist in BOTH WhoScored
--     and Understat. WS-only matches don't contribute. ~80% coverage.

-- SECURITY DEFINER + pinned search_path for the same reasons as
-- get_player_long_ball_stats above — read-only, pure SQL, public data,
-- needs to bypass anon RLS on the joined tables.
DROP FUNCTION IF EXISTS public.get_goalkeeper_match_stats(uuid);
CREATE OR REPLACE FUNCTION public.get_goalkeeper_match_stats(
  p_lens_player_id uuid
)
RETURNS TABLE(
  matches_played integer,
  goals_conceded integer,
  clean_sheets integer,
  penalties_faced integer,
  penalties_saved integer
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH gk_matches AS (
    -- One row per (match, side) the GK played in.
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
    LEFT JOIN raw_whoscored_matches wsm
      ON wsm.whoscored_match_id::text = ev.match_id_ws
    WHERE ev.match_id_ws IS NOT NULL
  ),
  match_scores AS (
    -- Goals conceded = opposing side's score on the canonical match row.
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
    -- Penalty shots faced + saved per match. Bridges WS->canonical->US.
    SELECT
      gm.match_id_ws,
      COUNT(*) FILTER (
        WHERE us_shots.situation = 'Penalty'
          AND us_shots.side IS NOT NULL
          AND us_shots.side <> gm.gk_side
      )::int AS penalties_faced,
      COUNT(*) FILTER (
        WHERE us_shots.situation = 'Penalty'
          AND us_shots.side IS NOT NULL
          AND us_shots.side <> gm.gk_side
          AND us_shots.result = 'SavedShot'
      )::int AS penalties_saved
    FROM gk_matches gm
    JOIN match_external_ids mei_ws
      ON mei_ws.external_id = gm.match_id_ws
      AND mei_ws.provider = 'whoscored'
    JOIN match_external_ids mei_us
      ON mei_us.lens_match_id = mei_ws.lens_match_id
      AND mei_us.provider = 'understat'
    LEFT JOIN raw_understat_shots_players us_shots
      ON us_shots.match_id_us = mei_us.external_id
    WHERE gm.gk_side IS NOT NULL
    GROUP BY gm.match_id_ws
  )
  SELECT
    COUNT(DISTINCT ms.match_id_ws)::int                         AS matches_played,
    COALESCE(SUM(ms.goals_conceded), 0)::int                    AS goals_conceded,
    COUNT(*) FILTER (WHERE ms.goals_conceded = 0)::int          AS clean_sheets,
    COALESCE(SUM(mp.penalties_faced), 0)::int                   AS penalties_faced,
    COALESCE(SUM(mp.penalties_saved), 0)::int                   AS penalties_saved
  FROM match_scores ms
  LEFT JOIN match_penalties mp ON mp.match_id_ws = ms.match_id_ws;
$function$;

-- get_compare_candidates
-- Returns every player in a given position bucket (GK / DEF / MID / FWD)
-- with the minimal data the compare-search modal needs to render a row
-- and link to /compare/[slugA]/[slugB]: lens_player_id, name (display),
-- normalized_name (URL slug source), photo_url, raw position string,
-- team name + badge + primary colour, plus minutes / goals for sorting.
--
-- Bucket filter uses the existing normalize_position() helper so we
-- match the same classification the season-scatter RPC uses. Players
-- with no minutes are excluded — they wouldn't make a meaningful
-- compare anyway.
--
-- Sort order: minutes desc, then name asc. The frontend uses this
-- order both for the "top 5 by minutes" empty-state suggestions and
-- for the type-ahead filtered results.

-- SECURITY DEFINER + pinned search_path — needed because the LEFT JOIN
-- to teams + raw_understat_player_profiles is RLS-locked for anon, and
-- the COALESCE(us.minutes_us, 0) > 0 filter would drop every row if
-- the join silently returned null minutes for everyone.
DROP FUNCTION IF EXISTS public.get_compare_candidates(text);
CREATE OR REPLACE FUNCTION public.get_compare_candidates(
  p_position_cat text
)
RETURNS TABLE(
  lens_player_id uuid,
  name text,
  normalized_name text,
  photo_url text,
  position_raw text,
  team_name text,
  badge_url text,
  colour_primary text,
  minutes_us integer,
  goals_us integer
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  SELECT
    p.lens_player_id,
    p.name,
    p.normalized_name,
    p.photo_url,
    p."position" AS position_raw,
    t.name AS team_name,
    t.badge_url,
    t.colour_primary,
    COALESCE(us.minutes_us, 0)::int AS minutes_us,
    COALESCE(us.goals_us, 0)::int  AS goals_us
  FROM players p
  LEFT JOIN teams t ON t.lens_team_id = p.current_team_id
  LEFT JOIN player_external_ids pei_us
    ON pei_us.lens_player_id = p.lens_player_id
    AND pei_us.provider = 'understat'
  LEFT JOIN raw_understat_player_profiles us
    ON us.player_id_us = pei_us.external_id
  WHERE normalize_position(p."position") = p_position_cat
    AND COALESCE(us.minutes_us, 0) > 0
  ORDER BY COALESCE(us.minutes_us, 0) DESC, p.name ASC;
$function$;

-- ============================================================
-- get_player_event_stats
-- ============================================================
-- Aggregates event-derived stats for a single player. Used by the
-- player-profile page (Advanced Stats card) and the compare-flow stat
-- groups. Extended (May 2026) with discipline + on-ball + geometric
-- pass / cross / box-touch metrics.
--
-- Notes on the new fields:
--   - fouls_committed / fouls_won: WhoScored splits each Foul into a
--     symmetric pair of rows (one per side). outcome=Unsuccessful is
--     the fouler, Successful is the fouled. Verified empirically via
--     known frequent foulers (Casemiro 44/33).
--   - Geometric pass metrics: coordinates 0..100 normalised attacking
--     left-to-right. Box = end_x ≥ 83 AND |end_y - 50| ≤ 21. Final
--     third = end_x ≥ 66.67. Crosses = pass from wide channel
--     (y < 21 OR y > 79) ending in the box. No qualifier flag exists
--     in our scrape so cross detection is geometric-only.
--   - poss_in_pen_area: count of attacking-flavoured events with
--     x ≥ 83 AND |y-50| ≤ 21 — proxy for "possessions in opp box".
DROP FUNCTION IF EXISTS public.get_player_event_stats(uuid);
CREATE FUNCTION public.get_player_event_stats(p_lens_player_id uuid)
RETURNS TABLE(
  total_passes bigint,
  successful_passes bigint,
  key_passes_event bigint,
  progressive_passes bigint,
  total_tackles bigint,
  successful_tackles bigint,
  total_aerials bigint,
  successful_aerials bigint,
  clearances bigint,
  interceptions bigint,
  ball_recoveries bigint,
  saves bigint,
  claims bigint,
  keeper_sweeper bigint,
  punches bigint,
  smothers bigint,
  keeper_pickups bigint,
  total_take_ons bigint,
  successful_take_ons bigint,
  total_shots_event bigint,
  yellow_cards bigint,
  straight_red_cards bigint,
  second_yellow_cards bigint,
  fouls_committed bigint,
  fouls_won bigint,
  dispossessions bigint,
  challenges_lost bigint,
  blocked_passes bigint,
  passes_into_box bigint,
  passes_into_final_third bigint,
  crosses_attempted bigint,
  crosses_completed bigint,
  poss_in_pen_area bigint,
  subs_on bigint,
  subs_off bigint
)
LANGUAGE sql STABLE SECURITY DEFINER
AS $function$
  SELECT
    COUNT(*) FILTER (WHERE e.event_type = 'Pass'),
    COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.is_key_pass = true),
    COUNT(*) FILTER (WHERE e.event_type = 'Pass' AND e.is_progressive = true),
    COUNT(*) FILTER (WHERE e.event_type = 'Tackle'),
    COUNT(*) FILTER (WHERE e.event_type = 'Tackle' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Aerial'),
    COUNT(*) FILTER (WHERE e.event_type = 'Aerial' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Clearance'),
    COUNT(*) FILTER (WHERE e.event_type = 'Interception'),
    COUNT(*) FILTER (WHERE e.event_type = 'BallRecovery'),
    COUNT(*) FILTER (WHERE e.event_type = 'Save'),
    COUNT(*) FILTER (WHERE e.event_type = 'Claim'),
    COUNT(*) FILTER (WHERE e.event_type = 'KeeperSweeper'),
    COUNT(*) FILTER (WHERE e.event_type = 'Punch'),
    COUNT(*) FILTER (WHERE e.event_type = 'Smother'),
    COUNT(*) FILTER (WHERE e.event_type = 'KeeperPickup'),
    COUNT(*) FILTER (WHERE e.event_type = 'TakeOn'),
    COUNT(*) FILTER (WHERE e.event_type = 'TakeOn' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type IN ('MissedShots','SavedShot','ShotOnPost','Goal')),
    COUNT(*) FILTER (WHERE e.event_type = 'Card' AND e.card_type = 'Yellow'),
    COUNT(*) FILTER (WHERE e.event_type = 'Card' AND e.card_type = 'Red'),
    COUNT(*) FILTER (WHERE e.event_type = 'Card' AND e.card_type = 'SecondYellow'),
    COUNT(*) FILTER (WHERE e.event_type = 'Foul' AND e.outcome = 'Unsuccessful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Foul' AND e.outcome = 'Successful'),
    COUNT(*) FILTER (WHERE e.event_type = 'Dispossessed'),
    COUNT(*) FILTER (WHERE e.event_type = 'Challenge'),
    COUNT(*) FILTER (WHERE e.event_type = 'BlockedPass'),
    COUNT(*) FILTER (WHERE e.event_type='Pass' AND e.outcome='Successful' AND e.end_x >= 83 AND ABS(e.end_y - 50) <= 21),
    COUNT(*) FILTER (WHERE e.event_type='Pass' AND e.outcome='Successful' AND e.end_x >= 66.67 AND e.x < 66.67),
    COUNT(*) FILTER (WHERE e.event_type='Pass' AND (e.y < 21 OR e.y > 79) AND e.end_x >= 83 AND ABS(e.end_y - 50) <= 21),
    COUNT(*) FILTER (WHERE e.event_type='Pass' AND e.outcome='Successful' AND (e.y < 21 OR e.y > 79) AND e.end_x >= 83 AND ABS(e.end_y - 50) <= 21),
    COUNT(*) FILTER (WHERE e.event_type IN ('Pass','BallTouch','TakeOn','Goal','MissedShots','SavedShot','ShotOnPost') AND e.x >= 83 AND ABS(e.y - 50) <= 21),
    COUNT(*) FILTER (WHERE e.event_type = 'SubstitutionOn'),
    COUNT(*) FILTER (WHERE e.event_type = 'SubstitutionOff')
  FROM raw_whoscored_events_players e
  JOIN player_external_ids pei
    ON pei.external_id = e.player_id_ws
    AND pei.provider = 'whoscored'
  WHERE pei.lens_player_id = p_lens_player_id;
$function$;

-- ============================================================
-- get_player_appearance_stats
-- ============================================================
-- Per-player appearance + clean-sheet aggregates. Used by the player-
-- profile Advanced Stats card for defenders + goalkeepers (clean sheets
-- and goals conceded rows).
--
-- Definitions (FotMob/Opta-aligned):
--   matches_played   = appearance count (lineups + sub-on events).
--   goals_conceded   = sum of opposition's match-level score across
--                      appearances. Uses canonical `matches.home_score`/
--                      `away_score` rather than counting Goal events,
--                      because (a) own goals are attributed to the OG
--                      scorer's team in the events table — would be
--                      filtered out — and (b) stoppage-time goals
--                      (minute > 90) sit outside any sensible on-pitch
--                      window. Match-level score is what FotMob uses.
--   clean_sheets     = appearances where opp_score = 0 AND on-pitch
--                      window ≥ 60 minutes (industry standard).
--
-- Team-name resolution: WhoScored uses inconsistent strings between
-- raw_whoscored_lineups (e.g. "Man Utd") and raw_whoscored_matches
-- (e.g. "Manchester United"). Both spellings are aliased in
-- team_external_ids, so we canonicalise via lens_team_id rather than
-- string-comparing names directly.
CREATE OR REPLACE FUNCTION public.get_player_appearance_stats(
  p_lens_player_id uuid
)
RETURNS TABLE(
  matches_played integer,
  goals_conceded integer,
  clean_sheets integer
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH apps AS (
    SELECT DISTINCT
      l.match_id_ws,
      tei.lens_team_id AS player_team_id,
      l.is_starter,
      CASE WHEN l.is_starter THEN 0
           ELSE (
             SELECT MIN(e.minute)
             FROM raw_whoscored_events_players e
             WHERE e.match_id_ws = l.match_id_ws
               AND e.player_id_ws = l.player_id_ws
               AND e.event_type = 'SubstitutionOn'
           )
      END AS on_min,
      COALESCE(
        (
          SELECT MIN(e.minute)
          FROM raw_whoscored_events_players e
          WHERE e.match_id_ws = l.match_id_ws
            AND e.player_id_ws = l.player_id_ws
            AND e.event_type = 'SubstitutionOff'
        ),
        90
      ) AS off_min
    FROM raw_whoscored_lineups l
    JOIN player_external_ids pei
      ON pei.external_id = l.player_id_ws
      AND pei.provider = 'whoscored'
    JOIN team_external_ids tei
      ON tei.external_id = l.team_name_ws
      AND tei.provider = 'whoscored'
    WHERE pei.lens_player_id = p_lens_player_id
  ),
  per_match AS (
    SELECT
      a.on_min,
      a.off_min,
      CASE
        WHEN tei_h.lens_team_id = a.player_team_id THEN m.away_score
        WHEN tei_a.lens_team_id = a.player_team_id THEN m.home_score
      END AS opp_score
    FROM apps a
    LEFT JOIN raw_whoscored_matches wsm
      ON wsm.whoscored_match_id::text = a.match_id_ws
    LEFT JOIN team_external_ids tei_h
      ON tei_h.external_id = wsm.home_team AND tei_h.provider = 'whoscored'
    LEFT JOIN team_external_ids tei_a
      ON tei_a.external_id = wsm.away_team AND tei_a.provider = 'whoscored'
    LEFT JOIN match_external_ids mei
      ON mei.external_id = a.match_id_ws
      AND mei.provider = 'whoscored'
    LEFT JOIN matches m
      ON m.lens_match_id = mei.lens_match_id
  )
  SELECT
    COUNT(*)::int,
    COALESCE(SUM(opp_score), 0)::int,
    COUNT(*) FILTER (
      WHERE opp_score = 0
        AND (off_min - COALESCE(on_min, 0)) >= 60
    )::int
  FROM per_match;

-- ============================================================
-- UCL 2025/26 — BSD Provider (isolated, season-archival)
-- ============================================================
-- These tables are deliberately NOT linked to the canonical Lens
-- layer (players / teams / matches). UCL data lives only here so
-- it cannot contaminate Premier League aggregations. Frontend
-- reads the raw_bsd_* tables directly via UCL-only RPCs.
--
-- End-of-season cleanup is a single migration:
--   DROP TABLE IF EXISTS raw_bsd_player_stats, raw_bsd_lineups,
--                        raw_bsd_incidents, raw_bsd_shots,
--                        raw_bsd_matches, raw_bsd_players,
--                        raw_bsd_teams;
-- ============================================================

CREATE TABLE IF NOT EXISTS raw_bsd_teams (
    bsd_team_id        INT PRIMARY KEY,
    name               TEXT NOT NULL,
    short_name         TEXT,
    country            TEXT,
    venue_id           INT,
    badge_url          TEXT,
    logo_url           TEXT,
    colour_primary     TEXT,
    colour_secondary   TEXT,
    raw_payload        JSONB,
    scraped_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_bsd_players (
    bsd_player_id   INT PRIMARY KEY,
    bsd_api_id      INT,                  -- backfilled from lineups; nullable
    bsd_team_id     INT,
    name            TEXT NOT NULL,
    short_name      TEXT,
    position        TEXT,                 -- G / D / M / F
    jersey_number   TEXT,                 -- TEXT to absorb int/string skew across endpoints
    date_of_birth   DATE,
    nationality     TEXT,
    height_cm       INT,
    preferred_foot  TEXT,
    photo_url       TEXT,
    cutout_url      TEXT,
    raw_payload     JSONB,
    scraped_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bsd_players_api_id   ON raw_bsd_players(bsd_api_id);
CREATE INDEX IF NOT EXISTS idx_bsd_players_team_id  ON raw_bsd_players(bsd_team_id);
CREATE INDEX IF NOT EXISTS idx_bsd_players_dob_name ON raw_bsd_players(date_of_birth, name);

CREATE TABLE IF NOT EXISTS raw_bsd_matches (
    bsd_event_id              INT PRIMARY KEY,
    bsd_league_id             INT,
    bsd_season_id             INT,
    home_team_id              INT,
    away_team_id              INT,
    home_team                 TEXT,
    away_team                 TEXT,
    home_coach_id             INT,
    away_coach_id             INT,
    referee_id                INT,
    venue_id                  INT,
    event_date                TIMESTAMPTZ,
    status                    TEXT,
    round_number              INT,
    round_name                TEXT,
    group_name                TEXT,
    period                    TEXT,
    current_minute            INT,
    home_score                INT,
    away_score                INT,
    home_score_ht             INT,
    away_score_ht             INT,
    extra_time_score          JSONB,
    penalty_shootout          JSONB,
    is_local_derby            BOOLEAN,
    is_neutral_ground         BOOLEAN,
    travel_distance_km        INT,
    weather                   JSONB,
    pitch_condition           INT,
    attendance                INT,
    live_websocket            BOOLEAN,
    -- Match-level analytics (folded in to keep table count at 7):
    team_stats_home           JSONB,
    team_stats_away           JSONB,
    team_stats_first_half     JSONB,
    team_stats_second_half    JSONB,
    momentum                  JSONB,
    average_positions         JSONB,
    xg_per_minute             JSONB,
    raw_payload               JSONB,
    scraped_at                TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bsd_matches_league ON raw_bsd_matches(bsd_league_id);
CREATE INDEX IF NOT EXISTS idx_bsd_matches_date   ON raw_bsd_matches(event_date);

CREATE TABLE IF NOT EXISTS raw_bsd_shots (
    bsd_shot_id     BIGSERIAL PRIMARY KEY,        -- synthesised; BSD shotmap has no natural PK
    bsd_event_id    INT NOT NULL,
    minute          INT,
    added_time      INT,
    bsd_api_id      INT,                          -- shooter; joins raw_bsd_players.bsd_api_id
    is_home         BOOLEAN,
    xg              NUMERIC,
    xgot            NUMERIC,
    shot_type       TEXT,                         -- save | miss | block | post | goal
    goal_type       TEXT,                         -- regular | penalty (null if not goal)
    situation       TEXT,                         -- corner | assisted | set-piece | regular | fast-break | penalty
    body_part       TEXT,                         -- head | right-foot | left-foot
    pos_x           NUMERIC,
    pos_y           NUMERIC,
    pos_z           NUMERIC,
    gm_x            NUMERIC,
    gm_y            NUMERIC,
    gm_z            NUMERIC,
    gm_label        TEXT,
    block_x         NUMERIC,
    block_y         NUMERIC,
    block_z         NUMERIC,
    raw_payload     JSONB,
    scraped_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_bsd_shots_natural UNIQUE (bsd_event_id, minute, bsd_api_id, pos_x, pos_y)
);
CREATE INDEX IF NOT EXISTS idx_bsd_shots_event  ON raw_bsd_shots(bsd_event_id);
CREATE INDEX IF NOT EXISTS idx_bsd_shots_api_id ON raw_bsd_shots(bsd_api_id);

CREATE TABLE IF NOT EXISTS raw_bsd_incidents (
    bsd_incident_id     BIGSERIAL PRIMARY KEY,
    bsd_event_id        INT NOT NULL,
    type                TEXT NOT NULL,            -- period | substitution | injuryTime | card | varDecision | goal
    minute              INT,
    added_time          INT,
    is_home             BOOLEAN,
    text                TEXT,                     -- "FT", "HT" labels for period rows
    player_id           INT,                      -- BSD PK; cards/goals/VAR
    player_in_id        INT,                      -- subs
    player_out_id       INT,                      -- subs
    card_type           TEXT,                     -- yellow | red | yellowRed
    goal_type           TEXT,                     -- regular | penalty
    assist_player_id    INT,                      -- extracted from sequence[].assist:true at scrape time
    decision            TEXT,                     -- VAR
    confirmed           BOOLEAN,                  -- VAR
    length              INT,                      -- injuryTime
    home_score          INT,
    away_score          INT,
    sequence            JSONB,                    -- preserved for future build-up viz
    raw_payload         JSONB,
    scraped_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_bsd_incidents_natural UNIQUE
      (bsd_event_id, type, minute, player_id, player_in_id, player_out_id)
);
CREATE INDEX IF NOT EXISTS idx_bsd_incidents_event  ON raw_bsd_incidents(bsd_event_id);
CREATE INDEX IF NOT EXISTS idx_bsd_incidents_player ON raw_bsd_incidents(player_id);

CREATE TABLE IF NOT EXISTS raw_bsd_lineups (
    bsd_lineup_id           BIGSERIAL PRIMARY KEY,
    bsd_event_id            INT NOT NULL,
    bsd_team_id             INT NOT NULL,
    is_home                 BOOLEAN,
    bsd_player_id           INT NOT NULL,
    bsd_api_id              INT,
    name                    TEXT,
    position                TEXT,
    jersey_number           TEXT,
    is_starter              BOOLEAN,
    formation               TEXT,                  -- side-level, denormalised onto each row
    rating                  NUMERIC,
    goals                   INT,
    yellow_card             BOOLEAN,
    red_card                BOOLEAN,
    sub_in                  INT,
    sub_out                 INT,
    replaces_player_id      INT,
    replaced_by_player_id   INT,
    raw_payload             JSONB,
    scraped_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_bsd_lineups_natural UNIQUE (bsd_event_id, bsd_player_id)
);
CREATE INDEX IF NOT EXISTS idx_bsd_lineups_event  ON raw_bsd_lineups(bsd_event_id);
CREATE INDEX IF NOT EXISTS idx_bsd_lineups_team   ON raw_bsd_lineups(bsd_team_id);
CREATE INDEX IF NOT EXISTS idx_bsd_lineups_player ON raw_bsd_lineups(bsd_player_id);

CREATE TABLE IF NOT EXISTS raw_bsd_player_stats (
    bsd_player_stat_id  INT PRIMARY KEY,           -- 'id' field from BSD payload — already a stable PK
    bsd_event_id        INT NOT NULL,
    bsd_player_id       INT NOT NULL,
    bsd_team_id         INT NOT NULL,
    minutes_played      INT,
    rating              NUMERIC,
    goals               INT,
    goal_assist         INT,
    expected_goals      NUMERIC,
    expected_assists    NUMERIC,
    total_shots         INT,
    shots_on_target     INT,
    total_pass          INT,
    accurate_pass       INT,
    key_pass            INT,
    total_tackle        INT,
    interception        INT,
    yellow_card         INT,
    red_card            INT,
    saves               INT,
    raw_payload         JSONB,
    scraped_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bsd_player_stats_event  ON raw_bsd_player_stats(bsd_event_id);
CREATE INDEX IF NOT EXISTS idx_bsd_player_stats_player ON raw_bsd_player_stats(bsd_player_id);
CREATE INDEX IF NOT EXISTS idx_bsd_player_stats_team   ON raw_bsd_player_stats(bsd_team_id);

-- RLS — anon read-only, matching the raw_understat_shots_players pattern.
-- Service-role writes from the Python scrapers bypass RLS.
ALTER TABLE raw_bsd_teams        ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_bsd_players      ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_bsd_matches      ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_bsd_shots        ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_bsd_incidents    ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_bsd_lineups      ENABLE ROW LEVEL SECURITY;
ALTER TABLE raw_bsd_player_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY anon_read_bsd_teams        ON raw_bsd_teams        FOR SELECT TO anon USING (true);
CREATE POLICY anon_read_bsd_players      ON raw_bsd_players      FOR SELECT TO anon USING (true);
CREATE POLICY anon_read_bsd_matches      ON raw_bsd_matches      FOR SELECT TO anon USING (true);
CREATE POLICY anon_read_bsd_shots        ON raw_bsd_shots        FOR SELECT TO anon USING (true);
CREATE POLICY anon_read_bsd_incidents    ON raw_bsd_incidents    FOR SELECT TO anon USING (true);
CREATE POLICY anon_read_bsd_lineups      ON raw_bsd_lineups      FOR SELECT TO anon USING (true);
CREATE POLICY anon_read_bsd_player_stats ON raw_bsd_player_stats FOR SELECT TO anon USING (true);

-- ─── UCL constraint hardening ────────────────────────────────
-- BSD's incidents table has many rows with NULL player_id columns
-- (period markers, injury-time announcements, VAR decisions). The
-- default Postgres UNIQUE treats NULLs as distinct, which would let
-- duplicates accumulate on every re-run of the scraper. Same risk
-- exists on shots if a payload ever ships without coords. Both
-- constraints use NULLS NOT DISTINCT so re-runs upsert in place.
ALTER TABLE raw_bsd_incidents DROP CONSTRAINT uq_bsd_incidents_natural;
ALTER TABLE raw_bsd_incidents ADD CONSTRAINT uq_bsd_incidents_natural
  UNIQUE NULLS NOT DISTINCT
  (bsd_event_id, type, minute, player_id, player_in_id, player_out_id);

ALTER TABLE raw_bsd_shots DROP CONSTRAINT uq_bsd_shots_natural;
ALTER TABLE raw_bsd_shots ADD CONSTRAINT uq_bsd_shots_natural
  UNIQUE NULLS NOT DISTINCT
  (bsd_event_id, minute, bsd_api_id, pos_x, pos_y);

-- ─── UCL frontend RPCs ───────────────────────────────────────
-- Two thin reads over the raw_bsd_* layer used by the Next.js app.
-- get_ucl_fixtures() drives the bracket / landing page; get_ucl_match()
-- returns the full per-match payload (lineups, shots, incidents,
-- player stats, team stats) in a single JSONB call. The latter
-- includes a server-side bridge to canonical players so Arsenal
-- entries pick up their existing PL photos via (date_of_birth +
-- last-name token) match.


ALTER TABLE raw_bsd_lineups ADD COLUMN IF NOT EXISTS lineup_index INT;

CREATE OR REPLACE FUNCTION public.get_ucl_fixtures()
RETURNS JSONB
LANGUAGE sql STABLE
AS $func$
  SELECT COALESCE(jsonb_agg(row ORDER BY (row->>'event_date')::timestamptz NULLS LAST), '[]'::jsonb)
  FROM (
    SELECT jsonb_build_object(
      'bsd_event_id',   m.bsd_event_id,
      'event_date',     m.event_date,
      'status',         m.status,
      'round_name',     m.round_name,
      'round_number',   m.round_number,
      'home_team_id',   m.home_team_id,
      'away_team_id',   m.away_team_id,
      'home_team',      m.home_team,
      'away_team',      m.away_team,
      'home_score',     m.home_score,
      'away_score',     m.away_score,
      'home_score_ht',  m.home_score_ht,
      'away_score_ht',  m.away_score_ht,
      'period',         m.period,
      'home_badge_url', COALESCE(th.badge_url,      cth.badge_url),
      'away_badge_url', COALESCE(ta.badge_url,      cta.badge_url),
      'home_colour',    COALESCE(th.colour_primary, cth.colour_primary),
      'away_colour',    COALESCE(ta.colour_primary, cta.colour_primary)
    ) AS row
    FROM raw_bsd_matches m
    LEFT JOIN raw_bsd_teams th ON th.bsd_team_id = m.home_team_id
    LEFT JOIN raw_bsd_teams ta ON ta.bsd_team_id = m.away_team_id
    LEFT JOIN teams cth ON lower(cth.name) = lower(th.name)
    LEFT JOIN teams cta ON lower(cta.name) = lower(ta.name)
  ) t;
$func$;

CREATE OR REPLACE FUNCTION public.get_ucl_match(p_bsd_event_id INT)
RETURNS JSONB
LANGUAGE sql STABLE
AS $func$
WITH bsd_to_lens AS (
  SELECT DISTINCT ON (bp.bsd_player_id)
    bp.bsd_player_id, p.lens_player_id,
    p.photo_url AS canon_photo_url, p.cutout_url AS canon_cutout_url
  FROM raw_bsd_players bp
  JOIN players p
    ON p.deleted_at IS NULL
   AND p.date_of_birth = bp.date_of_birth
   AND (
        -- Last-word match: handles "M. Ødegaard" vs "Martin Ødegaard"
        lower(regexp_replace(p.name,  '.* ', '')) = lower(regexp_replace(bp.name, '.* ', ''))
        -- First-word match: handles canonical mononyms like "Gabriel"
        -- vs BSD "Gabriel Magalhães"
        OR lower(split_part(p.name,  ' ', 1)) = lower(split_part(bp.name, ' ', 1))
       )
  ORDER BY bp.bsd_player_id, p.created_at
),
team_with_canon AS (
  SELECT t.bsd_team_id, t.name, t.short_name, t.country,
    COALESCE(t.badge_url, ct.badge_url) AS badge_url,
    COALESCE(t.logo_url, ct.logo_url) AS logo_url,
    COALESCE(t.colour_primary, ct.colour_primary) AS colour_primary,
    COALESCE(t.colour_secondary, ct.colour_secondary) AS colour_secondary
  FROM raw_bsd_teams t LEFT JOIN teams ct ON lower(ct.name) = lower(t.name)
)
SELECT jsonb_build_object(
  'match', (SELECT to_jsonb(m) FROM raw_bsd_matches m WHERE m.bsd_event_id = p_bsd_event_id),
  'home_team', (SELECT to_jsonb(t) FROM team_with_canon t JOIN raw_bsd_matches m ON m.home_team_id = t.bsd_team_id WHERE m.bsd_event_id = p_bsd_event_id),
  'away_team', (SELECT to_jsonb(t) FROM team_with_canon t JOIN raw_bsd_matches m ON m.away_team_id = t.bsd_team_id WHERE m.bsd_event_id = p_bsd_event_id),
  'lineups', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'bsd_lineup_id', l.bsd_lineup_id, 'bsd_team_id', l.bsd_team_id,
                'is_home', l.is_home, 'bsd_player_id', l.bsd_player_id, 'bsd_api_id', l.bsd_api_id,
                'name', l.name, 'position', l.position, 'jersey_number', l.jersey_number,
                'is_starter', l.is_starter, 'formation', l.formation,
                'lineup_index', l.lineup_index,
                'rating', l.rating, 'goals', l.goals,
                'yellow_card', l.yellow_card, 'red_card', l.red_card,
                'sub_in', l.sub_in, 'sub_out', l.sub_out,
                'replaces_player_id', l.replaces_player_id, 'replaced_by_player_id', l.replaced_by_player_id,
                'photo_url',  COALESCE(b2l.canon_photo_url,  bp.photo_url),
                'cutout_url', COALESCE(b2l.canon_cutout_url, bp.cutout_url),
                'lens_player_id', b2l.lens_player_id
              ) ORDER BY l.is_home DESC, l.is_starter DESC,
                         l.lineup_index NULLS LAST, l.sub_in NULLS LAST, l.bsd_player_id), '[]'::jsonb)
              FROM raw_bsd_lineups l
              LEFT JOIN raw_bsd_players bp ON bp.bsd_player_id = l.bsd_player_id
              LEFT JOIN bsd_to_lens b2l ON b2l.bsd_player_id = l.bsd_player_id
              WHERE l.bsd_event_id = p_bsd_event_id),
  'shots', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
              'bsd_shot_id', s.bsd_shot_id, 'minute', s.minute, 'added_time', s.added_time,
              'bsd_api_id', s.bsd_api_id, 'is_home', s.is_home,
              'xg', s.xg, 'xgot', s.xgot, 'shot_type', s.shot_type, 'goal_type', s.goal_type,
              'situation', s.situation, 'body_part', s.body_part,
              'pos_x', s.pos_x, 'pos_y', s.pos_y, 'gm_x', s.gm_x, 'gm_y', s.gm_y, 'gm_z', s.gm_z,
              'gm_label', s.gm_label, 'block_x', s.block_x, 'block_y', s.block_y,
              'player_name', bp.name
            ) ORDER BY s.minute, s.added_time NULLS FIRST), '[]'::jsonb)
            FROM raw_bsd_shots s LEFT JOIN raw_bsd_players bp ON bp.bsd_api_id = s.bsd_api_id
            WHERE s.bsd_event_id = p_bsd_event_id),
  'incidents', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                  'bsd_incident_id', i.bsd_incident_id, 'type', i.type,
                  'minute', i.minute, 'added_time', i.added_time, 'is_home', i.is_home, 'text', i.text,
                  'player_id', i.player_id, 'player_in_id', i.player_in_id, 'player_out_id', i.player_out_id,
                  'card_type', i.card_type, 'goal_type', i.goal_type,
                  'assist_player_id', i.assist_player_id,
                  'decision', i.decision, 'confirmed', i.confirmed, 'length', i.length,
                  'home_score', i.home_score, 'away_score', i.away_score,
                  'player_name',        COALESCE(bp_main.name,   i.raw_payload->>'player'),
                  'player_in_name',     COALESCE(bp_in.name,     i.raw_payload->>'player_in'),
                  'player_out_name',    COALESCE(bp_out.name,    i.raw_payload->>'player_out'),
                  'assist_player_name', COALESCE(bp_assist.name, i.raw_payload->>'assist')
                ) ORDER BY i.minute NULLS FIRST, i.added_time NULLS FIRST, i.bsd_incident_id), '[]'::jsonb)
                FROM raw_bsd_incidents i
                LEFT JOIN raw_bsd_players bp_main   ON bp_main.bsd_player_id   = i.player_id
                LEFT JOIN raw_bsd_players bp_in     ON bp_in.bsd_player_id     = i.player_in_id
                LEFT JOIN raw_bsd_players bp_out    ON bp_out.bsd_player_id    = i.player_out_id
                LEFT JOIN raw_bsd_players bp_assist ON bp_assist.bsd_player_id = i.assist_player_id
                WHERE i.bsd_event_id = p_bsd_event_id),
  'player_stats', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                     'bsd_player_stat_id', ps.bsd_player_stat_id,
                     'bsd_player_id', ps.bsd_player_id, 'bsd_team_id', ps.bsd_team_id,
                     'minutes_played', ps.minutes_played, 'rating', ps.rating,
                     'goals', ps.goals, 'goal_assist', ps.goal_assist,
                     'expected_goals', ps.expected_goals, 'expected_assists', ps.expected_assists,
                     'total_shots', ps.total_shots, 'shots_on_target', ps.shots_on_target,
                     'total_pass', ps.total_pass, 'accurate_pass', ps.accurate_pass, 'key_pass', ps.key_pass,
                     'total_tackle', ps.total_tackle, 'interception', ps.interception,
                     'yellow_card', ps.yellow_card, 'red_card', ps.red_card, 'saves', ps.saves,
                     'name', bp.name, 'short_name', bp.short_name,
                     'position', bp.position, 'jersey_number', bp.jersey_number,
                     'photo_url',  COALESCE(b2l.canon_photo_url,  bp.photo_url),
                     'cutout_url', COALESCE(b2l.canon_cutout_url, bp.cutout_url),
                     'lens_player_id', b2l.lens_player_id
                   ) ORDER BY ps.bsd_team_id, ps.minutes_played DESC), '[]'::jsonb)
                   FROM raw_bsd_player_stats ps
                   LEFT JOIN raw_bsd_players bp  ON bp.bsd_player_id  = ps.bsd_player_id
                   LEFT JOIN bsd_to_lens     b2l ON b2l.bsd_player_id = ps.bsd_player_id
                   WHERE ps.bsd_event_id = p_bsd_event_id)
);
$func$;

-- ============================================================
-- TRENDING MEDIA — Social/video content (YouTube v1)
-- ============================================================
-- Stores third-party media (currently YouTube videos) attributed to
-- teams, players, and matches. Powers:
--   - Team page "Media" tab        (join via media_teams)
--   - Match page highlight card    (direct match_id FK)
--   - Home page trending rail      (ordered by published_at desc)
--
-- Many-to-many on team/player attribution because a match highlight is
-- about both clubs, and compilation videos can span N teams/players.
-- match_id stays as a column on trending_media — a video maps to at
-- most one match (or none, for interviews / behind-the-scenes).
-- ============================================================

CREATE TABLE IF NOT EXISTS trending_media (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    youtube_id          TEXT NOT NULL UNIQUE,
    title               TEXT NOT NULL,
    description         TEXT,
    thumbnail_url       TEXT NOT NULL,
    published_at        TIMESTAMPTZ NOT NULL,
    duration_seconds    INTEGER NOT NULL,
    view_count          BIGINT DEFAULT 0,
    -- FK to media_channels(channel_id) added later in this file via
    -- ALTER TABLE — declared after media_channels exists to avoid a
    -- forward reference. See "trending_media_channel_id_fkey" below.
    channel_id          TEXT NOT NULL,
    category            TEXT NOT NULL DEFAULT 'other'
                          CHECK (category IN ('highlights','interview','shorts','behind_the_scenes','other')),
    aspect              TEXT NOT NULL DEFAULT '16:9'
                          CHECK (aspect IN ('16:9','9:16')),
    match_id            UUID REFERENCES matches(lens_match_id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ DEFAULT now(),
    updated_at          TIMESTAMPTZ DEFAULT now()
);

-- Junction: a video can be attributed to multiple teams (highlights = 2)
CREATE TABLE IF NOT EXISTS media_teams (
    media_id        UUID NOT NULL REFERENCES trending_media(id) ON DELETE CASCADE,
    lens_team_id    UUID NOT NULL REFERENCES teams(lens_team_id) ON DELETE CASCADE,
    PRIMARY KEY (media_id, lens_team_id)
);

-- Junction: provisioned for player attribution (interviews etc).
-- Ingestion will populate this when titles can be confidently parsed.
CREATE TABLE IF NOT EXISTS media_players (
    media_id        UUID NOT NULL REFERENCES trending_media(id) ON DELETE CASCADE,
    lens_player_id  UUID NOT NULL REFERENCES players(lens_player_id) ON DELETE CASCADE,
    PRIMARY KEY (media_id, lens_player_id)
);

-- YouTube channel whitelist. Edit rows here to add/remove ingestion sources
-- without redeploying the edge function.
--   kind = 'team_official'        → all uploads attributed to lens_team_id
--   kind = 'league_official'      → parse title for home/away teams, attribute both
--   kind = 'competition_official' → same as league_official (UCL/UEL)
CREATE TABLE IF NOT EXISTS media_channels (
    channel_id      TEXT PRIMARY KEY,
    display_name    TEXT NOT NULL,
    kind            TEXT NOT NULL
                      CHECK (kind IN ('team_official','league_official','competition_official')),
    lens_team_id    UUID REFERENCES teams(lens_team_id) ON DELETE SET NULL,
    is_active       BOOLEAN NOT NULL DEFAULT true,
    created_at      TIMESTAMPTZ DEFAULT now()
);

-- Ingestion debug log. One row per processed video. Lets us eyeball
-- attribution failures without spelunking through Supabase function logs.
-- FK from trending_media → media_channels. Required by PostgREST's
-- embedded-select inference (the home rail joins
-- `select=*,media_channels(...)` and errors without this).
-- ON DELETE RESTRICT — pause channels via is_active=false instead of
-- deleting them, so videos retain their channel_id reference.
ALTER TABLE trending_media
  ADD CONSTRAINT trending_media_channel_id_fkey
  FOREIGN KEY (channel_id) REFERENCES media_channels(channel_id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS media_ingest_log (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    youtube_id      TEXT NOT NULL,
    channel_id      TEXT,
    title           TEXT,
    outcome         TEXT NOT NULL
                      CHECK (outcome IN ('upserted','skipped_match_ambiguous','skipped_no_team','skipped_unparseable','error')),
    reason          TEXT,
    ingested_at     TIMESTAMPTZ DEFAULT now()
);

-- ─── INDEXES ──────────────────────────────────────────────

-- Team Media tab query: WHERE lens_team_id = $1 then JOIN trending_media ORDER BY published_at
CREATE INDEX IF NOT EXISTS idx_media_teams_lens_team_id
    ON media_teams(lens_team_id);

-- Player attribution lookup (future)
CREATE INDEX IF NOT EXISTS idx_media_players_lens_player_id
    ON media_players(lens_player_id);

-- Home rail ordering
CREATE INDEX IF NOT EXISTS idx_trending_media_published_at
    ON trending_media(published_at DESC);

-- Match page highlight lookup (only ~1/3 of videos have match_id)
CREATE INDEX IF NOT EXISTS idx_trending_media_match_id
    ON trending_media(match_id)
    WHERE match_id IS NOT NULL;

-- Filter chips on Media tab
CREATE INDEX IF NOT EXISTS idx_trending_media_category
    ON trending_media(category);

-- ─── RLS ──────────────────────────────────────────────────

ALTER TABLE trending_media   ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_teams      ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_players    ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_channels   ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_ingest_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY anon_read_trending_media ON trending_media FOR SELECT TO anon USING (true);
CREATE POLICY anon_read_media_teams    ON media_teams    FOR SELECT TO anon USING (true);
CREATE POLICY anon_read_media_players  ON media_players  FOR SELECT TO anon USING (true);
-- media_channels also anon-readable: the home rail join goes
-- trending_media → media_channels → teams to fetch the channel team's
-- badge_url for cross-team attribution. Channel handles + team mappings
-- are public info (no secrets here). Writes still require service_role.
CREATE POLICY anon_read_media_channels ON media_channels FOR SELECT TO anon USING (true);
-- media_ingest_log stays closed — internal debug log only.
-- Ingestion runs as service_role which bypasses RLS regardless.

-- ============================================================
-- get_scraped_match_ids — used by the WhoScored events scraper
-- to skip already-processed matches.
-- ============================================================
-- IMPORTANT: must filter event_type IS NOT NULL.
--
-- Why: the events scraper sometimes inserts NULL stub rows when a match
-- returns no events (e.g. a postponed/cancelled fixture scraped on its
-- original scheduled date). Without this filter, the RPC treats those
-- stub rows as "scraped" and the match never gets re-fetched after
-- it's actually played.
--
-- Concrete repro: Manchester City vs Crystal Palace (whoscored_match_id
-- 1903466) was originally scheduled 2026-03-21, postponed, then played
-- 2026-05-13. The 3 NULL stub rows from 2026-03-22 made the scraper
-- skip the match permanently until the RPC was patched on 2026-05-14.
--
-- Two related backend bugs to fix in Python (still open):
--   - scrapers/whoscored_events.py — don't insert NULL stub rows when
--     a match returns zero events
--   - resolver/match_resolver.py — when a match's raw date/score
--     updates after a postponement, propagate the change to the
--     canonical matches row instead of skip-if-exists
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_scraped_match_ids()
RETURNS TABLE(match_id_ws text)
LANGUAGE sql STABLE SECURITY DEFINER
AS $function$
  SELECT DISTINCT match_id_ws
  FROM raw_whoscored_events_players
  WHERE event_type IS NOT NULL;
$function$;

-- ============================================================
-- ingest-trending-media cron schedule (pg_cron + pg_net)
-- ============================================================
-- Fires once daily at 06:00 UTC. Fan-out strategy: one async
-- net.http_post per active media_channels row, all enqueued in
-- a single tick. Avoids the ~150s edge-function timeout that a
-- single all-channels invocation would hit (20 channels × ~30s
-- = ~10 min, well over the limit).
--
-- Time choice: 06:00 UTC = 11:30 IST / 07:00 BST. After UK
-- weekend matches finish (~22:00 UTC) and channels upload their
-- recaps (typically +4-12h), before Flickstat morning traffic.
--
-- Auth: the function rejects the anon key (it writes with the service
-- role and spends YouTube quota). The job sends the dedicated ingest
-- secret in `x-ingest-secret`, read from Supabase Vault at run time so
-- the value never sits in cron.job. One-time setup (owner, SQL editor):
--   1. Edge Functions > Secrets: set INGEST_SECRET to a long random value.
--   2. select vault.create_secret('<same value>', 'ingest_secret');
--   3. Re-run the cron.schedule() below (it replaces the old job).
-- The Authorization header still carries the anon key only because the
-- platform's verify_jwt gate (if enabled) needs a valid JWT; it grants
-- nothing on its own.
--
-- Inspect / debug:
--   SELECT * FROM cron.job WHERE jobname = 'ingest-trending-media-daily';
--   SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 20;
--   SELECT status_code, COUNT(*) FROM net._http_response
--   WHERE created >= NOW() - INTERVAL '24 hours' GROUP BY status_code;
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- The actual schedule is registered via cron.schedule() and stored in
-- cron.job. Documented here for reference — re-running this select is
-- safe (cron.schedule unschedules+reschedules an existing jobname).
--
-- SELECT cron.schedule(
--   'ingest-trending-media-daily',
--   '0 6 * * *',
--   $cron$
--   DO $body$
--   DECLARE ch record; v_secret text;
--   BEGIN
--     SELECT decrypted_secret INTO v_secret
--       FROM vault.decrypted_secrets WHERE name = 'ingest_secret';
--     FOR ch IN SELECT channel_id FROM public.media_channels WHERE is_active LOOP
--       PERFORM net.http_post(
--         url := 'https://oesmqklbdslpxfhsuwcv.supabase.co/functions/v1/ingest-trending-media?channel=' || ch.channel_id,
--         headers := jsonb_build_object(
--           'Content-Type', 'application/json',
--           'Authorization', 'Bearer <NEXT_PUBLIC_SUPABASE_ANON_KEY>',
--           'x-ingest-secret', v_secret
--         ),
--         body := '{}'::jsonb,
--         timeout_milliseconds := 120000
--       );
--     END LOOP;
--   END;
--   $body$;
--   $cron$
-- );

-- ============================================================
-- get_team_position_history
--
-- Returns one row per completed league match for the focal team,
-- ordered chronologically. Each row carries cumulative season totals
-- (points, GD, wins/draws/losses) AND the team's league position
-- as it stood immediately after that match.
--
-- "Gameweek" here is the Nth chronological league match for the
-- focal team (the canonical matches table has no round column).
-- League position is computed by ranking all 20 teams' cumulative
-- stats as of the focal match's date, using the standard tiebreak:
-- points DESC, goal difference DESC, goals for DESC.
--
-- Name resolution: matches.home_team/away_team are short provider
-- strings ("West Ham", "Leeds") while teams.name is the canonical
-- form ("West Ham United", "Leeds United"). To bridge these, we
-- build a team_aliases CTE from team_external_ids.provider_name +
-- teams.name (same approach as get_team_by_slug), then resolve every
-- match row to a lens_team_id UUID at the source. Everything
-- downstream keys off the UUID, so opponent badges always resolve.
--
-- SECURITY DEFINER + locked search_path: required because the
-- canonical `matches` and `teams` tables have RLS enabled and there
-- are no anon/authenticated SELECT policies. Same convention every
-- other public-facing RPC in this codebase uses.
--
-- Used by: frontend/components/team/season-trajectory.tsx
-- ============================================================

DROP FUNCTION IF EXISTS public.get_team_position_history(uuid, text);

CREATE OR REPLACE FUNCTION public.get_team_position_history(
  p_lens_team_id uuid,
  p_season       text DEFAULT '2025'
)
RETURNS TABLE(
  gameweek        integer,
  match_date      date,
  lens_match_id   uuid,
  match_slug      text,
  opponent        text,
  opponent_slug   text,
  opponent_badge  text,
  is_home         boolean,
  goals_for       integer,
  goals_against   integer,
  result          text,
  points          integer,
  won             integer,
  drawn           integer,
  lost            integer,
  gd              integer,
  "position"      integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH team_aliases AS (
    -- Every known name variant for each team: canonical name +
    -- provider names from team_external_ids. Used to bridge the
    -- short strings in matches.home_team/away_team to lens_team_id.
    SELECT DISTINCT
      t.lens_team_id,
      t.name            AS canonical_name,
      t.normalized_name AS normalized_name,
      t.badge_url       AS badge_url,
      variant
    FROM teams t
    CROSS JOIN LATERAL (
      SELECT UNNEST(
        ARRAY[t.name] || COALESCE(
          (SELECT ARRAY_AGG(DISTINCT te.provider_name)
             FROM team_external_ids te
            WHERE te.lens_team_id = t.lens_team_id
              AND te.provider_name IS NOT NULL),
          ARRAY[]::text[]
        )
      ) AS variant
    ) v
  ),
  per_team_match AS (
    -- One row per team-side of every completed Premier League match,
    -- with both sides resolved to lens_team_id via team_aliases.
    SELECT
      m.match_date,
      m.lens_match_id,
      m.home_team        AS home_team_raw,
      m.away_team        AS away_team_raw,
      ht.lens_team_id    AS team_id,
      m.away_team        AS opponent_name,
      at.normalized_name AS opponent_norm,
      at.badge_url       AS opponent_badge,
      true               AS is_home,
      m.home_score       AS gf,
      m.away_score       AS ga,
      CASE
        WHEN m.home_score > m.away_score THEN 3
        WHEN m.home_score = m.away_score THEN 1
        ELSE 0
      END AS pts,
      CASE
        WHEN m.home_score > m.away_score THEN 'W'
        WHEN m.home_score = m.away_score THEN 'D'
        ELSE 'L'
      END AS result
    FROM matches m
    JOIN team_aliases ht ON ht.variant = m.home_team
    JOIN team_aliases at ON at.variant = m.away_team
    WHERE m.competition = 'Premier League'
      AND (p_season IS NULL OR m.season = p_season OR (p_season = '2025/26' AND m.season = '2025'))
      AND m.home_score IS NOT NULL
      AND m.away_score IS NOT NULL
    UNION ALL
    SELECT
      m.match_date,
      m.lens_match_id,
      m.home_team,
      m.away_team,
      at.lens_team_id,
      m.home_team,
      ht.normalized_name,
      ht.badge_url,
      false,
      m.away_score,
      m.home_score,
      CASE
        WHEN m.away_score > m.home_score THEN 3
        WHEN m.away_score = m.home_score THEN 1
        ELSE 0
      END,
      CASE
        WHEN m.away_score > m.home_score THEN 'W'
        WHEN m.away_score = m.home_score THEN 'D'
        ELSE 'L'
      END
    FROM matches m
    JOIN team_aliases ht ON ht.variant = m.home_team
    JOIN team_aliases at ON at.variant = m.away_team
    WHERE m.competition = 'Premier League'
      AND (p_season IS NULL OR m.season = p_season OR (p_season = '2025/26' AND m.season = '2025'))
      AND m.home_score IS NOT NULL
      AND m.away_score IS NOT NULL
  ),
  cum AS (
    -- Cumulative season stats for every team after each of their matches.
    SELECT
      ptm.*,
      ROW_NUMBER() OVER w AS gameweek,
      SUM(ptm.pts) OVER w AS cum_points,
      SUM(ptm.gf)  OVER w AS cum_gf,
      SUM(ptm.ga)  OVER w AS cum_ga,
      SUM(CASE WHEN ptm.result = 'W' THEN 1 ELSE 0 END) OVER w AS cum_w,
      SUM(CASE WHEN ptm.result = 'D' THEN 1 ELSE 0 END) OVER w AS cum_d,
      SUM(CASE WHEN ptm.result = 'L' THEN 1 ELSE 0 END) OVER w AS cum_l
    FROM per_team_match ptm
    WINDOW w AS (
      PARTITION BY ptm.team_id
      ORDER BY ptm.match_date, ptm.lens_match_id
      ROWS UNBOUNDED PRECEDING
    )
  )
  SELECT
    fm.gameweek::int                                AS gameweek,
    fm.match_date                                   AS match_date,
    fm.lens_match_id                                AS lens_match_id,
    -- Match URL slug mirrors the JS pattern in components/team/match-list.tsx
    -- and components/cards/match-result.tsx: `${home}-vs-${away}-${date}`
    -- with each team lowercased + whitespace collapsed to hyphens.
    (
      LOWER(REGEXP_REPLACE(fm.home_team_raw, '\s+', '-', 'g'))
      || '-vs-' ||
      LOWER(REGEXP_REPLACE(fm.away_team_raw, '\s+', '-', 'g'))
      || '-' || fm.match_date::text
    )                                               AS match_slug,
    fm.opponent_name                                AS opponent,
    -- Team URL slug = normalized_name with spaces → hyphens (CONVENTIONS.md).
    REPLACE(fm.opponent_norm, ' ', '-')             AS opponent_slug,
    fm.opponent_badge                               AS opponent_badge,
    fm.is_home                                      AS is_home,
    fm.gf::int                                      AS goals_for,
    fm.ga::int                                      AS goals_against,
    fm.result                                       AS result,
    fm.cum_points::int                              AS points,
    fm.cum_w::int                                   AS won,
    fm.cum_d::int                                   AS drawn,
    fm.cum_l::int                                   AS lost,
    (fm.cum_gf - fm.cum_ga)::int                    AS gd,
    -- League position after this match = 1 + (teams strictly ahead on points/GD/GF).
    -- For every OTHER team, take their most recent cumulative row on or before fm.match_date.
    (
      SELECT 1 + COUNT(*)
      FROM (
        SELECT DISTINCT ON (c2.team_id)
          c2.cum_points,
          c2.cum_gf - c2.cum_ga AS cum_gd,
          c2.cum_gf
        FROM cum c2
        WHERE c2.team_id <> fm.team_id
          AND c2.match_date <= fm.match_date
        ORDER BY c2.team_id, c2.match_date DESC, c2.lens_match_id DESC
      ) others
      WHERE (others.cum_points, others.cum_gd, others.cum_gf)
          > (fm.cum_points,    fm.cum_gf - fm.cum_ga, fm.cum_gf)
    )::int                                           AS "position"
  FROM cum fm
  WHERE fm.team_id = p_lens_team_id
  ORDER BY fm.gameweek;
$function$;

GRANT EXECUTE ON FUNCTION public.get_team_position_history(uuid, text) TO anon, authenticated;

-- ============================================================
-- WORLD CUP 2026 — isolated `wc_`-prefixed flow (TABLES ONLY)
-- ============================================================
-- A COMPLETELY SEPARATE flow from the EPL/UCL data above. Nothing
-- here links to the canonical Lens layer (players/teams/matches) or
-- to raw_bsd_* (UCL). Same architectural patterns, replicated:
--   - thin canonical identity + bridges + aliases (mirrors EPL)
--   - fat raw layer, scrapers write raw only (mirrors EPL)
--   - JSONB for rich/live blobs (mirrors UCL raw_bsd_matches)
-- Design decisions (see plan file jazzy-kahan.md):
--   D1 Hybrid providers: WhoScored events (pass maps/heatmaps) +
--      BSD shots/player_stats/live/odds. Understat dropped for WC.
--   D2 Standings PERSISTED in wc_group_standings (not computed).
--   D3 Squad FOLDED into wc_players (lens_wc_team_id + shirt_number),
--      no junction — a player is in exactly one 2026 squad.
--   D4 RLS enabled at creation; anon read-only, service-role writes.
-- RPCs + Python pipeline/resolver are DEFERRED (not built yet).
-- Applied via migration: wc_world_cup_schema_tables_only.
-- 24 tables + enum wc_finish_enum.
-- ============================================================

CREATE TYPE wc_finish_enum AS ENUM (
  'Winner','Runner-up','Third','Fourth',
  'Semi-final','Quarter-final','Round of 16',
  'Round of 32','Group stage'
);

-- ─── CANONICAL: STRUCTURE ───────────────────────────────
CREATE TABLE IF NOT EXISTS wc_groups (
    wc_group_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_label   TEXT NOT NULL UNIQUE,           -- 'A'..'L'
    created_at    TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wc_teams (             -- NATIONAL teams (countries)
    lens_wc_team_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    country_name      TEXT NOT NULL,
    normalized_name   TEXT NOT NULL,
    fifa_code         TEXT,                        -- "ARG","FRA"
    badge_url         TEXT,
    logo_url          TEXT,
    colour_primary    TEXT,
    colour_secondary  TEXT,
    wc_group_id       UUID REFERENCES wc_groups(wc_group_id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ DEFAULT now(),
    updated_at        TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wc_players (           -- every 2026 squad player (folded squad)
    lens_wc_player_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name          TEXT NOT NULL,
    normalized_name    TEXT NOT NULL,
    first_name         TEXT,
    last_name          TEXT,
    position           TEXT,
    date_of_birth      DATE,
    nationality        TEXT,
    photo_url          TEXT,
    cutout_url         TEXT,
    market_value_eur   BIGINT,
    club_team          TEXT,
    international_caps  INT,                              -- TM senior nat-team career summary (NULL=unknown, 0=known-zero)
    international_goals INT,                              -- TM senior nat-team career summary (migration wc_players_add_international_caps_goals)
    lens_wc_team_id    UUID REFERENCES wc_teams(lens_wc_team_id) ON DELETE SET NULL,
    shirt_number       INT,
    is_legend          BOOLEAN NOT NULL DEFAULT false,  -- ~30-40 curated legends w/ history section
    created_at         TIMESTAMPTZ DEFAULT now(),
    updated_at         TIMESTAMPTZ DEFAULT now(),
    deleted_at         TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS wc_matches (
    lens_wc_match_id    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_no            INT UNIQUE,      -- canonical FIFA match number 1-104 (fixtures idempotency key)
    stage               TEXT NOT NULL,   -- group|round_32|round_16|quarter|semi|third_place|final
    wc_group_id         UUID REFERENCES wc_groups(wc_group_id) ON DELETE SET NULL,
    home_team_id        UUID REFERENCES wc_teams(lens_wc_team_id) ON DELETE SET NULL,
    away_team_id        UUID REFERENCES wc_teams(lens_wc_team_id) ON DELETE SET NULL,
    home_slot_label     TEXT,            -- "Winner Group A" / "Winner R16-1"
    away_slot_label     TEXT,
    kickoff_utc         TIMESTAMPTZ,
    status              TEXT,            -- scheduled|live|finished
    home_score          INT,
    away_score          INT,
    stadium             TEXT,
    bsd_event_id        BIGINT,          -- maps to BSD live feed
    feeds_into_match_id UUID REFERENCES wc_matches(lens_wc_match_id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ DEFAULT now(),
    updated_at          TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wc_group_standings (   -- PERSISTED (D2), rewritten per matchday
    wc_group_id     UUID NOT NULL REFERENCES wc_groups(wc_group_id) ON DELETE CASCADE,
    lens_wc_team_id UUID NOT NULL REFERENCES wc_teams(lens_wc_team_id) ON DELETE CASCADE,
    played INT DEFAULT 0, won INT DEFAULT 0, drawn INT DEFAULT 0, lost INT DEFAULT 0,
    gf INT DEFAULT 0, ga INT DEFAULT 0, gd INT DEFAULT 0, points INT DEFAULT 0,
    rank_in_group   INT,
    updated_at      TIMESTAMPTZ DEFAULT now(),
    PRIMARY KEY (wc_group_id, lens_wc_team_id)
);

-- ─── CANONICAL: BRIDGES + ALIASES (mirror EPL) ──────────
CREATE TABLE IF NOT EXISTS wc_player_external_ids (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_wc_player_id UUID NOT NULL REFERENCES wc_players(lens_wc_player_id) ON DELETE CASCADE,
    provider TEXT NOT NULL,              -- transfermarkt|whoscored|thesportsdb|bsd
    external_id TEXT NOT NULL,
    provider_player_name TEXT,
    provider_team_name TEXT,
    last_synced TIMESTAMPTZ DEFAULT now(),
    UNIQUE (provider, external_id)
);

CREATE TABLE IF NOT EXISTS wc_team_external_ids (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_wc_team_id UUID NOT NULL REFERENCES wc_teams(lens_wc_team_id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    external_id TEXT NOT NULL,
    provider_name TEXT,                  -- name variants live here (no team-alias table, mirrors EPL)
    last_synced TIMESTAMPTZ DEFAULT now(),
    UNIQUE (provider, external_id)
);

CREATE TABLE IF NOT EXISTS wc_match_external_ids (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_wc_match_id UUID NOT NULL REFERENCES wc_matches(lens_wc_match_id) ON DELETE CASCADE,
    provider TEXT NOT NULL,              -- whoscored|bsd
    external_id TEXT NOT NULL,
    provider_home TEXT,
    provider_away TEXT,
    last_synced TIMESTAMPTZ DEFAULT now(),
    UNIQUE (provider, external_id)
);

CREATE TABLE IF NOT EXISTS wc_player_aliases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_wc_player_id UUID NOT NULL REFERENCES wc_players(lens_wc_player_id) ON DELETE CASCADE,
    alias TEXT NOT NULL,
    source TEXT
);

-- ─── CANONICAL: HISTORIC / ENRICHMENT ───────────────────
CREATE TABLE IF NOT EXISTS wc_team_history (      -- nation per-tournament summary (2000+)
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_wc_team_id UUID NOT NULL REFERENCES wc_teams(lens_wc_team_id) ON DELETE CASCADE,
    tournament_year INT,
    tournament_name TEXT,
    finish wc_finish_enum,
    played INT, won INT, drawn INT, lost INT,
    goals_for INT, goals_against INT,
    notable_note TEXT
);

CREATE TABLE IF NOT EXISTS wc_player_history (     -- per-tournament WC record for LEGENDS only
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_wc_player_id UUID NOT NULL REFERENCES wc_players(lens_wc_player_id) ON DELETE CASCADE,
    tournament_year INT,
    appearances INT, goals INT, assists INT,
    finish_with_team wc_finish_enum,
    notable_note TEXT
);

-- Added post-plan (PR #56): trophy cabinet for legends. Currently filled
-- for the 48 is_legend players; up to ~20 honours each.
-- NOTE: the consolidated get_wc_player_full_profile RPC does NOT include
-- honours yet — frontend reads this table directly via PostgREST.
CREATE TABLE IF NOT EXISTS wc_player_honours (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_wc_player_id UUID NOT NULL REFERENCES wc_players(lens_wc_player_id) ON DELETE CASCADE,
    honour            TEXT,                 -- "Premier League","UEFA Champions League","FIFA World Cup"
    category          TEXT,                 -- club | international | individual
    times_won         INT,
    teams             TEXT,                 -- "Real Madrid · 5×" / "Argentina"
    seasons           TEXT,                 -- "2014-15, 2016-17, ..." (free-text)
    trophy_url        TEXT,
    id_honour         TEXT,                 -- TM stable id (for dedup on rescrape)
    created_at        TIMESTAMPTZ DEFAULT now()
);

-- ─── RAW LAYER (no FK; scrapers write here only) ────────
-- WhoScored (event granularity, mirrors EPL):
CREATE TABLE IF NOT EXISTS wc_raw_transfermarkt_players (
    player_id_tm TEXT PRIMARY KEY, name_tm TEXT NOT NULL, dob_tm DATE, age_tm INT,
    market_value_tm TEXT, position_tm TEXT, club_id_tm TEXT, citizenship_tm TEXT,
    current_international_tm TEXT, height_tm TEXT, scraped_at TIMESTAMPTZ DEFAULT now(),
    -- senior national-team career summary (one row off the TM profile, matched by verein_id):
    international_caps_tm INT, international_goals_tm INT,
    -- headline trophy cabinet from the profile data-header (no extra page load):
    -- JSONB array of {title, count, badge_url}; NULL = unknown, [] = none shown.
    trophies_tm JSONB
);
CREATE TABLE IF NOT EXISTS wc_raw_transfermarkt_teams (   -- national teams + squad linkage
    club_id_tm TEXT PRIMARY KEY, name_tm TEXT NOT NULL, league_tm TEXT, country_tm TEXT,
    scraped_at TIMESTAMPTZ DEFAULT now()
);
-- Added post-plan (PR #53): TM "national-team squad page → player" link.
-- One row per squad slot; resolver reads this to fill wc_players.lens_wc_team_id
-- and shirt_number. (We folded squad into wc_players but kept the RAW source.)
CREATE TABLE IF NOT EXISTS wc_raw_transfermarkt_squad (
    verein_id      TEXT,                    -- TM club_id of the nation (FK→wc_raw_transfermarkt_teams.club_id_tm logically)
    player_id_tm   TEXT,                    -- TM player id (FK→wc_raw_transfermarkt_players.player_id_tm logically)
    shirt_number   INT,
    scraped_at     TIMESTAMPTZ DEFAULT now()
);
-- Legend-only trophy cabinet (tribute): curated silverware + marquee individual
-- awards. SOURCE OF TRUTH = Transfermarkt /erfolge/ (correct names/counts/years);
-- TheSportsDB supplies the transparent trophy PNG (re-hosted to wc-sportsdb-trophies).
-- Only is_legend players get rows. RLS: anon read, service-role write.
CREATE TABLE IF NOT EXISTS wc_player_honours (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lens_wc_player_id uuid NOT NULL REFERENCES wc_players(lens_wc_player_id) ON DELETE CASCADE,
    honour TEXT NOT NULL, category TEXT NOT NULL,   -- 'club' | 'international' | 'individual'
    times_won INT NOT NULL DEFAULT 1, teams TEXT, seasons TEXT,
    trophy_url TEXT, id_honour TEXT, created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_wc_player_honours_player ON wc_player_honours(lens_wc_player_id);

-- Current squad membership per nation (the TM squad PAGE reflects the live call-up,
-- unlike the additive wc_raw_transfermarkt_players superset). Written by the TM
-- scraper's --snapshot mode (replaced per team); lets the resolver promote only
-- final-squad members + supplies shirt numbers. RLS: anon read, service-role write.
CREATE TABLE IF NOT EXISTS wc_raw_transfermarkt_squad (
    verein_id TEXT NOT NULL, player_id_tm TEXT NOT NULL, shirt_number INT,
    scraped_at TIMESTAMPTZ DEFAULT now(),
    PRIMARY KEY (verein_id, player_id_tm)
);
CREATE TABLE IF NOT EXISTS wc_raw_whoscored_player_profiles (
    player_id_ws TEXT PRIMARY KEY, name_ws TEXT NOT NULL, full_name_ws TEXT, team_name_ws TEXT,
    shirt_number_ws INT, dob_ws DATE, age_ws INT, height_ws TEXT, nationality_ws TEXT,
    positions_ws TEXT, season_stats_ws JSONB, position_stats_ws JSONB, strengths_ws JSONB,
    weaknesses_ws JSONB, style_of_play_ws JSONB, overall_rating_ws FLOAT8,
    scraped_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wc_raw_whoscored_events_players (
    whoscored_event_id TEXT PRIMARY KEY, match_id_ws TEXT, player_id_ws TEXT, team_name_ws TEXT,
    minute INT, second INT, period TEXT, event_type TEXT, outcome TEXT,
    x FLOAT8, y FLOAT8, end_x FLOAT8, end_y FLOAT8, is_goal BOOLEAN DEFAULT false,
    card_type TEXT, is_key_pass BOOLEAN DEFAULT false, is_progressive BOOLEAN DEFAULT false,
    is_shot_assist BOOLEAN DEFAULT false, scraped_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wc_raw_whoscored_lineups (
    whoscored_lineup_id BIGSERIAL PRIMARY KEY, match_id_ws TEXT, player_id_ws TEXT,
    team_name_ws TEXT, is_starter BOOLEAN, shirt_number INT, position TEXT, formation TEXT,
    lineup_index INT, scraped_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (match_id_ws, player_id_ws)
);
CREATE TABLE IF NOT EXISTS wc_raw_whoscored_matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), whoscored_match_id INTEGER UNIQUE NOT NULL,
    competition TEXT, season TEXT, match_date DATE, home_team TEXT, away_team TEXT
);
-- BSD (shots + per-player xG + live source, mirrors UCL raw_bsd_*):
CREATE TABLE IF NOT EXISTS wc_raw_bsd_matches (
    bsd_event_id INT PRIMARY KEY, bsd_league_id INT, bsd_season_id INT,
    home_team_id INT, away_team_id INT, home_team TEXT, away_team TEXT,
    home_coach_id INT, away_coach_id INT, referee_id INT, venue_id INT,
    event_date TIMESTAMPTZ, status TEXT, round_number INT, round_name TEXT, group_name TEXT,
    period TEXT, current_minute INT, home_score INT, away_score INT,
    home_score_ht INT, away_score_ht INT, extra_time_score JSONB, penalty_shootout JSONB,
    is_local_derby BOOLEAN, is_neutral_ground BOOLEAN, travel_distance_km INT,
    weather JSONB, pitch_condition INT, attendance INT, live_websocket BOOLEAN,
    team_stats_home JSONB, team_stats_away JSONB, team_stats_first_half JSONB,
    team_stats_second_half JSONB, momentum JSONB, average_positions JSONB, xg_per_minute JSONB,
    raw_payload JSONB, scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wc_raw_bsd_shots (
    bsd_shot_id BIGSERIAL PRIMARY KEY, bsd_event_id INT NOT NULL, minute INT, added_time INT,
    bsd_api_id INT, is_home BOOLEAN, xg NUMERIC, xgot NUMERIC, shot_type TEXT, goal_type TEXT,
    situation TEXT, body_part TEXT, pos_x NUMERIC, pos_y NUMERIC, pos_z NUMERIC,
    gm_x NUMERIC, gm_y NUMERIC, gm_z NUMERIC, gm_label TEXT,
    block_x NUMERIC, block_y NUMERIC, block_z NUMERIC, raw_payload JSONB,
    scraped_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_wc_bsd_shots_natural UNIQUE NULLS NOT DISTINCT
      (bsd_event_id, minute, bsd_api_id, pos_x, pos_y)
);
CREATE TABLE IF NOT EXISTS wc_raw_bsd_player_stats (   -- replaces Understat's xG/xA role for WC
    bsd_player_stat_id INT PRIMARY KEY, bsd_event_id INT NOT NULL, bsd_player_id INT NOT NULL,
    bsd_team_id INT NOT NULL, minutes_played INT, rating NUMERIC, goals INT, goal_assist INT,
    expected_goals NUMERIC, expected_assists NUMERIC, total_shots INT, shots_on_target INT,
    total_pass INT, accurate_pass INT, key_pass INT, total_tackle INT, interception INT,
    yellow_card INT, red_card INT, saves INT, raw_payload JSONB,
    scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- TheSportsDB (media):
CREATE TABLE IF NOT EXISTS wc_raw_thesportsdb_players (
    thesportsdb_id TEXT PRIMARY KEY, name_tsdb TEXT NOT NULL, team_name_tsdb TEXT,
    nationality_tsdb TEXT, date_born_tsdb DATE, position_tsdb TEXT, original_thumb_url TEXT,
    original_cutout_url TEXT, original_cartoon_url TEXT, creative_commons_tsdb TEXT,
    scraped_at TIMESTAMPTZ DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wc_raw_thesportsdb_teams (
    thesportsdb_id TEXT PRIMARY KEY, name_tsdb TEXT NOT NULL, league_tsdb TEXT, country_tsdb TEXT,
    colour1_tsdb TEXT, colour2_tsdb TEXT, colour3_tsdb TEXT, badge_url_tsdb TEXT,
    logo_url_tsdb TEXT, equipment_url_tsdb TEXT, scraped_at TIMESTAMPTZ DEFAULT now()
);

-- ─── LIVE LAYER (relay-written via service-role, API-read) ──
-- Latest-only, overwritten each frame. Ordering guard: only overwrite
-- when incoming frame's updated_at is newer than stored.
CREATE TABLE IF NOT EXISTS wc_live_snapshots (
    lens_wc_match_id UUID PRIMARY KEY REFERENCES wc_matches(lens_wc_match_id) ON DELETE CASCADE,
    bsd_event_id BIGINT, home_score INT, away_score INT, minute INT, period TEXT, status TEXT,
    stats_home JSONB, stats_away JSONB, xg_home NUMERIC, xg_away NUMERIC,
    momentum_json JSONB,                 -- Option B rolling momentum counters
    updated_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS wc_odds_snapshots (   -- display-only odds
    lens_wc_match_id UUID PRIMARY KEY REFERENCES wc_matches(lens_wc_match_id) ON DELETE CASCADE,
    bsd_event_id BIGINT, odds_json JSONB, updated_at TIMESTAMPTZ
);

-- ─── RLS: every wc_ table — anon read-only, service-role writes ──
-- (ENABLE ROW LEVEL SECURITY + "CREATE POLICY anon_read_<table> FOR
--  SELECT TO anon USING (true)" applied for all 24 tables in the
--  migration. Writes have no anon policy → service-role only.)

-- Useful indexes (see migration for full list): normalized_name +
-- last_name + lens_wc_team_id on wc_players; partial is_legend; group
-- + stage + kickoff + feeds_into on wc_matches; lens + (provider,
-- external_id) on all three bridges; player_id_ws/match_id_ws on raw
-- WS; bsd_event_id/bsd_api_id on raw BSD; name_tsdb on raw TSDB.

-- ─── WC RPCs (migration wc_rpcs_v1) ─────────────────────────
-- All SECURITY DEFINER, SET search_path = public, pg_temp, granted to
-- anon + authenticated. Consolidated JSONB where it saves Data Cache
-- writes (modeled on get_ucl_match). Slug convention: wc_slugify(text)
-- = lower + whitespace->hyphens, applied to normalized_name (player/
-- team) or "home-vs-away-YYYY-MM-DD" (match; coalesces slot labels for
-- unfilled knockout slots).
--   wc_slugify(text)                       -- helper (lowercase + ws→hyphen)
--   wc_player_slug_map()                   -- collision-safe player slugs (3-tier policy)
--   get_all_wc_player_slugs()              -- generateStaticParams (reads slug_map)
--   get_all_wc_team_slugs()
--   get_all_wc_match_slugs()
--   get_wc_player_full_profile(slug)       -- consolidated player page (uses slug_map)
--   get_wc_team_by_slug(slug)              -- consolidated nation page
--   get_wc_match_full(slug)                -- match + lineups + shots + player_stats
--   get_wc_group_standings(group_label)    -- one group table (reads persisted standings)
--   get_wc_all_standings()                 -- all 12 groups, JSONB keyed by label
--   get_wc_bracket()                       -- knockout tree (stage <> 'group')
--   get_wc_fixtures(stage?)                -- schedule, optional stage filter
--   get_wc_team_history(team_id)           -- nation history section
--   get_wc_player_history(player_id)       -- legend history section (empty if not legend)
--   get_wc_match_shots(match_id)           -- BSD shot map (via wc_matches.bsd_event_id)
--   get_wc_match_pass_network(match_id)    -- WhoScored pass events (via wc_match_external_ids)
--   get_wc_match_heatmap(match_id, team_id)-- WhoScored event coords for a team
--   get_wc_live_snapshot(match_id)         -- latest live state (API route)
--   get_wc_odds_snapshot(match_id)         -- latest odds (API route)
--
-- Slug-collision policy (migration wc_player_slug_collisions_v1):
--   1) wc_slugify(normalized_name)                                  if unique
--   2) above || '-' || lower(fifa_code)                             if unique within nation
--   3) above || '-' || substr(lens_wc_player_id::text, 1, 4)        otherwise
-- Concrete cases in the 2026 squad:
--   emiliano-martinez  → emiliano-martinez-arg, emiliano-martinez-uru
--   danilo (Brazil×2)  → danilo-bra-0df4, danilo-bra-b29a
-- Verified: 1246/1246 distinct slugs, 0 collisions remain.


-- ============================================================
-- FANTASY PREMIER LEAGUE (migrations 0106-0111) — CURRENT
-- ============================================================
-- Premier League only; FPL is a Premier League game.
--
-- KEYED ON FPL's `code`, NEVER ON `id`. FPL ships two identifiers per player:
-- `id` is REASSIGNED EVERY SEASON (it runs 1..~650 grouped by club), while
-- `code` is the stable Opta person id. Keying on `id` looks perfect all season
-- and then silently re-points every mapping at a different player at the
-- rollover. Clubs split the same way: `code` stable, `id` per-season.
--
-- RLS is enabled on all of these with NO policies: service-role only, like the
-- rest of the club raw layer. The frontend reads exclusively through the
-- get_fpl_* SECURITY DEFINER functions (0109/0110). A direct .from() call
-- returns ZERO ROWS RATHER THAN AN ERROR.
--
-- LATEST STATE vs HISTORY is the distinction to understand here:
--   raw_fpl_elements    latest only, overwritten nightly
--   fpl_price_changes   discrete steps — a row only when the price moved
--   fpl_status_changes  discrete steps — a row only when status/news moved
--   fpl_player_daily    continuous     — one row per player per day
-- Ownership drifts for nearly every player every day, so it belongs in the
-- daily series; price moves in listable steps, so it belongs in an event log.
-- Neither can be backfilled: FPL has no history endpoint.

-- ─── Latest state ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS raw_fpl_elements (
    fpl_code        BIGINT PRIMARY KEY,     -- stable Opta person id
    fpl_element_id  INTEGER NOT NULL,       -- season-scoped, do NOT key on this
    web_name        TEXT,
    first_name      TEXT,
    second_name     TEXT,
    known_name      TEXT,
    birth_date      DATE,                   -- the resolver's primary anchor
    fpl_team_code   INTEGER,                -- stable
    fpl_team_id     INTEGER,                -- season-scoped
    element_type    INTEGER,                -- 1 GK 2 DEF 3 MID 4 FWD
    now_cost        INTEGER,                -- tenths: 56 = £5.6m
    status          TEXT,                   -- a d i s u
    news            TEXT,
    news_added      TIMESTAMPTZ,
    chance_of_playing_this_round INTEGER,
    chance_of_playing_next_round INTEGER,
    selected_by_percent          NUMERIC,
    defensive_contribution       INTEGER,   -- newer FPL scoring category
    penalties_order              INTEGER,   -- 1 = first choice, null for most
    direct_freekicks_order       INTEGER,
    corners_and_indirect_freekicks_order INTEGER,
    raw_json        JSONB NOT NULL,         -- all 109 fields, so a new one
    scraped_at      TIMESTAMPTZ NOT NULL DEFAULT now()   -- never needs backfill
);

CREATE TABLE IF NOT EXISTS raw_fpl_teams (
    fpl_team_code INTEGER PRIMARY KEY,      -- stable (Arsenal = 3)
    fpl_team_id   INTEGER NOT NULL,         -- season-scoped 1..20
    name TEXT, short_name TEXT, pulse_id INTEGER,
    raw_json JSONB NOT NULL,
    scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_fpl_events (       -- gameweeks
    event_id INTEGER PRIMARY KEY, name TEXT,
    deadline_time TIMESTAMPTZ, finished BOOLEAN, data_checked BOOLEAN,
    is_current BOOLEAN, is_next BOOLEAN, is_previous BOOLEAN,
    raw_json JSONB NOT NULL, scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_fpl_fixtures (
    fixture_id INTEGER PRIMARY KEY, event_id INTEGER,
    team_h_id INTEGER, team_a_id INTEGER,      -- season-scoped, as served
    team_h_code INTEGER, team_a_code INTEGER,  -- stable, resolved at load
    team_h_difficulty INTEGER, team_a_difficulty INTEGER,
    kickoff_time TIMESTAMPTZ, finished BOOLEAN,
    raw_json JSONB NOT NULL, scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Reference ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS raw_fpl_element_types (
    element_type INTEGER PRIMARY KEY,       -- what the bare 1-4 MEANS
    singular_name TEXT, singular_name_short TEXT,   -- GKP DEF MID FWD
    plural_name TEXT, plural_name_short TEXT,
    squad_select INTEGER, squad_min_play INTEGER, squad_max_play INTEGER,
    raw_json JSONB NOT NULL, scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_fpl_chips (
    chip_id INTEGER PRIMARY KEY, name TEXT, number INTEGER,
    start_event INTEGER, stop_event INTEGER, chip_type TEXT,
    raw_json JSONB NOT NULL, scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_fpl_phases (
    phase_id INTEGER PRIMARY KEY, name TEXT,
    start_event INTEGER, stop_event INTEGER,
    raw_json JSONB NOT NULL, scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── History: discrete transitions ──────────────────────
CREATE TABLE IF NOT EXISTS fpl_price_changes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fpl_code BIGINT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    old_cost INTEGER NOT NULL, new_cost INTEGER NOT NULL,
    delta INTEGER GENERATED ALWAYS AS (new_cost - old_cost) STORED,
    event_id INTEGER
);

CREATE TABLE IF NOT EXISTS fpl_status_changes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fpl_code BIGINT NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    old_status TEXT, new_status TEXT,
    old_news TEXT, new_news TEXT,          -- news moves while status holds
    chance_of_playing_next_round INTEGER,
    news_added TIMESTAMPTZ, event_id INTEGER
);

-- ─── History: continuous series ─────────────────────────
CREATE TABLE IF NOT EXISTS fpl_player_daily (
    fpl_code BIGINT NOT NULL, snapshot_date DATE NOT NULL,
    now_cost INTEGER,
    selected_by_percent NUMERIC,           -- ownership lives HERE, not above
    transfers_in_event INTEGER, transfers_out_event INTEGER,
    transfers_in INTEGER, transfers_out INTEGER,
    total_points INTEGER, event_points INTEGER,
    form NUMERIC, points_per_game NUMERIC, minutes INTEGER,
    status TEXT, chance_of_playing_next_round INTEGER,
    event_id INTEGER, scraped_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (fpl_code, snapshot_date)  -- re-run overwrites, not appends
);

CREATE TABLE IF NOT EXISTS fpl_game_daily (
    snapshot_date DATE PRIMARY KEY,
    total_players INTEGER,   -- ~10.4M; DENOMINATOR for effective ownership
    current_event INTEGER, next_event INTEGER,
    raw_json JSONB NOT NULL, -- game_settings / game_config / element_stats
    scraped_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── History: per-gameweek (weekly element-summary sweep) ───
-- PK is (code, FIXTURE), not (code, round): a double gameweek gives one
-- player two fixtures in a round, and keying on round drops one silently.
CREATE TABLE IF NOT EXISTS raw_fpl_element_history (
    fpl_code BIGINT NOT NULL, fixture_id INTEGER NOT NULL,
    fpl_element_id INTEGER, round INTEGER,
    opponent_team_id INTEGER, was_home BOOLEAN, kickoff_time TIMESTAMPTZ,
    team_h_score INTEGER, team_a_score INTEGER,
    total_points INTEGER, minutes INTEGER, starts INTEGER,
    goals_scored INTEGER, assists INTEGER, clean_sheets INTEGER,
    bonus INTEGER, bps INTEGER,
    influence NUMERIC, creativity NUMERIC, threat NUMERIC, ict_index NUMERIC,
    expected_goals NUMERIC, expected_assists NUMERIC,
    defensive_contribution INTEGER,
    value INTEGER,     -- price that week
    selected INTEGER,  -- actual manager COUNT, not a percentage
    transfers_in INTEGER, transfers_out INTEGER, transfers_balance INTEGER,
    raw_json JSONB NOT NULL, scraped_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (fpl_code, fixture_id)
);

CREATE TABLE IF NOT EXISTS raw_fpl_element_history_past (
    fpl_code BIGINT NOT NULL, season_name TEXT NOT NULL,
    start_cost INTEGER, end_cost INTEGER,
    total_points INTEGER, minutes INTEGER,
    goals_scored INTEGER, assists INTEGER,
    bonus INTEGER, bps INTEGER,
    raw_json JSONB NOT NULL, scraped_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (fpl_code, season_name)  -- season TOTALS only; FPL does not
);                                       -- serve past-season gameweek detail

-- ─── Identity bridges live in the shared canonical tables ───
--   player_external_ids (provider='fpl', external_id = fpl_code)
--   team_external_ids   (provider='fpl', external_id = fpl_team_code)
--   match_external_ids  (provider='fpl', external_id = fixture_id)
--
-- The match bridge joins on (home lens_team_id, away lens_team_id), NOT on
-- names — matches.home_team, teams.name and raw_fpl_teams.name use three
-- different conventions and a direct name join matches 60 of 380.

-- ─── Added by 0111 to raw_whoscored_player_profiles ─────
-- Not an FPL table, but the same class of bug:
--   bio_attempted_at TIMESTAMPTZ
--     Set ONLY when a profile page actually loaded and parsed. Distinguishes
--     "asked and there was no bio" from "never managed to ask", so the resume
--     check retries the second and not the first. Without it, either four
--     clubs stay permanently bio-less or ~100 fringe players are re-visited
--     every single night forever.
