-- Three small lookups for the FPL band on /compare/[slugA]/[slugB].
--
-- The band renders only when BOTH players are Fantasy Premier League players,
-- and then reads the rich row through get_fpl_replacement_candidates'
-- p_element_ids filter -- the same door fetchBaseline already uses for the
-- dossier. Nothing here duplicates that thirty-column return list.
--
-- Why each of these has to exist:
--
-- 1. get_fpl_elements_by_lens_ids -- THE GATE, and the doorway to everything
--    else. get_fpl_player_pool carries lens_player_id but NOT fpl_element_id,
--    and get_fpl_players_by_element_ids goes the other way. The compare page
--    starts from two lens ids and has no way to reach FPL at all today.
--
--    It returns position_short as well, for two reasons: p_position is a
--    REQUIRED argument of get_fpl_replacement_candidates (no default), and the
--    band's fixture lens is position-flipped -- a GKP/DEF column is read
--    against the opponent's attack, a MID/FWD column against their defence.
--    Both callers would otherwise need a second round trip for a column this
--    one already has in hand.
--
--    FPL's registered position is deliberate: it is what the game PAYS. A
--    converted wing-back is a DEF in FPL and collects clean-sheet points
--    however far forward he actually plays, so the band must never key off
--    our own classifyPosition().
--
-- 2. get_fpl_team_bridge -- 20 rows joining an FPL club to our teams row, so
--    an FPL club can reach our xG tables (get_team_xg_table / form /
--    standings). FPL's own strength_attack_* integers are the alternative and
--    are strictly worse: hand-maintained, rarely updated, never explained. We
--    have measured xG; the proxy should not ship.
--
-- 3. get_fpl_current_event -- the band has no manager and therefore no squad
--    to take a gameweek from, which is where /fantasy/team gets one. Reading
--    it from raw_fpl_events keeps the band off the FPL HTTP API entirely.
--
-- All three are SECURITY DEFINER because raw_fpl_* is RLS-on-with-no-policies
-- (service-role only), and granted to anon + authenticated like every other
-- get_fpl_* read.

-- ─── 1. Lens ids -> FPL elements ─────────────────────────────────────────
create or replace function public.get_fpl_elements_by_lens_ids(
  p_lens_ids uuid[]
)
returns table (
  lens_player_id uuid,
  fpl_element_id integer,
  fpl_code bigint,
  position_short text,
  web_name text
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  -- player_external_ids stores the FPL code (the stable Opta id), never the
  -- season-scoped element id -- see backend/CLAUDE.md, "KEY ON code, NEVER ON
  -- id". The element id is therefore looked up FROM the code, not stored.
  select
    pei.lens_player_id::uuid,
    e.fpl_element_id,
    e.fpl_code,
    et.singular_name_short as position_short,
    e.web_name
  from player_external_ids pei
  join raw_fpl_elements e on e.fpl_code::text = pei.external_id
  join raw_fpl_element_types et on et.element_type = e.element_type
  where pei.provider = 'fpl'
    and pei.lens_player_id = any(p_lens_ids);
$function$;

-- ─── 2. FPL club -> our team ─────────────────────────────────────────────
create or replace function public.get_fpl_team_bridge()
returns table (
  fpl_team_code integer,
  lens_team_id uuid,
  fpl_name text,
  short_name text,
  lens_name text
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  -- The join 0119 already uses for team_colour: provider 'fpl', external_id
  -- holding the club CODE as text (stable across seasons, unlike team id).
  select
    t.fpl_team_code,
    tei.lens_team_id::uuid,
    t.name as fpl_name,
    t.short_name,
    lt.name as lens_name
  from raw_fpl_teams t
  left join team_external_ids tei
    on tei.provider = 'fpl' and tei.external_id = t.fpl_team_code::text
  left join teams lt on lt.lens_team_id = tei.lens_team_id;
$function$;

-- ─── 3. Where the season is ──────────────────────────────────────────────
create or replace function public.get_fpl_current_event()
returns table (
  last_finished integer,
  next_event integer
)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    (select max(event_id) from raw_fpl_events where finished),
    (select min(event_id) from raw_fpl_events where not finished);
$function$;

revoke all on function public.get_fpl_elements_by_lens_ids(uuid[]) from public;
revoke all on function public.get_fpl_team_bridge() from public;
revoke all on function public.get_fpl_current_event() from public;

grant execute on function public.get_fpl_elements_by_lens_ids(uuid[]) to anon, authenticated;
grant execute on function public.get_fpl_team_bridge() to anon, authenticated;
grant execute on function public.get_fpl_current_event() to anon, authenticated;
