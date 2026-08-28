-- Close the one table in the schema with row-level security switched off.
--
-- team_analytics_cache was the only table where RLS was disabled. The anon
-- key ships inside the website and anyone can read it out of the browser, so
-- for this table alone that key could read, write and delete at will.
--
-- The contents are derived and regenerable, and nothing in them is private —
-- so this is untidiness rather than a breach. But a stranger could have
-- scribbled into it and corrupted what every team page displays, and the fix
-- costs one line.
--
-- NO POLICY IS ADDED, AND THAT IS THE POINT
--
-- The instinct is that enabling RLS without a policy takes you from "everyone
-- can do everything" to "nobody can read it", breaking whatever renders the
-- cache. That is true for a table clients query directly. This one they do
-- not:
--
--   get_team_analytics()   reads it   — SECURITY DEFINER
--   refresh_all_caches()   writes it  — SECURITY DEFINER
--
-- Both bypass RLS by definition, and the frontend contains no direct query
-- against this table. A read policy would therefore grant public access that
-- nothing asks for, which is the opposite of the intent.
--
-- Verified as anon after applying: get_team_analytics() still returns its
-- full payload, and SELECT on the table returns zero rows.

alter table public.team_analytics_cache enable row level security;

comment on table public.team_analytics_cache is
  'Derived per-team analytics. RLS enabled with NO policy on purpose: the only readers are get_team_analytics() and refresh_all_caches(), both SECURITY DEFINER, which bypass RLS. No client reads this table directly, so a policy would grant access nothing needs. Before this it was the one table in the schema with RLS off, meaning the public anon key could write and delete its contents.';
