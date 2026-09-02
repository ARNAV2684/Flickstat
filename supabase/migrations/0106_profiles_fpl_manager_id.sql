-- Fantasy — link a Fantasy Premier League team to a FlickStat account.
--
-- The fantasy flow needs to know WHICH squad to give suggestions against, and
-- the only stable handle FPL exposes is the entry ("manager") id from
-- fantasy.premierleague.com/entry/<id>/. It lives on profiles because that is
-- the one row-per-user table (there is no separate users table; profiles
-- extends auth.users), and because it is a preference like the favourite
-- league next to it — not an entity of its own.
--
-- bigint, not int: FPL entry ids are ~11M today and the id space is not
-- promised to stay inside int4 forever. Nullable — most accounts never link a
-- team, and the fantasy pages treat null as "not connected yet".
--
-- NOT unique on purpose: one person may sign in with two emails and point both
-- at the same FPL team, and a unique violation there is a confusing dead end
-- for zero benefit. Nothing joins on this column.
--
-- Visibility note: the "profiles readable" policy is `using (true)`, so this
-- column is world-readable like the rest of the row. That is acceptable
-- because an FPL entry id is already public (the entry page is viewable by
-- anyone), but it is a deliberate choice — hiding it would mean revoking
-- anon's table-level SELECT and re-granting per column, since Postgres cannot
-- revoke a single column out of a table-level grant.
alter table public.profiles
  add column if not exists fpl_manager_id bigint;

comment on column public.profiles.fpl_manager_id is
  'Fantasy Premier League entry (manager) id, from fantasy.premierleague.com/entry/<id>/. Null until the user links a team. World-readable via the profiles select policy.';

-- Cheap guard against a 0 / negative id reaching the FPL API, which would
-- 404 rather than fail usefully.
alter table public.profiles
  drop constraint if exists profiles_fpl_manager_id_positive;

alter table public.profiles
  add constraint profiles_fpl_manager_id_positive
  check (fpl_manager_id is null or fpl_manager_id > 0);

-- No new grants or policies needed: 0001 already grants UPDATE on the table to
-- authenticated (table-level grants cover columns added later) and the
-- "profiles self-update" policy (auth.uid() = id) scopes the write to the
-- caller's own row, so a tampered form cannot link someone else's account.
