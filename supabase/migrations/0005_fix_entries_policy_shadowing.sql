-- Fix: the entries RLS subqueries used a bare `match_no`, which Postgres binds
-- to the subquery's own table (w.match_no = w.match_no) → matches all 104 windows
-- → scalar subquery returns >1 row → "more than one row returned by a subquery".
-- Qualify as pg_entries.match_no so it refers to the target row.

drop policy if exists "entries insert own before lock" on public.pg_entries;
create policy "entries insert own before lock" on public.pg_entries for insert
  with check (
    (select auth.uid()) = user_id
    and now() < (
      select w.kickoff_at from public.pg_match_windows w
      where w.match_no = pg_entries.match_no
    )
  );

drop policy if exists "entries update own before lock" on public.pg_entries;
create policy "entries update own before lock" on public.pg_entries for update
  using (
    (select auth.uid()) = user_id
    and status = 'draft'
    and now() < (
      select w.kickoff_at from public.pg_match_windows w
      where w.match_no = pg_entries.match_no
    )
  )
  with check ((select auth.uid()) = user_id);

drop policy if exists "entries delete own before lock" on public.pg_entries;
create policy "entries delete own before lock" on public.pg_entries for delete
  using (
    (select auth.uid()) = user_id
    and now() < (
      select w.kickoff_at from public.pg_match_windows w
      where w.match_no = pg_entries.match_no
    )
  );
