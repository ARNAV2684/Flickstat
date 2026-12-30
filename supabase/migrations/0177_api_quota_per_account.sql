-- 0177: the viz API's daily limit counts per ACCOUNT, not per key.
--
-- 0175 summed today's calls for the key being used. A user can make a new
-- key whenever they like (the old one is revoked), so every new key started
-- the day at zero: regenerating was a way round the limit, and a script
-- could keep doing it. The limit is what stops the API being used to copy
-- the data out wholesale, so it now sums today's calls across every key the
-- account has had.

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
  v_user uuid;
  v_used int;
begin
  select k.id, k.user_id into v_key, v_user
    from api_keys k where k.key_hash = p_key_hash and k.revoked_at is null;
  if v_key is null then
    return;                            -- no row: unknown or revoked key
  end if;

  select coalesce(sum(u.count), 0)::int into v_used
    from api_usage u
    join api_keys k on k.id = u.key_id
   where k.user_id = v_user and u.day = current_date;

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

-- The per-account sum reads usage by key and day for all of a user's keys.
create index if not exists api_keys_user_id on public.api_keys (user_id);
