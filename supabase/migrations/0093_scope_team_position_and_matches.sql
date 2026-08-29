-- ============================================================
-- Scope get_team_position_history and get_team_matches (PR #190 §3)
--
-- get_team_position_history's default arg was `p_season text DEFAULT
-- '2025'` -- it *looked* season-aware because it already had a season
-- parameter, which is exactly why nobody noticed the frontend
-- (lib/queries/team.ts) never passed it. It also hardcoded
-- `m.competition = 'Premier League'` and matched against the legacy
-- free-text matches.season column. Both are fixed here: real scope via
-- team_default_scope(), and a join through competitions/seasons on the
-- structured competition_id/season_id FKs instead of the free-text
-- hardcode -- the same direction get_league_standings and friends
-- already moved in. Old arity dropped first (a new parameter list, even
-- fully defaulted, creates a second overload and makes the frontend's
-- existing single-arg call ambiguous -- "function is not unique").
--
-- get_team_matches returned jsonb, and being defaulted-arg-only, adding
-- p_competition_code/p_season_start_year is still an arity change that
-- needs the same DROP -- the ambiguity is about the call's argument
-- list matching two candidate signatures, not about return type.
-- ============================================================

drop function if exists public.get_team_position_history(uuid, text);
drop function if exists public.get_team_matches(uuid);

CREATE OR REPLACE FUNCTION public.get_team_position_history(
  p_lens_team_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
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
  WITH scope AS (
    SELECT coalesce(p_competition_code,  d.competition_code)  AS cc,
           coalesce(p_season_start_year, d.season_start_year) AS yr
    FROM (values (1)) v(dummy)
    LEFT JOIN LATERAL team_default_scope(p_lens_team_id) d ON true
  ),
  scoped_season AS (
    SELECT s.season_id, s.competition_id
    FROM seasons s
    JOIN competitions c ON c.competition_id = s.competition_id
    CROSS JOIN scope
    WHERE c.code = scope.cc AND s.start_year = scope.yr
  ),
  team_aliases AS (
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
    -- One row per team-side of every completed match in the scoped
    -- competition-season, with both sides resolved to lens_team_id via
    -- team_aliases.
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
    JOIN scoped_season ss ON ss.season_id = m.season_id AND ss.competition_id = m.competition_id
    JOIN team_aliases ht ON ht.variant = m.home_team
    JOIN team_aliases at ON at.variant = m.away_team
    WHERE m.home_score IS NOT NULL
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
    JOIN scoped_season ss ON ss.season_id = m.season_id AND ss.competition_id = m.competition_id
    JOIN team_aliases ht ON ht.variant = m.home_team
    JOIN team_aliases at ON at.variant = m.away_team
    WHERE m.home_score IS NOT NULL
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

GRANT EXECUTE ON FUNCTION public.get_team_position_history(uuid, text, integer) TO anon, authenticated;

-- ============================================================
-- get_team_matches: add scope, keep the existing team_name_map bridge
-- and jsonb shape untouched.
-- ============================================================

create or replace function public.get_team_matches(
  p_lens_team_id uuid,
  p_competition_code text default null,
  p_season_start_year integer default null
)
returns jsonb
language plpgsql
security definer
as $function$
DECLARE
  v_result JSONB;
  v_match_names TEXT[];
  v_cc text;
  v_yr integer;
BEGIN
  SELECT coalesce(p_competition_code, d.competition_code),
         coalesce(p_season_start_year, d.season_start_year)
  INTO v_cc, v_yr
  FROM team_default_scope(p_lens_team_id) d;

  SELECT ARRAY_AGG(DISTINCT te.provider_name) || ARRAY[(SELECT name FROM teams WHERE lens_team_id = p_lens_team_id)]
  INTO v_match_names
  FROM team_external_ids te
  WHERE te.lens_team_id = p_lens_team_id AND te.provider_name IS NOT NULL;

  WITH team_name_map AS (
    SELECT DISTINCT te.provider_name AS match_name, t.badge_url, t.colour_primary, t.name AS canonical_name
    FROM teams t
    JOIN team_external_ids te ON te.lens_team_id = t.lens_team_id
    WHERE te.provider_name IS NOT NULL
    UNION
    SELECT t.name AS match_name, t.badge_url, t.colour_primary, t.name AS canonical_name
    FROM teams t
  ),
  match_data AS (
    SELECT
      m.lens_match_id,
      m.match_date,
      m.kickoff_utc,
      m.home_team,
      m.away_team,
      m.home_score,
      m.away_score,
      m.competition,
      hm.badge_url AS home_badge,
      am.badge_url AS away_badge,
      hm.colour_primary AS home_colour,
      am.colour_primary AS away_colour
    FROM matches m
    JOIN competitions c ON c.competition_id = m.competition_id
    JOIN seasons s ON s.season_id = m.season_id
    LEFT JOIN team_name_map hm ON hm.match_name = m.home_team
    LEFT JOIN team_name_map am ON am.match_name = m.away_team
    WHERE (m.home_team = ANY(v_match_names) OR m.away_team = ANY(v_match_names))
      AND c.code = v_cc
      AND s.start_year = v_yr
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'lens_match_id', md.lens_match_id,
    'match_date', md.match_date,
    'kickoff_utc', md.kickoff_utc,
    'home_team', md.home_team,
    'away_team', md.away_team,
    'home_score', md.home_score,
    'away_score', md.away_score,
    'competition', md.competition,
    'home_badge', md.home_badge,
    'away_badge', md.away_badge,
    'home_colour', md.home_colour,
    'away_colour', md.away_colour
  ) ORDER BY md.match_date DESC, md.kickoff_utc DESC NULLS LAST), '[]'::jsonb)
  INTO v_result FROM match_data md;

  RETURN v_result;
END;
$function$;

grant execute on function public.get_team_matches(uuid, text, integer) to anon, authenticated;
