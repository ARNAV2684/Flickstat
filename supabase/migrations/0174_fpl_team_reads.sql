-- /fantasy/team reads finished gameweeks from our tables instead of FPL.
--
-- 0151 has been saving linked managers' squads, points and transfers, but
-- nothing in the frontend could read them, and two things the page shows were
-- never saved: how each player's points were earned, and the names in the bar
-- at the top. This adds those and the functions the page reads through.
--
-- THE GAMEWEEK BEING PLAYED IS NOT HERE. scrapers/fpl_managers.py saves a
-- gameweek once its points are final; until then the page asks FPL.


-- ─── Names ──────────────────────────────────────────────────────────────────
-- One row per manager per season already, so the team name is kept season by
-- season. FPL only serves the current name, so earlier seasons cannot be
-- filled in.
--
-- manager_name is a person's name. It is here and NOT on profiles because the
-- "profiles readable" policy makes every column there world-readable.
alter table public.fpl_manager_seasons
  add column if not exists team_name    text,
  add column if not exists manager_name text;

comment on column public.fpl_manager_seasons.manager_name is
  'Personal data. Cleared by trigger when no profile links this manager any more.';


-- ─── Player points per gameweek ─────────────────────────────────────────────
-- FPL's event/{gw}/live payload, reduced, written once when the gameweek is
-- final. raw_fpl_element_history has the same totals per match but not
-- `explain`, which is what the points breakdown on a player card is built from.
--
-- Every player FPL lists, including those who did not play: a 0 and "we have
-- no row" are different things on the page.
create table if not exists public.fpl_player_gameweeks (
  fpl_code           bigint      not null,
  scraped_at         timestamptz not null default now(),
  season_start_year  smallint    not null,
  event              smallint    not null,
  minutes            smallint    not null,
  points             smallint    not null,
  bonus              smallint    not null,
  bps                smallint    not null,
  explain            jsonb       not null,
  primary key (season_start_year, event, fpl_code)
);

comment on table public.fpl_player_gameweeks is
  'Final FPL points per player per gameweek, with FPL''s own breakdown. Written once by scrapers/fpl_managers.py.';

-- Same as the 0151 tables: RLS with no policies, and no public SELECT (0152).
alter table public.fpl_player_gameweeks enable row level security;
revoke all on public.fpl_player_gameweeks from anon, authenticated;


-- ─── Forget the manager name when the team is disconnected ──────────────────
-- Covers unlinking, relinking to another team and deleting the account. Two
-- profiles may link the same team (0106), so the name stays while one does.
create or replace function public.fpl_forget_manager_name()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if not exists (
    select 1 from profiles p where p.fpl_manager_id = old.fpl_manager_id
  ) then
    update fpl_manager_seasons
       set manager_name = null
     where manager_id = old.fpl_manager_id
       and manager_name is not null;
  end if;
  return null;
end;
$function$;

revoke all on function public.fpl_forget_manager_name() from public, anon, authenticated;

drop trigger if exists fpl_forget_manager_name on public.profiles;
create trigger fpl_forget_manager_name
  after update of fpl_manager_id or delete on public.profiles
  for each row
  when (old.fpl_manager_id is not null)
  execute function public.fpl_forget_manager_name();


-- ─── Reads that are the same for everyone ───────────────────────────────────
-- is_current / is_next are left out on purpose. Our copy is taken nightly, so
-- they are wrong from a deadline until the next run; the page works them out
-- from deadline_time.
create or replace function public.get_fpl_gameweeks()
returns table (
  event_id integer, name text, deadline_time timestamptz,
  finished boolean, data_checked boolean,
  average_entry_score integer, highest_score integer
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select e.event_id, e.name, e.deadline_time,
         coalesce(e.finished, false), coalesce(e.data_checked, false),
         e.average_entry_score, e.highest_score
  from raw_fpl_events e
  where e.season_start_year = fpl_current_season()
  order by e.event_id;
$$;

-- fpl_element_id is this season's id, which is what a squad's picks use. Empty
-- for a gameweek that has not been saved.
create or replace function public.get_fpl_player_points(p_event integer)
returns table (
  fpl_element_id integer, minutes smallint, points smallint,
  bonus smallint, bps smallint, explain jsonb
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select e.fpl_element_id, g.minutes, g.points, g.bonus, g.bps, g.explain
  from fpl_player_gameweeks g
  join raw_fpl_elements e on e.fpl_code = g.fpl_code
  where g.season_start_year = fpl_current_season()
    and g.event = p_event
  order by e.fpl_element_id;
$$;


-- ─── Reads about the signed-in user's own team ──────────────────────────────
-- NO MANAGER ID ARGUMENT, so there is nothing to tamper with: the team comes
-- from the caller's own profile. This is the RPC route 0152 asked for instead
-- of a grant on the tables.

-- Newest season first.
create or replace function public.get_my_fpl_manager()
returns table (
  manager_id bigint, season_start_year smallint,
  team_name text, manager_name text
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select s.manager_id, s.season_start_year, s.team_name, s.manager_name
  from profiles p
  join fpl_manager_seasons s on s.manager_id = p.fpl_manager_id
  where p.id = auth.uid()
  order by s.season_start_year desc;
$$;

-- This season's saved gameweeks, oldest first. The squad arrays are in slot
-- order (12-15 are the bench), as stored.
create or replace function public.get_my_fpl_gameweeks()
returns table (
  manager_id bigint, event smallint,
  points smallint, total_points integer, gw_rank integer, overall_rank integer,
  points_on_bench smallint, bank smallint, team_value smallint,
  event_transfers smallint, transfers_cost smallint, active_chip text,
  captain_slot smallint, vice_slot smallint, multipliers smallint[],
  element_ids integer[], element_types integer[]
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select g.manager_id, g.event,
         g.points, g.total_points, g.gw_rank, g.overall_rank,
         g.points_on_bench, g.bank, g.team_value,
         g.event_transfers, g.transfers_cost, g.active_chip,
         g.captain_slot, g.vice_slot, g.multipliers,
         squad.element_ids, squad.element_types
  from profiles p
  join fpl_manager_gameweeks g on g.manager_id = p.fpl_manager_id
  cross join lateral (
    select array_agg(e.fpl_element_id order by k.slot) as element_ids,
           array_agg(e.element_type   order by k.slot) as element_types
    from unnest(g.pick_codes) with ordinality as k(code, slot)
    left join raw_fpl_elements e on e.fpl_code = k.code
  ) squad
  where p.id = auth.uid()
    and g.season_start_year = fpl_current_season()
  order by g.event;
$$;

create or replace function public.get_my_fpl_transfers()
returns table (
  event smallint, transfer_time timestamptz,
  element_in integer, element_out integer,
  price_in smallint, price_out smallint
)
language sql stable security definer set search_path to 'public', 'pg_temp'
as $$
  select t.event, t.transfer_time,
         i.fpl_element_id, o.fpl_element_id,
         t.price_in, t.price_out
  from profiles p
  join fpl_manager_transfers t on t.manager_id = p.fpl_manager_id
  left join raw_fpl_elements i on i.fpl_code = t.code_in
  left join raw_fpl_elements o on o.fpl_code = t.code_out
  where p.id = auth.uid()
    and t.season_start_year = fpl_current_season()
  -- Newest first, as FPL returns them: transfers confirmed together are only
  -- microseconds apart, and the page keeps the order it was given for those.
  order by t.transfer_time desc;
$$;


-- ─── Grants ─────────────────────────────────────────────────────────────────
-- Postgres lets everyone execute a new function, so the private ones have to
-- be closed explicitly.
grant execute on function public.get_fpl_gameweeks()            to anon, authenticated;
grant execute on function public.get_fpl_player_points(integer) to anon, authenticated;

revoke all on function public.get_my_fpl_manager()   from public, anon;
revoke all on function public.get_my_fpl_gameweeks() from public, anon;
revoke all on function public.get_my_fpl_transfers() from public, anon;
grant execute on function public.get_my_fpl_manager()   to authenticated;
grant execute on function public.get_my_fpl_gameweeks() to authenticated;
grant execute on function public.get_my_fpl_transfers() to authenticated;
