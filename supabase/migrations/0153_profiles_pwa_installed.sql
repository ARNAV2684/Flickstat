-- Profiles — record whether the user has installed the PWA.
--
-- Lives on profiles because that is the one row-per-user table (it extends
-- auth.users), the same reasoning as fpl_manager_id in 0106.
--
-- not null default false: every existing row backfills to false in the same
-- statement, and readers never have to treat null as a third state. "false"
-- means "not seen installed yet", not "confirmed not installed" — the flag is
-- set from the browser, so an install made while signed out, or on a device
-- the user never opens signed in, stays false until they next do.
--
-- Once true it is not expected to flip back. Browsers give no reliable
-- uninstall signal, so this answers "has this user ever installed the app".
--
-- Visibility note: the "profiles readable" policy is `using (true)`, so this
-- column is world-readable like the rest of the row. Acceptable for a boolean
-- that identifies nothing, but deliberate — see 0106 for why hiding a single
-- column would mean re-granting per column.
alter table public.profiles
  add column if not exists pwa_installed boolean not null default false;

comment on column public.profiles.pwa_installed is
  'True once the user has been seen running the installed PWA (or accepting the install prompt) while signed in. Never reset. World-readable via the profiles select policy.';

-- No new grants or policies needed: 0001 (and 0143, which re-states it) grant
-- UPDATE on profiles to authenticated, a table-level grant that covers columns
-- added later, and the "profiles self-update" policy (auth.uid() = id) scopes
-- the write to the caller's own row.
