-- 0179: the viz API's daily limit holds under parallel calls.
--
-- use_api_key (0177) read the account's calls today, compared them with the
-- limit, then recorded the new call. Nothing stopped two calls doing that at
-- once: fire 50 in parallel at 95 used and every one reads 95, every one is
-- allowed, and the account ends the day at 145 against a limit of 100. A
-- script could use that to pull far more than the limit allows.
--
-- Now each call first takes a transaction lock on its ACCOUNT (not its key,
-- since the limit is per account), so calls from one account are counted one
-- at a time. Calls from different accounts never wait on each other. The
-- lock is released when the call's transaction ends, so a call that errors
-- holds nothing.
--
-- Otherwise unchanged from 0177.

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

  -- One account's calls are counted one at a time.
  perform pg_advisory_xact_lock(hashtextextended('flickstat_api_quota:' || v_user::text, 0));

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
