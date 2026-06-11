-- Public content tables were created with SELECT policies scoped to the `anon`
-- role only. A signed-in browser client uses the `authenticated` role, which
-- those policies don't cover, so with RLS enabled every read returned zero rows
-- for logged-in users: the live match region vanished and team colors fell back
-- to defaults (the prediction-game tables were unaffected — they use `public`).
--
-- These tables are already world-readable (USING (true)), so extending read to
-- `authenticated` changes nothing about privacy; it just restores the access a
-- signed-in visitor should have. This broadens every `anon`-only SELECT policy
-- to `anon, authenticated` and ensures the matching table GRANT exists.
--
-- Convention going forward: public-read tables should use `to anon, authenticated`
-- (or `to public`) from creation so signed-in users aren't locked out.
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and cmd = 'SELECT'
      and roles = '{anon}'::name[]
  loop
    execute format('alter policy %I on %I.%I to anon, authenticated',
                   r.policyname, r.schemaname, r.tablename);
    execute format('grant select on %I.%I to authenticated',
                   r.schemaname, r.tablename);
  end loop;
end $$;
