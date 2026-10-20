-- 0143: shrink what the public (anon) key can do.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHY
--
-- Until this release the Supabase URL and anon key shipped in the site's
-- JavaScript, and the anon role could SELECT every table in public: the 310 MB
-- club event table, 97 MB of raw webhook payloads, every FPL history table.
-- Anyone who opened the developer tools could pull all of it as clean JSON and
-- never touch Vercel's bot protection. In the 24 hours of Supabase logs
-- checked (to 2026-10-17 20:30 UTC) no one was doing that; the site's own
-- pages were being crawled instead. This closes the door before someone tries.
--
-- The frontend change in the same PR takes the key out of the browser. This
-- migration is the second layer: if the key leaks again, it should open as
-- little as possible.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHAT STAYS READABLE, AND HOW THAT WAS DECIDED
--
-- Our own server still reads with the anon key, so anything it reads must stay
-- readable. That set was built from the code, not guessed:
--
--   1. every table the frontend reads with .from(...)
--   2. every table it embeds in a select (seasons, media_teams, ...)
--   3. every table a SECURITY INVOKER function reads, since those run with the
--      caller's grants
--
-- The invoker functions that read RAW data are switched to SECURITY DEFINER
-- below (all eight are read-only STABLE SQL, with search_path pinned), so the
-- raw tables behind them can be locked without breaking the pages that call
-- them.
--
-- Small reference tables (competitions, seasons, teams, the media link
-- tables) stay readable: they are what a page needs to render, and there is
-- nothing in them a scraper cannot read off the page anyway. What is locked is
-- the bulk data, which is what makes a scrape worth doing.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WRITES
--
-- anon and authenticated also held INSERT/UPDATE/DELETE/TRUNCATE on nearly
-- every table (Supabase's default grants). RLS was already blocking every one
-- of those writes, checked on 2026-10-18: every write policy is limited to the
-- caller's own rows and no view is updatable. Revoking them anyway means a
-- future policy mistake cannot become a hole. Only the four tables users
-- genuinely write to keep their grants, and only for `authenticated`.
--
-- Our backend and edge functions use the service_role key and are unaffected.

-- ── 1. Read-only functions over raw data: run as owner ──────────────────
alter function public.get_player_match_performance(text)
  security definer set search_path = public, pg_temp;
alter function public.get_player_match_performance(uuid)
  security definer set search_path = public, pg_temp;
alter function public.get_player_percentile_pool(text, integer, text, integer)
  security definer set search_path = public, pg_temp;
alter function public.get_ucl_fixtures()
  security definer set search_path = public, pg_temp;
alter function public.get_ucl_match(integer)
  security definer set search_path = public, pg_temp;
-- These four already pin search_path to '' and fully qualify every name.
alter function public.get_wc_predict_lineup(bigint) security definer;
alter function public.wc_build_flanks_actual(text) security definer;
alter function public.wc_build_formation_actual(text) security definer;
alter function public.wc_build_pass_links_actual(text) security definer;

-- ── 2. Bulk and raw data: no longer readable with the public key ────────
do $$
declare
  t text;
  locked text[] := array[
    -- club event data (the crown jewels)
    'raw_whoscored_events_players', 'raw_whoscored_lineups',
    'raw_whoscored_matches', 'raw_whoscored_player_profiles',
    'raw_understat_matches', 'raw_understat_player_profiles',
    -- retired BSD feed
    'raw_bsd_incidents', 'raw_bsd_lineups', 'raw_bsd_matches',
    'raw_bsd_player_stats', 'raw_bsd_players', 'raw_bsd_shots', 'raw_bsd_teams',
    -- FPL history (raw_fpl_elements stays: the fantasy pages read it)
    'raw_fpl_chips', 'raw_fpl_element_history', 'raw_fpl_element_history_past',
    'raw_fpl_element_types', 'raw_fpl_events', 'raw_fpl_fixtures',
    'raw_fpl_phases', 'raw_fpl_teams',
    'fpl_game_daily', 'fpl_player_daily', 'fpl_price_changes', 'fpl_status_changes',
    -- other providers' raw pulls
    'raw_thesportsdb_players', 'raw_thesportsdb_teams',
    'raw_transfermarkt_players', 'raw_transfermarkt_teams',
    'wc_raw_bsd_lineups', 'wc_raw_bsd_squads', 'wc_raw_whoscored_matches',
    'wc_raw_thesportsdb_players', 'wc_raw_thesportsdb_teams',
    'wc_raw_transfermarkt_squad', 'wc_raw_transfermarkt_teams',
    -- precomputed aggregates, read only through SECURITY DEFINER functions
    'mv_player_radar', 'mv_player_role_radar',
    'mv_team_foul_data', 'mv_team_press_height',
    'team_analytics_cache', 'wc_team_analytics_cache', 'percentile_floor_cache',
    -- id bridges and display views nothing outside the database reads
    'player_aliases', 'wc_player_aliases',
    'team_external_ids', 'wc_team_external_ids',
    'v_display_matches', 'v_display_us_profiles', 'v_display_ws_profiles',
    -- pipeline logs and raw webhook payloads (97 MB)
    'media_ingest_log', 'wc_media_ingest_log', 'wc_webhook_events', 'media_players'
  ];
begin
  foreach t in array locked loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke select on public.%I from anon, authenticated', t);
    end if;
  end loop;
end
$$;

-- ── 3. Writes: nobody writes with the public key ────────────────────────
do $$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
  loop
    execute format(
      'revoke insert, update, delete, truncate, references, trigger on public.%I from anon, authenticated',
      r.relname
    );
  end loop;
end
$$;

-- The four tables signed-in users write to, each still guarded by its
-- own-rows RLS policy.
grant insert, update, delete on public.pg_entries     to authenticated;
grant insert, update, delete on public.pg_items       to authenticated;
grant update                 on public.profiles       to authenticated;
grant insert, update, delete on public.search_recents to authenticated;

-- New tables stop handing the public key write access by default. Reads are
-- still granted by default, because pages expect them; see migration 0016 for
-- why a public table needs SELECT for both anon and authenticated.
alter default privileges for role postgres in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
