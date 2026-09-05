-- Make the minutes floor move with the season instead of being a number
-- someone has to remember to change.
--
-- 0113 set a flat 900. That is the right bar for a finished season and the
-- wrong one for a season four games old: nothing clears it, so every player
-- profile sits empty until roughly GW10. The obvious fix — drop it to 450 for
-- now and put it back later — does not work, and the data says so plainly.
-- The most minutes ANY player has right now is 360 in La Liga and 270 in the
-- Premier League, so a 450 floor is above the ceiling and qualifies nobody at
-- all. It would look identical to leaving it at 900.
--
--     floor   LaLiga  EPL
--       450        0    0
--       360        7    0
--       270       82    8
--       180      191  111
--
-- So the floor has to be expressed relative to how much football has actually
-- been played, not as an absolute:
--
--     floor = clamp( 50% of the leading minutes in that competition-season,
--                    180 minimum, 900 maximum )
--
-- Read as: "you have played at least half as much as the most-used player in
-- your league, and at least two full matches either way." Today that is 180
-- for both leagues. It rises on its own every gameweek and reaches the 900
-- cap when the leader passes 1800 minutes, around GW20 — at which point this
-- behaves exactly like 0113 did and keeps doing so for every season after.
--
-- The 180 minimum is not decoration. Without it, a floor of half the leader's
-- minutes on matchday one is 45, and a per-90 rate off 45 minutes is noise
-- wearing a percentile's clothes. Two full matches is the point where the
-- rate starts describing the player rather than the sample.
--
-- The 900 cap is the same number and the same reasoning as before: on a low
-- floor the "best forward in the Premier League" came out as a 309-minute
-- substitute ahead of Saka and Salah.
--
-- WHAT THIS DOES NOT FIX, and should not be expected to: the pool minimum of
-- 20 is the binding constraint early on, not the floor. At a 180 floor the
-- coarse buckets look like this —
--
--     bucket        EPL  LaLiga
--     Defender       60      78   renders
--     Midfielder     29      78   renders
--     Goalkeeper     18      19   withheld, just short
--     Forward         4      16   withheld
--
-- — so defenders and midfielders populate now, and forwards (the profiles
-- people actually open) stay empty until there are twenty of them with real
-- minutes. That is the pool rule working as intended: a rank out of four is
-- not a weaker percentile, it is a different claim.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. The floor itself
-- ─────────────────────────────────────────────────────────────────────────
-- SECURITY DEFINER is load-bearing, not boilerplate. raw_understat_player_
-- profiles has RLS enabled with ZERO policies — the service-role-only
-- convention for club raw_ tables — and a blocked read there returns no rows
-- rather than an error. Called as anon without this, max() would be NULL, the
-- COALESCE would fall through to the 180 minimum, and the frontend would
-- confidently caption every empty state with a floor that was never applied.
-- Silent, plausible, and wrong in exactly the way this codebase keeps being
-- bitten by.
create or replace function public.percentile_minutes_floor(
  p_competition_code  text,
  p_season_start_year integer
)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $function$
  select least(
           900,
           greatest(
             180,
             coalesce(
               (select floor(max(u.minutes_us) * 0.5)::integer
                  from raw_understat_player_profiles u
                 where u.competition_code  = p_competition_code
                   and u.season_start_year = p_season_start_year),
               180
             )
           )
         );
$function$;

comment on function public.percentile_minutes_floor(text, integer) is
  'Minutes a player needs before percentiles are computed for them in this '
  'competition-season: half the leading player''s minutes, clamped to '
  '[180, 900]. Rises with the season so early-season profiles are not empty '
  'and late-season percentiles are not built from part-seasons.';

grant execute on function public.percentile_minutes_floor(text, integer)
  to anon, authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────
-- 2. Point the view at it
-- ─────────────────────────────────────────────────────────────────────────
-- Same capture-and-patch as 0113, and the same reason: the definition is
-- ~19,000 characters, and retyping it to change one predicate is how a typo
-- silently alters a percentile nobody re-checks. The guard raises rather than
-- recreating the view with a floor we did not choose.
do $mig$
declare
  v_radar_def text;
  v_role_def  text;
  v_old       constant text := 'minutes_us >= 900';
  v_new       constant text :=
    'minutes_us >= percentile_minutes_floor(us.competition_code, us.season_start_year)';
begin
  select definition into v_radar_def
    from pg_matviews where schemaname = 'public' and matviewname = 'mv_player_radar';
  select definition into v_role_def
    from pg_matviews where schemaname = 'public' and matviewname = 'mv_player_role_radar';

  if v_radar_def is null or v_role_def is null then
    raise exception 'mv_player_radar / mv_player_role_radar not found; nothing to patch';
  end if;

  if position(v_old in v_radar_def) = 0 then
    raise exception
      'expected literal "%" in mv_player_radar and did not find it. '
      'Refusing to drop and recreate the view with an unknown floor.', v_old;
  end if;

  v_radar_def := replace(v_radar_def, v_old, v_new);

  v_radar_def := rtrim(v_radar_def, E' \n\t;');
  v_role_def  := rtrim(v_role_def,  E' \n\t;');

  -- Dependent first.
  drop materialized view public.mv_player_role_radar;
  drop materialized view public.mv_player_radar;

  execute 'create materialized view public.mv_player_radar as ' || v_radar_def;
  execute 'create materialized view public.mv_player_role_radar as ' || v_role_def;
end
$mig$;

-- Indexes and grants do not survive the drop. The unique ones are not
-- optional: REFRESH MATERIALIZED VIEW CONCURRENTLY fails without them, and
-- refresh_all_caches() uses CONCURRENTLY for both.
create unique index mv_player_radar_pk
  on public.mv_player_radar using btree (lens_player_id, competition_code, season_start_year);
create index mv_player_radar_comp_season_pos_idx
  on public.mv_player_radar using btree (competition_code, season_start_year, pos_cat);

create unique index mv_player_role_radar_pk
  on public.mv_player_role_radar using btree (lens_player_id, competition_code, season_start_year);
create index mv_player_role_radar_role_idx
  on public.mv_player_role_radar using btree (competition_code, season_start_year, role);

grant all on public.mv_player_radar      to anon, authenticated, service_role;
grant all on public.mv_player_role_radar to anon, authenticated, service_role;

-- ─────────────────────────────────────────────────────────────────────────
-- 3. Tell callers which floor was applied
-- ─────────────────────────────────────────────────────────────────────────
-- The floor is now a moving number, so the frontend can no longer hardcode it
-- in the copy that explains an empty section. "Needs at least 900 minutes"
-- under a page whose real floor is 180 is worse than saying nothing.
create or replace function public.get_percentile_floor(
  p_competition_code  text,
  p_season_start_year integer
)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $function$
  select public.percentile_minutes_floor(p_competition_code, p_season_start_year);
$function$;

grant execute on function public.get_percentile_floor(text, integer)
  to anon, authenticated, service_role;

refresh materialized view public.mv_player_radar;
refresh materialized view public.mv_player_role_radar;
