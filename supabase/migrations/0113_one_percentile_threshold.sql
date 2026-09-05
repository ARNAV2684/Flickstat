-- One minutes floor, one pool minimum, and no grade borrowed from last season.
--
-- Three surfaces showed percentiles and each one decided eligibility for
-- itself, so the same player could be above the bar in one place and below it
-- in another on the same page:
--
--   key-numbers percentiles   mv_player_radar's own floor        270 mins
--   radar chart               RADAR_MIN_MINUTES in the frontend  900 mins
--   Flickstat Grade           no floor at all, only "has a role"   0 mins
--
-- That is what put Gakpo's grade on the page after three appearances while
-- Vinicius had none after four. It was not a minutes rule at all: Gakpo had a
-- 2025/26 EPL row and get_player_role_grade took `order by season_start_year
-- desc limit 1` with no season filter, so his 2026/27 page was showing a grade
-- earned in a different season against 61 wingers. Vinicius has no prior
-- season here, so he got nothing. Two players, same page, opposite outcomes,
-- neither of them right.
--
-- The pool size was the second half of the problem. Percentiles are only
-- meaningful against a population, and 2026/27 barely has one yet: Mbappe's
-- "unlocked" percentiles were his rank among FOUR strikers, and Vinicius, had
-- he qualified, would have been ranked against TWO wingers. A rank out of four
-- renders identically to a rank out of four hundred, which is what made it
-- read as a bug rather than as thin data.
--
-- So: one floor, in one place, plus a minimum pool.
--
-- 900 minutes is not a new number. It is already the floor for the grade
-- leaderboards and for the compare-page radar, and the reasoning is written
-- out in frontend/lib/queries/grades.ts: percentiles are per-90 rates, and on
-- the old 270 floor "the best forward in the Premier League" came out as a
-- 309-minute substitute ahead of Saka and Salah. Ten full matches is where the
-- rate starts meaning something. This migration moves that number into the
-- view itself so it is the ONLY floor, and the frontend constants now point at
-- it rather than each holding their own copy.
--
-- WHAT THIS COSTS, STATED PLAINLY: the highest minutes total in 2026/27 today
-- is 360 (LaLiga) and 270 (EPL), so raising the floor to 900 empties the
-- percentile layer for the current season until roughly ten matchdays in. That
-- is the intended outcome — the alternative is what we have now, which is not
-- "less data" but wrong data — and the frontend ships an explicit "needs more
-- minutes" state alongside this so the sections say so instead of vanishing.
-- 2025/26 is unaffected: 340 of its 426 players clear 900.
--
-- The floor lives in mv_player_radar's `all_players` CTE, and
-- mv_player_role_radar is derived FROM mv_player_radar with no floor of its
-- own, so changing the one propagates to both.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. Raise the shared minute floor: 270 → 900
-- ─────────────────────────────────────────────────────────────────────────
-- A materialized view's query cannot be altered in place, and mv_player_radar
-- is ~19,000 characters, so this captures the live definitions, patches the
-- one literal, and recreates. Transcribing 19k characters of SQL into a
-- migration by hand to change three digits is how a typo silently changes a
-- percentile calculation nobody re-checks.
--
-- The guard matters more than the patch: if the literal is ever renamed or
-- refactored away, string-replacing finds nothing, succeeds, and recreates the
-- view with the OLD floor while this migration reports success. Every failure
-- worth catching in this codebase has looked like that. So it raises instead.
do $mig$
declare
  v_radar_def text;
  v_role_def  text;
begin
  select definition into v_radar_def
    from pg_matviews where schemaname = 'public' and matviewname = 'mv_player_radar';
  select definition into v_role_def
    from pg_matviews where schemaname = 'public' and matviewname = 'mv_player_role_radar';

  if v_radar_def is null or v_role_def is null then
    raise exception 'mv_player_radar / mv_player_role_radar not found; nothing to patch';
  end if;

  if position('minutes_us >= 270' in v_radar_def) = 0 then
    raise exception
      'minute floor literal "minutes_us >= 270" not found in mv_player_radar. '
      'Refusing to drop and recreate the view with an unknown floor.';
  end if;

  v_radar_def := replace(v_radar_def, 'minutes_us >= 270', 'minutes_us >= 900');

  -- pg_matviews.definition comes back terminated; EXECUTE takes one statement.
  v_radar_def := rtrim(v_radar_def, E' \n\t;');
  v_role_def  := rtrim(v_role_def,  E' \n\t;');

  -- Dependent first.
  drop materialized view public.mv_player_role_radar;
  drop materialized view public.mv_player_radar;

  execute 'create materialized view public.mv_player_radar as ' || v_radar_def;
  execute 'create materialized view public.mv_player_role_radar as ' || v_role_def;
end
$mig$;

-- Indexes do not survive the drop. The unique ones are not optional: without
-- them REFRESH MATERIALIZED VIEW CONCURRENTLY fails, and refresh_all_caches()
-- uses CONCURRENTLY for both.
create unique index mv_player_radar_pk
  on public.mv_player_radar using btree (lens_player_id, competition_code, season_start_year);
create index mv_player_radar_comp_season_pos_idx
  on public.mv_player_radar using btree (competition_code, season_start_year, pos_cat);

create unique index mv_player_role_radar_pk
  on public.mv_player_role_radar using btree (lens_player_id, competition_code, season_start_year);
create index mv_player_role_radar_role_idx
  on public.mv_player_role_radar using btree (competition_code, season_start_year, role);

-- Nor do grants. Both roles, not just anon: granting only anon is what made
-- signed-in users see zero rows back in migration 0016.
grant all on public.mv_player_radar      to anon, authenticated, service_role;
grant all on public.mv_player_role_radar to anon, authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────
-- 2. get_player_radar — refuse a pool that is too small to rank against
-- ─────────────────────────────────────────────────────────────────────────
-- Unchanged except for the peer-count guard. A percentile against 4 peers is
-- not a weaker version of a percentile against 400; it is a different claim,
-- and the chart cannot tell the reader which one it is drawing.
create or replace function public.get_player_radar(
  p_lens_player_id    uuid,
  p_competition_code  text    default null::text,
  p_season_start_year integer default null::integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
DECLARE
  v_row            mv_player_radar%ROWTYPE;
  v_outfield_count BIGINT;
  v_peer_count     BIGINT;
  v_median         JSONB;
  -- Shared with get_player_role_grade below and with MIN_PERCENTILE_POOL in
  -- frontend/lib/constants/percentiles.ts.
  c_min_pool CONSTANT BIGINT := 20;
BEGIN
  SELECT * INTO v_row
  FROM mv_player_radar
  WHERE lens_player_id = p_lens_player_id
    AND (p_competition_code  IS NULL OR competition_code  = p_competition_code)
    AND (p_season_start_year IS NULL OR season_start_year = p_season_start_year)
  ORDER BY season_start_year DESC, minutes DESC
  LIMIT 1;

  IF v_row.lens_player_id IS NULL THEN
    RETURN '{}'::JSONB;
  END IF;

  -- Counts describe the pool this player's percentiles were ranked in,
  -- so they must be scoped to the same competition-season.
  SELECT COUNT(*) INTO v_outfield_count
  FROM mv_player_radar
  WHERE pos_cat <> 'Goalkeeper'
    AND competition_code = v_row.competition_code
    AND season_start_year = v_row.season_start_year;

  SELECT COUNT(*) INTO v_peer_count
  FROM mv_player_radar
  WHERE pos_cat = v_row.pos_cat
    AND competition_code = v_row.competition_code
    AND season_start_year = v_row.season_start_year;

  -- Too few peers for a rank to carry information. Same empty shape as "no
  -- row at all", so callers already handle it.
  IF v_peer_count < c_min_pool THEN
    RETURN '{}'::JSONB;
  END IF;

  -- The median player of this position, on the all-outfield axis. Same
  -- eight keys as the `full` map, so the chart can pair them by key.
  IF v_row.pos_cat <> 'Goalkeeper' THEN
    SELECT jsonb_build_object(
      'goals',         percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_goals),
      'assists',       percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_assists),
      'key_passes',    percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_key_passes),
      'prog_passes',   percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_prog_passes),
      'shots',         percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_shots),
      'tackles',       percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_tackles),
      'interceptions', percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_interceptions),
      'recoveries',    percentile_disc(0.5) WITHIN GROUP (ORDER BY full_pct_recoveries)
    ) INTO v_median
    FROM mv_player_radar
    WHERE pos_cat = v_row.pos_cat
      AND competition_code = v_row.competition_code
      AND season_start_year = v_row.season_start_year;
  END IF;

  RETURN jsonb_build_object(
    'position_category', v_row.pos_cat,
    'competition_code',  v_row.competition_code,
    'season_start_year', v_row.season_start_year,
    'minutes',           v_row.minutes,
    'outfield_count',    v_outfield_count,
    'peer_count',        v_peer_count,
    'full', jsonb_build_object(
      'goals',         COALESCE(v_row.full_pct_goals, 0),
      'assists',       COALESCE(v_row.full_pct_assists, 0),
      'key_passes',    COALESCE(v_row.full_pct_key_passes, 0),
      'prog_passes',   COALESCE(v_row.full_pct_prog_passes, 0),
      'shots',         COALESCE(v_row.full_pct_shots, 0),
      'tackles',       COALESCE(v_row.full_pct_tackles, 0),
      'interceptions', COALESCE(v_row.full_pct_interceptions, 0),
      'recoveries',    COALESCE(v_row.full_pct_recoveries, 0)
    ),
    -- JSON null for goalkeepers: there is no outfield scale for them.
    'position_median', v_median,
    'percentiles', jsonb_build_object(
      'goals',         v_row.pos_pct_goals,
      'npxg',          v_row.pos_pct_npxg,
      'assists',       v_row.pos_pct_assists,
      'xa',            v_row.pos_pct_xa,
      'key_passes',    v_row.pos_pct_key_passes,
      'xg_chain',      v_row.pos_pct_xg_chain,
      'xg_buildup',    v_row.pos_pct_xg_buildup,
      'shots',         v_row.pos_pct_shots,
      'take_ons',      v_row.pos_pct_take_ons,
      'passes',        v_row.pos_pct_passes,
      'pass_accuracy', v_row.pos_pct_pass_accuracy,
      'prog_passes',   v_row.pos_pct_prog_passes,
      'tackles',       v_row.pos_pct_tackles,
      'aerials',       v_row.pos_pct_aerials,
      'clearances',    v_row.pos_pct_clearances,
      'interceptions', v_row.pos_pct_interceptions,
      'recoveries',    v_row.pos_pct_recoveries,
      'saves',         v_row.pos_pct_saves,
      'sweeper',       v_row.pos_pct_sweeper,
      'claims',        v_row.pos_pct_claims
    )
  );
END;
$function$;

-- ─────────────────────────────────────────────────────────────────────────
-- 3. get_player_role_grade — season-scoped, and the same pool minimum
-- ─────────────────────────────────────────────────────────────────────────
-- The season now comes from the caller. The player page already resolves one
-- (resolvePlayerScope) and passes it to every other panel; the grade was the
-- single panel that ignored it and picked its own.
--
-- DROP before CREATE, not CREATE OR REPLACE. Adding arguments to a function
-- does not replace it, it creates a SECOND overload, and the next call fails
-- with "function is not unique" — which reads as a PostgREST fault rather than
-- as a migration that half-applied.
drop function if exists public.get_player_role_grade(text);

create function public.get_player_role_grade(
  p_slug              text,
  p_competition_code  text,
  p_season_start_year integer
)
returns table(
  lens_player_id    uuid,
  role              text,
  competition_code  text,
  season_start_year smallint,
  minutes           integer,
  role_size         bigint,
  percentiles       jsonb
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with me as (
    select r.*
    from public.mv_player_role_radar r
    join public.players p
      on p.lens_player_id = r.lens_player_id and p.deleted_at is null
    where p.normalized_name = replace(p_slug, '-', ' ')
      -- No fallback to another season. A grade is a rank inside one
      -- competition-season's role pool and does not transfer between them.
      and r.competition_code  = p_competition_code
      and r.season_start_year = p_season_start_year
    limit 1
  ),
  sized as (
    select
      me.*,
      (select count(*) from public.mv_player_role_radar o
        where o.role              = me.role
          and o.competition_code  = me.competition_code
          and o.season_start_year = me.season_start_year) as role_size
    from me
  )
  select
    sized.lens_player_id,
    sized.role,
    sized.competition_code,
    sized.season_start_year,
    sized.minutes,
    sized.role_size,
    jsonb_build_object(
      'goals', sized.role_pct_goals, 'npxg', sized.role_pct_npxg,
      'assists', sized.role_pct_assists, 'xa', sized.role_pct_xa,
      'key_passes', sized.role_pct_key_passes,
      'xg_chain', sized.role_pct_xg_chain, 'xg_buildup', sized.role_pct_xg_buildup,
      'shots', sized.role_pct_shots, 'take_ons', sized.role_pct_take_ons,
      'passes', sized.role_pct_passes, 'pass_accuracy', sized.role_pct_pass_accuracy,
      'prog_passes', sized.role_pct_prog_passes, 'tackles', sized.role_pct_tackles,
      'aerials', sized.role_pct_aerials, 'clearances', sized.role_pct_clearances,
      'interceptions', sized.role_pct_interceptions,
      'recoveries', sized.role_pct_recoveries, 'saves', sized.role_pct_saves,
      'sweeper', sized.role_pct_sweeper, 'claims', sized.role_pct_claims
    ) as percentiles
  from sized
  -- Mbappe's percentiles were his rank among four strikers. Below this the
  -- grade is withheld rather than shown with a caveat, because the number
  -- itself is what misleads.
  where sized.role_size >= 20;
$function$;

grant execute on function public.get_player_role_grade(text, text, integer)
  to anon, authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────
-- 4. Repopulate
-- ─────────────────────────────────────────────────────────────────────────
-- Both views were created WITH DATA above, so this is belt-and-braces against
-- the recreate having raced a concurrent write.
refresh materialized view public.mv_player_radar;
refresh materialized view public.mv_player_role_radar;
