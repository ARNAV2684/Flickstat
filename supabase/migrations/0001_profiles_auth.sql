-- Sprint A — Auth foundation
-- Creates the profiles table (extends auth.users), auto-create trigger, and RLS.
-- See docs/PREDICTION_GAME_SPEC.md §5.1 and §5.7.

-- 1. profiles: one row per auth user, world-readable, self-writable.
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      text unique,                 -- claimed handle, used in /u/[username]
  display_name  text,
  avatar_url    text,
  is_anonymous  boolean not null default false,
  created_at    timestamptz not null default now()
);

comment on table public.profiles is 'Public profile per auth user. Auto-created on signup via on_auth_user_created.';

-- 2. Auto-create a profile row whenever a new auth user is created.
--    security definer so it can insert past RLS; empty search_path is the hardening default.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url, is_anonymous)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    new.raw_user_meta_data ->> 'avatar_url',
    coalesce(new.is_anonymous, false)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Row Level Security: profiles are world-readable; a user updates only their own.
alter table public.profiles enable row level security;

drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable"
  on public.profiles for select
  using (true);

drop policy if exists "profiles self-update" on public.profiles;
create policy "profiles self-update"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 4. Grants (explicit, alongside Supabase default privileges).
grant select on public.profiles to anon, authenticated;
grant update on public.profiles to authenticated;
