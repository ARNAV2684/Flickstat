-- 0172: signed-in users can no longer write their own prediction scores or
-- mark their own entries as scored.
--
-- ─────────────────────────────────────────────────────────────────────────
-- PROBLEM
--
-- 0002 and 0143 gave `authenticated` table-wide INSERT and UPDATE on
-- pg_entries and pg_items. The RLS policies only check ownership and the
-- kickoff lock:
--
--   * "entries insert own before lock" never checks status or total_score.
--   * "entries update own before lock" has WITH CHECK (auth.uid() = user_id)
--     only, so a draft row can be updated to status = 'scored'.
--   * the pg_items insert/update policies never check score or max_score.
--
-- So any signed-in user with the project apikey could call PostgREST
-- directly with
--
--   insert into pg_entries (user_id, match_no, status, total_score)
--     values (<me>, <n>, 'scored', 99999)
--
-- and the row would appear on pg_leaderboard / pg_leaderboard_scoped, which
-- read `status = 'scored'` rows for everyone.
--
-- FIX (two layers)
--
-- 1. Column-level grants. `authenticated` may write only the columns that
--    savePrediction (frontend/lib/actions/predictions.ts) sends:
--      pg_entries: user_id, match_no, banker_dimension, submitted_at
--      pg_items:   entry_id, dimension, payload
--    UPDATE is granted on the same columns because PostgREST upserts
--    (ON CONFLICT DO UPDATE SET <every sent column>) need it. status,
--    total_score, score and max_score are left to their defaults (draft /
--    null) and can only be set by the service-role scorer
--    (frontend/lib/actions/release-results.ts, admin client).
--
-- 2. A BEFORE INSERT OR UPDATE trigger that rejects any change to those
--    columns when the caller is anon or authenticated. This keeps the rule
--    in place if a later migration re-grants table-wide write access.
--    It keys on current_user (the trigger runs as the invoker), not on
--    auth.uid(), so a missing JWT cannot bypass it. service_role and
--    postgres are unaffected.
--
-- service_role keeps its existing table-level privileges, so scoring and
-- results release are unchanged. RLS policies are unchanged.
--
-- ─────────────────────────────────────────────────────────────────────────
-- OWNER CHECKS (read-only, after applying)
--
--   select has_column_privilege('authenticated','public.pg_entries','status','INSERT'),
--          has_column_privilege('authenticated','public.pg_entries','status','UPDATE'),
--          has_column_privilege('authenticated','public.pg_entries','total_score','UPDATE'),
--          has_column_privilege('authenticated','public.pg_items','score','INSERT'),
--          has_column_privilege('authenticated','public.pg_items','max_score','UPDATE');
--   -- expect: all false
--
--   select has_column_privilege('authenticated','public.pg_entries','banker_dimension','UPDATE'),
--          has_column_privilege('authenticated','public.pg_items','payload','UPDATE');
--   -- expect: both true
--
-- Look for rows forged before this migration: scored entries for a match
-- with no released actuals, or items with a score whose dimension has no
-- actual.
--
--   select e.id, e.user_id, e.match_no, e.total_score
--   from public.pg_entries e
--   where e.status <> 'draft'
--     and not exists (select 1 from public.pg_actuals a where a.match_no = e.match_no);
--
--   select i.id, e.user_id, e.match_no, i.dimension, i.score
--   from public.pg_items i
--   join public.pg_entries e on e.id = i.entry_id
--   where (i.score is not null or i.max_score is not null)
--     and not exists (select 1 from public.pg_actuals a
--                     where a.match_no = e.match_no and a.dimension = i.dimension);
-- ─────────────────────────────────────────────────────────────────────────

-- =====================================================================
-- 1. Column-level grants
-- =====================================================================

-- Revoking at table level also drops any column-level grants, so the
-- grants below are the complete set afterwards.
revoke insert, update on public.pg_entries from anon, authenticated;
revoke insert, update on public.pg_items   from anon, authenticated;

grant insert (user_id, match_no, banker_dimension, submitted_at)
  on public.pg_entries to authenticated;
grant update (user_id, match_no, banker_dimension, submitted_at)
  on public.pg_entries to authenticated;

grant insert (entry_id, dimension, payload)
  on public.pg_items to authenticated;
grant update (entry_id, dimension, payload)
  on public.pg_items to authenticated;

-- SELECT and DELETE grants from 0002/0143 are unchanged.

-- =====================================================================
-- 2. Backstop trigger: public roles cannot touch scoring columns
-- =====================================================================

create or replace function public.pg_guard_scoring_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Only the public API roles are restricted. service_role (scorer) and
  -- postgres (migrations, dashboard) pass through.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_table_name = 'pg_entries' then
    if tg_op = 'INSERT' then
      if new.status is distinct from 'draft' or new.total_score is not null then
        raise exception 'status and total_score are set by results release only'
          using errcode = 'insufficient_privilege';
      end if;
    elsif new.status is distinct from old.status
       or new.total_score is distinct from old.total_score then
      raise exception 'status and total_score are set by results release only'
        using errcode = 'insufficient_privilege';
    end if;
  else -- pg_items
    if tg_op = 'INSERT' then
      if new.score is not null or new.max_score is not null then
        raise exception 'score and max_score are set by results release only'
          using errcode = 'insufficient_privilege';
      end if;
    elsif new.score is distinct from old.score
       or new.max_score is distinct from old.max_score then
      raise exception 'score and max_score are set by results release only'
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  return new;
end;
$$;

-- Trigger function only; nobody needs to call it directly.
revoke all on function public.pg_guard_scoring_columns() from public, anon, authenticated;

drop trigger if exists pg_entries_guard_scoring on public.pg_entries;
create trigger pg_entries_guard_scoring
  before insert or update on public.pg_entries
  for each row execute function public.pg_guard_scoring_columns();

drop trigger if exists pg_items_guard_scoring on public.pg_items;
create trigger pg_items_guard_scoring
  before insert or update on public.pg_items
  for each row execute function public.pg_guard_scoring_columns();
