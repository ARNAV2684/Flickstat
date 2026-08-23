-- Scale the grade minutes floor to how far the season has actually got.
--
-- The leaderboards and tier list use a flat 900-minute floor. That is right
-- in May and useless in August: after matchday one the maximum anyone has
-- played is 90, so a flat 900 excludes every player in the competition and
-- the grade sections render empty until roughly gameweek ten.
--
-- The floor is therefore a SHARE of the minutes actually available so far,
-- with the flat bar as a ceiling:
--
--   matchday 1   max 90    -> floor 45     (half a season's leader)
--   matchday 10  max 900   -> floor 450
--   matchday 20  max 1800  -> floor 900    (cap reached, flat from here)
--
-- Using max(minutes) as the proxy for season progress rather than counting
-- fixtures: it needs no fixture list, works identically for a 38-game league
-- and a group stage, and is derived from the same rows being filtered.
--
-- The 45-minute absolute minimum stops the very first midweek — where one
-- player might have 90 and everyone else 12 — producing a "leaderboard" of
-- cameos. It is a floor on the floor, not a target.
--
-- KNOWN LIMITATION, found the day this shipped: mv_player_role_radar itself
-- carries a hard 270-minute floor upstream, so a competition-season with no
-- player past 270 minutes has NO ROWS AT ALL and this function has nothing
-- to scale. Early-season grades therefore remain absent rather than merely
-- noisy until players reach roughly three full matches. Fixing that means
-- deciding whether a 90-minute percentile is worth showing, which is a
-- product judgement rather than a bug.

create or replace function public.grade_min_minutes(
  p_competition_code  text,
  p_season_start_year int
)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select greatest(
           45,
           least(
             900,
             floor(coalesce(max(r.minutes), 0) * 0.5)::int
           )
         )
  from public.mv_player_role_radar r
  where r.competition_code  = p_competition_code
    and r.season_start_year = p_season_start_year;
$$;

comment on function public.grade_min_minutes(text, int) is
  'Effective minutes floor for grade leaderboards: half the minutes played by the busiest player, capped at 900 and never below 45. Scales with season progress so grade sections are populated in August instead of empty until winter.';

grant execute on function public.grade_min_minutes(text, int) to anon, authenticated;
