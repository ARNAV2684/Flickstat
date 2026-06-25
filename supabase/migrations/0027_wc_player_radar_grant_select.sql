-- 0027_wc_player_radar_grant_select.sql
-- ─────────────────────────────────────────────────────────────────────────────
-- Expose mv_wc_player_radar for direct anon/authenticated reads — the compare
-- candidate list (Sprint 3) and the Flickstat-Grade leaderboards (Sprint 4) read
-- the MV directly via PostgREST, consistent with the WC "read tables directly via
-- the anon key" pattern.
--
-- NOTE: a future migration that DROPs + recreates the MV must re-issue this grant
-- (and `NOTIFY pgrst, 'reload schema'` so PostgREST picks it up).
-- ─────────────────────────────────────────────────────────────────────────────

GRANT SELECT ON mv_wc_player_radar TO anon, authenticated;
