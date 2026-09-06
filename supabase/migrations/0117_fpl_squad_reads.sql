-- FPL squad reads — what /fantasy/team needs and 0109/0110 do not provide.
--
-- Numbered 0117, not 0112: `0106` is used TWICE in this directory
-- (0106_fpl_foundation.sql and 0106_profiles_fpl_manager_id.sql, both applied).
-- Highest number in the tree is 0116. Do not renumber the existing pair.
--
--
-- THE GAP THIS CLOSES.
--
-- A manager's squad arrives from entry/{id}/event/{gw}/picks/ as fifteen bare
-- element ids: {"element":385,"position":1,"multiplier":1,...}. Every read
-- function we have (0109's four, 0110's pool) returns lens_player_id, slug,
-- web_name, photo, badge — and NO FPL identifier of any kind. So there was
-- literally no way to turn a pick into a renderable row: the two halves of the
-- join had no column in common.
--
--
-- ELEMENT ID HERE IS DELIBERATE, AND IS NOT A BREAK WITH THE `code` RULE.
--
-- backend/CLAUDE.md and migration 0106 are emphatic: key on `fpl_code` (the
-- stable Opta person id), never on `fpl_element_id` (reassigned every season,
-- grouped by club, so a stored mapping silently re-points at a different
-- player at the rollover).
--
-- That rule is about STORAGE, and nothing here stores anything. The live picks
-- endpoint speaks element ids and only element ids — it is not our choice — so
-- this function takes them at the boundary and hands `fpl_code` straight back
-- alongside, exactly as scrapers/fpl_history.py already translates
-- `history.element` through raw_fpl_elements on the way in. Callers that
-- persist anything must persist the code.
--
-- Both ids are returned for that reason: the element id so the caller can join
-- its picks array back onto these rows, the code so nothing downstream is
-- tempted to keep the seasonal one.


-- ─── The squad read ─────────────────────────────────────────────────────────
-- Every column get_fpl_player_pool returns, in the same order, plus the two
-- identifiers on the front. Same shape on purpose: a caller can type the pool
-- row once and extend it, rather than maintaining two drifting row types for
-- what is the same player.
--
-- One call for all fifteen picks. The obvious alternative — a scalar function
-- called per player — is fifteen round trips to render one pitch.
--
-- THE IDENTITY JOIN IS LEFT, AND IT MATTERS MORE HERE THAN IN 0110.
-- ~13 FPL players have no canonical row (academy names Transfermarkt does not
-- carry). In a browse list an inner join would quietly shorten a list nobody
-- counts. In a SQUAD it drops a player out of somebody's team and leaves a hole
-- on the pitch — the user's own eleven, rendering as ten. Those rows come back
-- with a null lens_player_id and null slug; the caller renders them unlinked.
--
-- A null or empty array returns zero rows rather than every player, which is
-- the right way round for a filter that exists to narrow.
create or replace function public.get_fpl_players_by_element_ids(
  p_element_ids integer[]
)
returns table (
  fpl_element_id integer, fpl_code bigint,
  lens_player_id uuid, slug text, player_name text, web_name text, photo_url text,
  club text, club_short text, badge_url text,
  position_short text, price numeric,
  total_points integer, form numeric, points_per_game numeric,
  minutes integer, starts integer,
  goals integer, assists integer,
  expected_goals numeric, expected_assists numeric, expected_goal_involvements numeric,
  defensive_contribution integer,
  ownership numeric, transfers_in_event integer, transfers_out_event integer,
  status text, news text, chance_next integer,
  penalties_order integer, freekicks_order integer, corners_order integer,
  next_opponent text, next_is_home boolean, next_difficulty integer
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select e.fpl_element_id, e.fpl_code,
         p.lens_player_id,
         replace(p.normalized_name, ' ', '-'),
         p.name, e.web_name, p.photo_url,
         t.name, t.short_name, tm.badge_url,
         et.singular_name_short,
         -- numeric(4,1), not bare numeric: FPL stores tenths as an integer
         -- (56 = £5.6m) and dividing by 10.0 yields an unconstrained numeric
         -- that carries full float scale into JSON — 5.6000000000000000. See
         -- the note at the top of 0109.
         (e.now_cost / 10.0)::numeric(4,1),
         e.total_points, e.form, e.points_per_game,
         e.minutes, e.starts,
         e.goals_scored, e.assists,
         e.expected_goals, e.expected_assists, e.expected_goal_involvements,
         e.defensive_contribution,
         e.selected_by_percent, e.transfers_in_event, e.transfers_out_event,
         e.status, e.news, e.chance_of_playing_next_round,
         e.penalties_order, e.direct_freekicks_order,
         e.corners_and_indirect_freekicks_order,
         nf.opponent, nf.is_home, nf.difficulty
  from raw_fpl_elements e
  join raw_fpl_teams t on t.fpl_team_code = e.fpl_team_code
  join raw_fpl_element_types et on et.element_type = e.element_type
  left join player_external_ids x
    on x.provider = 'fpl' and x.external_id = e.fpl_code::text
  left join players p on p.lens_player_id = x.lens_player_id
  -- Canonical team, for the badge: FPL ships no artwork of its own.
  left join team_external_ids tx
    on tx.provider = 'fpl' and tx.external_id = e.fpl_team_code::text
  left join teams tm on tm.lens_team_id = tx.lens_team_id
  -- The single next fixture, for parity with the pool. The squad view draws a
  -- three-fixture pill and uses get_fpl_fixture_ticker for it; this stays so
  -- the two row types match and so a caller wanting only "who's next" has it.
  left join lateral (
    select opp.name as opponent,
           (f.team_h_code = e.fpl_team_code) as is_home,
           case when f.team_h_code = e.fpl_team_code
                then f.team_h_difficulty else f.team_a_difficulty end as difficulty
    from raw_fpl_fixtures f
    join raw_fpl_teams opp
      on opp.fpl_team_code = case when f.team_h_code = e.fpl_team_code
                                  then f.team_a_code else f.team_h_code end
    where e.fpl_team_code in (f.team_h_code, f.team_a_code)
      and coalesce(f.finished, false) = false
    order by f.event_id
    limit 1
  ) nf on true
  where e.fpl_element_id = any(p_element_ids)
  -- Deterministic, and in pitch order (GKP, DEF, MID, FWD) so a raw call reads
  -- sensibly. The squad caller re-sorts by its own pick `position` regardless.
  order by et.element_type, e.total_points desc, e.web_name;
$$;


-- ─── Chip catalogue ─────────────────────────────────────────────────────────
-- raw_fpl_chips is RLS-enabled with no policies like every other raw_fpl_
-- table, so a .from() call returns ZERO ROWS RATHER THAN AN ERROR. This is the
-- only route to it.
--
-- EIGHT ROWS, NOT FOUR, and that is the whole reason this reads the table
-- instead of the UI hardcoding a list. Each chip appears twice, once per half:
--
--   wildcard  transfer  GW2-19    wildcard  transfer  GW20-38
--   freehit   transfer  GW2-19    freehit   transfer  GW20-38
--   bboost    team      GW1-19    bboost    team      GW20-38
--   3xc       team      GW1-19    3xc       team      GW20-38
--
-- So a wildcard played in GW8 is spent for the first half and AVAILABLE AGAIN
-- from GW20. Availability is a property of the (chip, window) pair, never of
-- the name alone, and a UI that dims by name is wrong for half the season.
--
-- DERIVE THE HALF FROM start_event, NOT FROM `number`. `number` looks like it
-- should say "first or second instance" and does not — FPL sends 1 on all
-- eight rows (verified). It is returned anyway because it costs nothing and a
-- future season may populate it, but nothing should branch on it today. The
-- windows are the authority: 1-19 and 20-38.
--
-- There is no Assistant Manager chip this season; the table is the authority
-- on what exists, which is the other reason not to hardcode.
create or replace function public.get_fpl_chips()
returns table (
  chip_id integer, name text, chip_type text,
  number integer, start_event integer, stop_event integer
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select c.chip_id, c.name, c.chip_type,
         c.number, c.start_event, c.stop_event
  from raw_fpl_chips c
  order by c.start_event, c.name;
$$;


-- ─── Fixture ticker — four columns added ────────────────────────────────────
-- DROP then CREATE, not CREATE OR REPLACE: Postgres refuses to change a
-- function's return type in place. Both statements are in this one migration,
-- so the function is never missing outside the transaction — but note the drop
-- takes its GRANTs with it, which is why they are re-issued below. Arguments
-- are unchanged, so every existing caller keeps working; the new columns are
-- APPENDED so positional consumers are unaffected too.
--
-- WHY: the squad card's fixture pill needs two things this could not give it.
--
--   1. A CODE TO JOIN ON. The ticker identified a club only by `name`, so a
--      caller holding a squad had to match club names as strings. Three naming
--      conventions are already in play across this codebase and none agree
--      (matches.home_team "Spurs", teams.name "Tottenham Hotspur",
--      raw_fpl_teams.name "Spurs") — that mismatch is exactly what made the
--      FPL fixture bridge match 60 of 380 until it was rewritten to resolve
--      both sides to ids. Handing back fpl_team_code stops the same bug being
--      reinvented one layer up.
--
--   2. THE OPPONENT'S SHORT NAME. The pill renders "COV mun SUN" — three
--      letters, case carrying home/away. `opponent` is the full club name, so
--      every caller would be re-deriving an abbreviation, and inconsistently.
--
-- `finished` comes along because a "next three fixtures" pill has to know
-- which of the rows in its window have already been played, and inferring that
-- from kickoff_time against now() is a worse answer than the column FPL
-- already gives us.
drop function if exists public.get_fpl_fixture_ticker(integer, integer);

create function public.get_fpl_fixture_ticker(
  p_from_event integer default null,
  p_to_event   integer default null
)
returns table (
  club text, short_name text, event_id integer,
  opponent text, is_home boolean, difficulty integer,
  kickoff_time timestamptz,
  fpl_team_code integer, opponent_code integer, opponent_short text,
  finished boolean
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  with bounds as (
    select coalesce(p_from_event,
             (select min(event_id) from raw_fpl_events where coalesce(finished,false) = false)
           ) as lo,
           coalesce(p_to_event,
             coalesce(p_from_event,
               (select min(event_id) from raw_fpl_events where coalesce(finished,false) = false)
             ) + 5
           ) as hi
  )
  select t.name, t.short_name, f.event_id,
         opp.name,
         (f.team_h_code = t.fpl_team_code),
         case when f.team_h_code = t.fpl_team_code
              then f.team_h_difficulty else f.team_a_difficulty end,
         f.kickoff_time,
         t.fpl_team_code, opp.fpl_team_code, opp.short_name,
         coalesce(f.finished, false)
  from raw_fpl_fixtures f
  cross join bounds b
  join raw_fpl_teams t on t.fpl_team_code in (f.team_h_code, f.team_a_code)
  join raw_fpl_teams opp
    on opp.fpl_team_code = case when f.team_h_code = t.fpl_team_code
                                then f.team_a_code else f.team_h_code end
  where f.event_id between b.lo and b.hi
  order by t.name, f.event_id;
$$;


-- ─── Grants ─────────────────────────────────────────────────────────────────
-- BOTH roles, every time. Granting only anon is what made every signed-in user
-- see zero rows until migration 0016 went round fixing it — and this page is
-- reachable ONLY when signed in, so an anon-only grant here would fail for
-- 100% of its actual traffic while testing fine in an incognito window.
grant execute on function public.get_fpl_players_by_element_ids(integer[]) to anon, authenticated;
grant execute on function public.get_fpl_chips()                           to anon, authenticated;
grant execute on function public.get_fpl_fixture_ticker(integer, integer)  to anon, authenticated;
