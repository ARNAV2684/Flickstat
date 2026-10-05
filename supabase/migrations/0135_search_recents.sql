-- Search — recent searches for signed-in users.
--
-- The desktop search palette (frontend/components/search/search-modal.tsx)
-- keeps a short "Recent" list. Signed-out visitors keep it in localStorage;
-- signed-in users keep it HERE ONLY, so it follows them across devices and
-- browsers. The modal never writes a signed-in user's picks to localStorage.
--
-- `item` is a snapshot of the row exactly as the modal rendered it (the
-- SearchRowItem shape: name, href, image, badge, colour, subtitle), not a
-- foreign key into players/teams. A recent is a record of what the user
-- clicked, and re-resolving it would need a lookup across two tables plus the
-- WC pipeline for one convenience list. The cost is that a player who moves
-- club shows the old badge until they are picked again — the same trade the
-- localStorage list already makes.
--
-- One row per (user, kind, item): picking something again bumps searched_at
-- rather than adding a duplicate, and the trigger below keeps only the newest
-- RECENT_MAX (7, matching the modal) per user.

create table if not exists public.search_recents (
  user_id      uuid        not null references auth.users(id) on delete cascade,
  kind         text        not null check (kind in ('player', 'team')),
  item_id      text        not null,
  item         jsonb       not null,
  searched_at  timestamptz not null default now(),
  primary key (user_id, kind, item_id),
  -- The snapshot is client-written. Rows are only ever readable by their
  -- owner, but an internal href is still the one thing worth enforcing: the
  -- modal renders it as a link.
  constraint search_recents_href_internal
    check (item ->> 'href' like '/%' and item ->> 'href' not like '//%')
);

comment on table public.search_recents is
  'Recent desktop-search picks per signed-in user (newest 7 kept). item is a render snapshot of the search row, not a reference.';

create index if not exists search_recents_user_recent_idx
  on public.search_recents (user_id, searched_at desc);

-- Keep the newest 7 per user. Runs as the invoker, so the delete goes through
-- the self-delete policy below and can only ever touch the caller's rows.
create or replace function public.trim_search_recents()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.search_recents r
  where r.user_id = new.user_id
    and (r.kind, r.item_id) not in (
      select k.kind, k.item_id
      from public.search_recents k
      where k.user_id = new.user_id
      order by k.searched_at desc
      limit 7
    );
  return null;
end;
$$;

drop trigger if exists search_recents_trim on public.search_recents;
create trigger search_recents_trim
  after insert or update on public.search_recents
  for each row execute function public.trim_search_recents();

-- RLS: private to the owner, in every direction. No anon access at all.
alter table public.search_recents enable row level security;

drop policy if exists "search recents select own" on public.search_recents;
create policy "search recents select own"
  on public.search_recents for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "search recents insert own" on public.search_recents;
create policy "search recents insert own"
  on public.search_recents for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "search recents update own" on public.search_recents;
create policy "search recents update own"
  on public.search_recents for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "search recents delete own" on public.search_recents;
create policy "search recents delete own"
  on public.search_recents for delete
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.search_recents from anon;
grant select, insert, update, delete on public.search_recents to authenticated;
