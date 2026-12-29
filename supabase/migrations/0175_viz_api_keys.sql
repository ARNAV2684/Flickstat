-- 0175: keys, usage and the render cache for the viz API (docs/VIZ_API_MCP_PLAN.md).
--
-- The API and the MCP connector are free, but every call carries a key, so we
-- know who uses which card, can switch off abuse, and have the usage numbers a
-- paid plan would be decided on.
--
-- api_keys    one live key per signed-in user (regenerating revokes the old
--             one). Only a SHA-256 of the key is stored; the key itself is
--             shown once, when it is made.
-- api_usage   calls per key, day, surface (api / image / mcp) and card.
-- use_api_key checks a key, applies the daily limit and counts the call in
--             one round trip.
-- viz-renders private Storage bucket: rendered PNGs, keyed on the request
--             and the data version (lib/viz/render.ts).
--
-- All service-role only: RLS on with no policies, functions revoked from the
-- public roles. The site reads a user's own key through the server.

create table if not exists public.api_keys (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  key_hash     text not null unique,
  key_prefix   text not null,          -- "fs_ab12", shown on the account page
  created_at   timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);

create unique index if not exists api_keys_one_live_per_user
  on public.api_keys (user_id) where revoked_at is null;

create table if not exists public.api_usage (
  key_id  uuid not null references public.api_keys (id) on delete cascade,
  day     date not null default current_date,
  surface text not null,               -- api | image | mcp
  viz     text not null,               -- card id, or the endpoint for non-card calls
  count   int  not null default 0,
  primary key (key_id, day, surface, viz)
);

alter table public.api_keys enable row level security;
alter table public.api_usage enable row level security;
revoke all on public.api_keys, public.api_usage from anon, authenticated;

create or replace function public.use_api_key(
  p_key_hash text, p_surface text, p_viz text, p_daily_limit int
)
returns table(key_id uuid, allowed boolean, used_today int)
language plpgsql
security definer
set search_path to 'public'
as $function$
#variable_conflict use_column
declare
  v_key uuid;
  v_used int;
begin
  select k.id into v_key from api_keys k where k.key_hash = p_key_hash and k.revoked_at is null;
  if v_key is null then
    return;                            -- no row: unknown or revoked key
  end if;

  select coalesce(sum(u.count), 0)::int into v_used
    from api_usage u where u.key_id = v_key and u.day = current_date;

  if v_used >= p_daily_limit then
    return query select v_key, false, v_used;
    return;
  end if;

  insert into api_usage (key_id, day, surface, viz, count)
  values (v_key, current_date, p_surface, p_viz, 1)
  on conflict (key_id, day, surface, viz) do update set count = api_usage.count + 1;

  update api_keys set last_used_at = now() where id = v_key;

  return query select v_key, true, v_used + 1;
end;
$function$;

revoke all on function public.use_api_key(text, text, text, int) from public, anon, authenticated;

insert into storage.buckets (id, name, public)
values ('viz-renders', 'viz-renders', false)
on conflict (id) do nothing;
