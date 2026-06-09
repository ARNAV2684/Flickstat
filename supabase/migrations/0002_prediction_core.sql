-- Sprint B — Prediction game core data model
-- Tables: pg_match_windows, pg_entries, pg_items, pg_actuals
-- Plus RLS, the server-side kickoff lock, the leaderboard view, and seeded windows.
-- See docs/PREDICTION_GAME_SPEC.md §5–§7.

-- =====================================================================
-- 1. Tables
-- =====================================================================

-- Per-match timing config. match_no is the natural key (matches the
-- /worldcup/match/[match_no] route); wc_match_id links to wc_matches for integrity.
create table if not exists public.pg_match_windows (
  match_no            int primary key,
  wc_match_id         uuid not null unique references public.wc_matches(lens_wc_match_id) on delete cascade,
  kickoff_at          timestamptz not null,   -- the hard lock for ALL dimensions
  lineups_released_at timestamptz,            -- gates lineup-only dimensions (pass links, formation)
  predictions_open    boolean not null default true
);

-- One row per (user, match).
create table if not exists public.pg_entries (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  match_no         int  not null references public.pg_match_windows(match_no),
  banker_dimension text,                                    -- which dimension is doubled
  status           text not null default 'draft' check (status in ('draft','locked','scored')),
  total_score      numeric,
  submitted_at     timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (user_id, match_no)
);
create index if not exists pg_entries_match_no_idx on public.pg_entries(match_no);
create index if not exists pg_entries_user_idx on public.pg_entries(user_id);

-- One row per (entry, dimension) — granular for per-dimension accuracy / specialist titles.
create table if not exists public.pg_items (
  id        uuid primary key default gen_random_uuid(),
  entry_id  uuid not null references public.pg_entries(id) on delete cascade,
  dimension text not null check (dimension in
    ('shot_map','pass_links','territory','possession','shots_on_target','formation')),
  payload   jsonb not null,   -- the user's prediction (shape depends on dimension)
  score     numeric,          -- 0..100, filled by the scorer
  max_score numeric,          -- 100, or 200 when banker
  unique (entry_id, dimension)
);
create index if not exists pg_items_entry_idx on public.pg_items(entry_id);

-- Real post-match values, written by the scoring job (service role) on results release.
create table if not exists public.pg_actuals (
  match_no   int  not null references public.pg_match_windows(match_no),
  dimension  text not null,
  actual     jsonb not null,
  created_at timestamptz not null default now(),
  primary key (match_no, dimension)
);

-- =====================================================================
-- 2. updated_at maintenance
-- =====================================================================
create or replace function public.pg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists pg_entries_set_updated_at on public.pg_entries;
create trigger pg_entries_set_updated_at
  before update on public.pg_entries
  for each row execute function public.pg_set_updated_at();

-- =====================================================================
-- 3. Server-side kickoff lock (belt-and-braces alongside RLS)
--    End-user writes after kickoff are rejected. Service-role writes
--    (scoring, which has no auth.uid()) are allowed so results can post.
-- =====================================================================
create or replace function public.pg_enforce_lock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match_no int;
  ko timestamptz;
begin
  -- No JWT user (service role / scoring job) → skip the lock.
  if (select auth.uid()) is null then
    return new;
  end if;

  if tg_table_name = 'pg_entries' then
    v_match_no := new.match_no;
  else
    select e.match_no into v_match_no from public.pg_entries e where e.id = new.entry_id;
  end if;

  select w.kickoff_at into ko from public.pg_match_windows w where w.match_no = v_match_no;

  if ko is not null and now() >= ko then
    raise exception 'Predictions for match % are locked (kickoff passed).', v_match_no
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

drop trigger if exists pg_entries_lock on public.pg_entries;
create trigger pg_entries_lock
  before insert or update on public.pg_entries
  for each row execute function public.pg_enforce_lock();

drop trigger if exists pg_items_lock on public.pg_items;
create trigger pg_items_lock
  before insert or update on public.pg_items
  for each row execute function public.pg_enforce_lock();

-- =====================================================================
-- 4. Row Level Security
-- =====================================================================

-- Windows: world-readable (open/close times), no user writes.
alter table public.pg_match_windows enable row level security;
drop policy if exists "windows readable" on public.pg_match_windows;
create policy "windows readable" on public.pg_match_windows for select using (true);

-- Entries: a user manages only their own, only before kickoff.
-- Readable by self always, and by anyone once scored (for the leaderboard / overlays).
alter table public.pg_entries enable row level security;

drop policy if exists "entries readable own or scored" on public.pg_entries;
create policy "entries readable own or scored" on public.pg_entries for select
  using ((select auth.uid()) = user_id or status = 'scored');

drop policy if exists "entries insert own before lock" on public.pg_entries;
create policy "entries insert own before lock" on public.pg_entries for insert
  with check (
    (select auth.uid()) = user_id
    and now() < (select w.kickoff_at from public.pg_match_windows w where w.match_no = match_no)
  );

drop policy if exists "entries update own before lock" on public.pg_entries;
create policy "entries update own before lock" on public.pg_entries for update
  using (
    (select auth.uid()) = user_id
    and status = 'draft'
    and now() < (select w.kickoff_at from public.pg_match_windows w where w.match_no = match_no)
  )
  with check ((select auth.uid()) = user_id);

drop policy if exists "entries delete own before lock" on public.pg_entries;
create policy "entries delete own before lock" on public.pg_entries for delete
  using (
    (select auth.uid()) = user_id
    and now() < (select w.kickoff_at from public.pg_match_windows w where w.match_no = match_no)
  );

-- Items: access inherited via the parent entry.
alter table public.pg_items enable row level security;

drop policy if exists "items readable own or scored" on public.pg_items;
create policy "items readable own or scored" on public.pg_items for select
  using (exists (
    select 1 from public.pg_entries e
    where e.id = entry_id and ((select auth.uid()) = e.user_id or e.status = 'scored')
  ));

drop policy if exists "items insert own before lock" on public.pg_items;
create policy "items insert own before lock" on public.pg_items for insert
  with check (exists (
    select 1 from public.pg_entries e
    join public.pg_match_windows w on w.match_no = e.match_no
    where e.id = entry_id and e.user_id = (select auth.uid()) and now() < w.kickoff_at
  ));

drop policy if exists "items update own before lock" on public.pg_items;
create policy "items update own before lock" on public.pg_items for update
  using (exists (
    select 1 from public.pg_entries e
    join public.pg_match_windows w on w.match_no = e.match_no
    where e.id = entry_id and e.user_id = (select auth.uid()) and e.status = 'draft' and now() < w.kickoff_at
  ));

drop policy if exists "items delete own before lock" on public.pg_items;
create policy "items delete own before lock" on public.pg_items for delete
  using (exists (
    select 1 from public.pg_entries e
    join public.pg_match_windows w on w.match_no = e.match_no
    where e.id = entry_id and e.user_id = (select auth.uid()) and now() < w.kickoff_at
  ));

-- Actuals: world-readable (results), writes are service-role only (no write policy).
alter table public.pg_actuals enable row level security;
drop policy if exists "actuals readable" on public.pg_actuals;
create policy "actuals readable" on public.pg_actuals for select using (true);

-- =====================================================================
-- 5. Grants
-- =====================================================================
grant select on public.pg_match_windows to anon, authenticated;
grant select on public.pg_entries to anon;             -- scored rows only (via RLS)
grant select, insert, update, delete on public.pg_entries to authenticated;
grant select on public.pg_items to anon;               -- scored rows only (via RLS)
grant select, insert, update, delete on public.pg_items to authenticated;
grant select on public.pg_actuals to anon, authenticated;

-- =====================================================================
-- 6. Leaderboard view (security_invoker so it honours the RLS above)
-- =====================================================================
create or replace view public.pg_leaderboard
with (security_invoker = on) as
select
  e.user_id,
  count(distinct e.match_no)              as matches_played,
  coalesce(sum(e.total_score), 0)         as total_points,
  round(avg(i.score)::numeric, 1)         as tactical_accuracy
from public.pg_entries e
join public.pg_items i on i.entry_id = e.id
where e.status = 'scored'
group by e.user_id;

grant select on public.pg_leaderboard to anon, authenticated;

-- =====================================================================
-- 7. Seed windows from the live fixture list (idempotent)
-- =====================================================================
insert into public.pg_match_windows (match_no, wc_match_id, kickoff_at)
select match_no, lens_wc_match_id, kickoff_utc
from public.wc_matches
where match_no is not null and kickoff_utc is not null
on conflict (match_no) do update
  set wc_match_id = excluded.wc_match_id,
      kickoff_at  = excluded.kickoff_at;
