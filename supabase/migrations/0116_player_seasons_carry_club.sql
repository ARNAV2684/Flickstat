-- Say which club a season's stats were earned at.
--
-- A player page shows ONE identity and ONE season's numbers, and until now
-- nothing connected the two. Gabriel Jesus reads "Gabriel Jesus · FC
-- Barcelona" in the header and "3 goals, 14 matches" immediately beneath it.
-- Both are true and the pairing is not: those are Arsenal's numbers from
-- 2025/26, and he has no 2026/27 row at all, so the only data we hold for him
-- is from a club he has left. Nothing on the page said so.
--
-- It is not a one-off. Comparing each player's newest data season to their
-- current Transfermarkt club BY CANONICAL TEAM ID:
--
--     newest season   players   moved club since
--     2025/26             257                72
--     2026/27             757                 9
--
-- The 72 are the Gabriel Jesus shape — everything on their page belongs to a
-- former club. The 9 moved mid-season and have a current-season row as well.
--
-- WHY THE COMPARISON IS BY ID AND NOT BY NAME. Understat writes "Brentford",
-- "Alaves", "Atletico Madrid"; our teams table holds "Brentford FC",
-- "Deportivo Alavés", "Atlético de Madrid". A string comparison called 532 of
-- 730 players transferred, which is nonsense — it was measuring two naming
-- conventions, not two clubs. Resolving through team_external_ids first cuts
-- that to 9. Any check the frontend does has to start from an id.
--
-- So this returns the season's club as the CANONICAL teams.name, already
-- resolved, and NULL when it cannot be resolved (74 Understat team strings
-- have no mapping — a separate gap, mostly newly promoted sides). Null rather
-- than the raw provider string on purpose: the caller compares this against
-- the header's club to decide whether to warn a reader, and an unresolved
-- name would reintroduce exactly the false positives above. Better to say
-- nothing than to tell someone their player has transferred because two feeds
-- spell a club differently.
--
-- DROP before CREATE because the RETURNS TABLE shape changes. CREATE OR
-- REPLACE cannot alter a function's return type, and the error it gives
-- ("cannot change return type of existing function") is at least loud — the
-- argument-list version of this mistake is the one that silently creates a
-- second overload and fails later with "function is not unique".
drop function if exists public.get_player_seasons(uuid);

create function public.get_player_seasons(p_lens_player_id uuid)
returns table(
  competition_code  text,
  competition_name  text,
  season_start_year integer,
  season_label      text,
  matches           integer,
  events            bigint,
  has_events        boolean,
  team_name         text
)
language sql
stable
security definer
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
           coalesce(up.games_us, 0)::int as matches,
           up.team_name_us
    from player_external_ids pe
    join raw_understat_player_profiles up on up.player_id_us = pe.external_id
    where pe.provider = 'understat' and pe.lens_player_id = p_lens_player_id
  ),
  -- WhoScored's own profile row, as the fallback club for a season Understat
  -- has no row for. Distinct on minutes so a player listed twice in a season
  -- resolves to the club he actually played for.
  wsp as (
    select distinct on (wp.competition_code, wp.season_start_year)
           wp.competition_code, wp.season_start_year, wp.team_name_ws
    from player_external_ids pe
    join raw_whoscored_player_profiles wp on wp.player_id_ws = pe.external_id
    where pe.provider = 'whoscored' and pe.lens_player_id = p_lens_player_id
    order by wp.competition_code, wp.season_start_year, wp.team_name_ws
  ),
  merged as (
    select coalesce(w.competition_code, u.competition_code)   as competition_code,
           coalesce(w.season_start_year, u.season_start_year) as season_start_year,
           greatest(coalesce(w.matches, 0), coalesce(u.matches, 0))::int as matches,
           coalesce(w.events, 0)::bigint as events,
           u.team_name_us
    from ws w
    full join us u
      on u.competition_code = w.competition_code
     and u.season_start_year = w.season_start_year
  )
  select m.competition_code,
         coalesce(c.name, m.competition_code) as competition_name,
         m.season_start_year,
         m.season_start_year || '/' || right((m.season_start_year + 1)::text, 2) as season_label,
         m.matches,
         m.events,
         m.events > 0 as has_events,
         -- Canonical name, or nothing. Understat is preferred because its
         -- season row is per competition-season; WhoScored's profile fills in
         -- where Understat has none.
         coalesce(tu.name, tw.name) as team_name
  from merged m
  left join competitions c on c.code = m.competition_code
  left join wsp on wsp.competition_code = m.competition_code
                and wsp.season_start_year = m.season_start_year
  left join team_external_ids teu
    on teu.provider = 'understat' and lower(teu.external_id) = lower(m.team_name_us)
  left join teams tu on tu.lens_team_id = teu.lens_team_id
  left join team_external_ids tew
    on tew.provider = 'whoscored' and tew.external_id = wsp.team_name_ws
  left join teams tw on tw.lens_team_id = tew.lens_team_id
  where m.competition_code is not null
    and m.season_start_year is not null
  order by m.season_start_year desc, m.events desc, m.competition_code;
$function$;

grant execute on function public.get_player_seasons(uuid)
  to anon, authenticated, service_role;
