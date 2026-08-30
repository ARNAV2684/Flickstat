-- Give the player page a season to be scoped to, and a list to switch between.
--
-- THE PROBLEM THESE TWO FUNCTIONS EXIST TO FIX
--
-- Nine of the player page's RPCs read raw_whoscored_events_players with no
-- season filter at all: the shot map, heatmap, pass map, defensive actions,
-- touch events, event stats, appearance stats, goalkeeper events and long
-- balls. That table holds every season we have ever scraped.
--
--   EPL    2025/26   576,430 events   380 matches
--   EPL    2026/27    15,462 events    10 matches
--   LALIGA 2026/27    24,317 events    16 matches
--
-- So a Premier League player's shot map has been a two-season composite in
-- which last season outnumbers this one 38 to 1. Salah's page shows 68 shots
-- and 1,515 events, all of them from 2025/26, presented as if they were
-- current. Nothing says which season you are looking at, because until now
-- there was no such thing as "which season" on that page.
--
-- WHY A HELPER RATHER THAN A DEFAULT ARGUMENT PER RPC
--
-- The obvious shape is `p_season_start_year integer default null` on each
-- function with `(p_season is null or e.season_start_year = p_season)`. That
-- is fail-DANGEROUS: null means unscoped, so any caller that forgets the
-- argument silently gets today's bug back, and it looks like working code.
--
-- player_default_scope() inverts that. Null means "this player's most recent
-- season", so the unscoped result is unreachable — the worst a forgetful
-- caller gets is the right answer for the wrong season, which is visible,
-- rather than two seasons blended, which is not.

-- ---------------------------------------------------------------------------
-- Every (competition, season) a player actually has data for.
--
-- Drives the profile's season switcher, so it must not offer a season that
-- would render an empty page. It unions both providers because they answer
-- different halves of the page: WhoScored events drive every visualisation,
-- Understat profiles drive the header stat line. A player can have one
-- without the other -- an Understat-only record has no shot map but does have
-- goals and xG -- and either is reason enough to offer the season.
--
-- Note this is keyed on (competition, season), not season alone. A player who
-- moved leagues between seasons has two different competitions in the list,
-- and the switcher needs to carry the competition with the year or the page
-- would ask La Liga for a Premier League season.
-- ---------------------------------------------------------------------------

create or replace function public.get_player_seasons(p_lens_player_id uuid)
returns table(
  competition_code text,
  competition_name text,
  season_start_year integer,
  season_label text,
  matches integer,
  events bigint,
  has_events boolean
)
language sql
stable security definer
set search_path to 'public'
set statement_timeout to '15s'
as $function$
  with ws as (
    select e.competition_code, e.season_start_year,
           count(distinct e.match_id_ws)::int as matches,
           count(*)::bigint as events
    from player_external_ids pe
    join raw_whoscored_events_players e on e.player_id_ws = pe.external_id
    where pe.provider = 'whoscored' and pe.lens_player_id = p_lens_player_id
    group by 1, 2
  ),
  us as (
    select up.competition_code, up.season_start_year,
           coalesce(up.games_us, 0)::int as matches
    from player_external_ids pe
    join raw_understat_player_profiles up on up.player_id_us = pe.external_id
    where pe.provider = 'understat' and pe.lens_player_id = p_lens_player_id
  ),
  merged as (
    select coalesce(w.competition_code, u.competition_code)   as competition_code,
           coalesce(w.season_start_year, u.season_start_year) as season_start_year,
           -- Appearances disagree between providers (Understat counts league
           -- games, WhoScored counts matches we hold events for). Take the
           -- larger: it is the honest "this season is worth opening" signal.
           greatest(coalesce(w.matches, 0), coalesce(u.matches, 0))::int as matches,
           coalesce(w.events, 0)::bigint as events
    from ws w
    full join us u
      on u.competition_code = w.competition_code
     and u.season_start_year = w.season_start_year
  )
  select m.competition_code,
         coalesce(c.name, m.competition_code) as competition_name,
         m.season_start_year,
         -- "2026/27" from the start year, rather than joining seasons, so a
         -- competition-season row we have not created yet still labels right.
         m.season_start_year || '/' || right((m.season_start_year + 1)::text, 2) as season_label,
         m.matches,
         m.events,
         m.events > 0 as has_events
  from merged m
  left join competitions c on c.code = m.competition_code
  where m.competition_code is not null
    and m.season_start_year is not null
  order by m.season_start_year desc, m.events desc, m.competition_code;
$function$;

-- ---------------------------------------------------------------------------
-- The (competition, season) a player page defaults to.
--
-- Most recent season first, and within a season the competition the player
-- actually played most in -- which is what makes a mid-season transfer
-- between two covered leagues resolve to the right side.
-- ---------------------------------------------------------------------------

create or replace function public.player_default_scope(p_lens_player_id uuid)
returns table(competition_code text, season_start_year integer)
language sql
stable security definer
set search_path to 'public'
as $function$
  select s.competition_code, s.season_start_year
  from get_player_seasons(p_lens_player_id) s
  order by s.season_start_year desc, s.events desc, s.matches desc
  limit 1;
$function$;

grant execute on function public.get_player_seasons(uuid)   to anon, authenticated;
grant execute on function public.player_default_scope(uuid) to anon, authenticated;
