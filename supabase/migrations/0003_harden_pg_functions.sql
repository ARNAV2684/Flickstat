-- Sprint B hardening — resolve security-advisor lints on the prediction functions.

-- 1. Pin search_path on pg_set_updated_at (lint 0011 function_search_path_mutable).
create or replace function public.pg_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. These are trigger-only SECURITY DEFINER functions. They must not be invokable
--    via PostgREST RPC by API roles (lint 0028 anon_security_definer_function_executable).
--    Revoking EXECUTE is safe: triggers still fire as the table owner.
revoke execute on function public.pg_enforce_lock() from anon, authenticated, public;
revoke execute on function public.handle_new_user() from anon, authenticated, public;
revoke execute on function public.pg_set_updated_at() from anon, authenticated, public;
