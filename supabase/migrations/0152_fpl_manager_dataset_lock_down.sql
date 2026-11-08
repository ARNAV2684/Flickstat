-- The 0151 manager tables: no reads with the public key, matching 0143.
--
-- 0143 revoked SELECT from anon and authenticated on every bulk and raw table,
-- FPL history included, so that a leaked anon key opens as little as possible.
-- It also changed the default privileges so new tables stop granting WRITES,
-- but deliberately left the default SELECT grant in place, because most new
-- tables are read by pages.
--
-- The 0151 tables are the opposite case: pipeline-only, read by nothing in the
-- frontend, and the manager tables hold per-person history. RLS with no
-- policies already returns zero rows to both roles; this is the second layer
-- 0143 adds everywhere else. Applied to production on 2026-11-07, straight
-- after 0151, while every table was still empty.
--
-- The pipeline uses service_role and is unaffected. If a feature ever needs a
-- linked user's own history, it goes through a SECURITY DEFINER RPC, not a
-- grant (brainstorm A5).

revoke select on
  public.fpl_manager_gameweeks,
  public.fpl_manager_transfers,
  public.fpl_manager_seasons,
  public.fpl_manager_past_seasons,
  public.fpl_manager_memberships,
  public.fpl_manager_league_standings,
  public.fpl_player_deadline,
  public.fpl_ingest_runs,
  public.fpl_ingest_failures
from anon, authenticated;
