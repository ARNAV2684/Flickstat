-- 0148: show WhoScored's name for a player we have not linked yet, not "Unknown".
--
-- ─────────────────────────────────────────────────────────────────────────
-- SYMPTOM
--
-- Bournemouth 2-0 Sunderland (2026-10-18): "Habib Diarra on, Unknown off" at
-- 58'. The player was Tymur Tutierov (WhoScored 538450).
--
-- CAUSE
--
-- Match functions name a player through the canonical layer:
-- player_external_ids -> players. Transfermarkt is the master source that
-- creates canonical players, so anyone the Transfermarkt scrape has not seen
-- has no canonical row and falls through to COALESCE(..., 'Unknown'). It is
-- not a resolver miss: on 2026-10-20 there were 11 such players across 20
-- events in 15 matches (EPL 2, LaLiga 9, all 2026/27), none of them in
-- raw_transfermarkt_players or players under any spelling. They are academy
-- players and recent signings: Tutierov (Sunderland), Nicoll-Jazuli
-- (Chelsea), Mayol and Blazquez (Valencia), Santos and Echegoyen (Osasuna),
-- Burcio (Celta), Lopez and Joselu Perez (Getafe), Morante (Betis), Nizar
-- (Villarreal). WhoScored had a name for every one of them.
--
-- FIX
--
-- ws_player_display_name() returns WhoScored's own name for a player id
-- (latest profile, else the match lineup). The three functions that print
-- player names now fall back to it before 'Unknown'. The player still has no
-- canonical id, so no slug and no link: the name is shown, not invented.
-- Once a Transfermarkt scrape picks them up and the resolver links them, the
-- canonical name takes over again automatically.
--
-- get_team_formation also contains 'Unknown', but as a position fallback,
-- and it inner-joins players, so it never shows an unlinked player at all.
--
-- The three bodies are patched in place, as 0067 and 0144 did, and each
-- replacement is asserted: if a body no longer contains the expected
-- expression the migration raises and changes nothing.

create or replace function public.ws_player_display_name(p_player_id_ws text)
returns text
language sql
stable
set search_path to 'public'
as $function$
  select coalesce(
    (select pr.name_ws
       from raw_whoscored_player_profiles pr
      where pr.player_id_ws = p_player_id_ws and pr.name_ws is not null
      order by pr.season_start_year desc nulls last
      limit 1),
    (select l.player_name_ws
       from raw_whoscored_lineups l
      where l.player_id_ws = p_player_id_ws and l.player_name_ws is not null
      limit 1)
  );
$function$;

-- Only ever called from inside the SECURITY DEFINER match functions, which
-- run as owner. The raw tables it reads are not readable by the public key
-- (0143), and this must not become a way round that.
revoke execute on function public.ws_player_display_name(text) from public, anon, authenticated;

do $$
declare
  def text;
  fallback_e constant text := 'COALESCE(pl.name, ws_player_display_name(e.player_id_ws))';
begin
  -- ── get_match_key_events ──
  select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'get_match_key_events';
  if (length(def) - length(replace(def, 'coalesce(p.name, ''Unknown'') as player_name', '')))
       / length('coalesce(p.name, ''Unknown'') as player_name') <> 1 then
    raise exception 'get_match_key_events: expected name expression not found exactly once';
  end if;
  def := replace(def,
    'coalesce(p.name, ''Unknown'') as player_name',
    'coalesce(p.name, ws_player_display_name(re.player_id_ws), ''Unknown'') as player_name');
  execute def;

  -- ── get_match_player_stats ──
  select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'get_match_player_stats';
  if (length(def) - length(replace(def, 'COALESCE(pl.name, ''Unknown'') AS name', '')))
       / length('COALESCE(pl.name, ''Unknown'') AS name') <> 1 then
    raise exception 'get_match_player_stats: expected name expression not found exactly once';
  end if;
  def := replace(def,
    'COALESCE(pl.name, ''Unknown'') AS name',
    'COALESCE(pl.name, ws_player_display_name(e.player_id_ws), ''Unknown'') AS name');
  execute def;

  -- ── get_match_pass_network (home and away blocks, name and short_name) ──
  select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'get_match_pass_network';
  if (length(def) - length(replace(def, 'COALESCE(pl.name, ''Unknown'') AS name', '')))
       / length('COALESCE(pl.name, ''Unknown'') AS name') <> 2
     or (length(def) - length(replace(def,
          'COALESCE(CASE WHEN pl.name LIKE ''% %'' THEN split_part(pl.name, '' '', -1) ELSE pl.name END, ''Unknown'') AS short_name', '')))
       / length('COALESCE(CASE WHEN pl.name LIKE ''% %'' THEN split_part(pl.name, '' '', -1) ELSE pl.name END, ''Unknown'') AS short_name') <> 2 then
    raise exception 'get_match_pass_network: expected name expressions not found exactly twice';
  end if;
  def := replace(def,
    'COALESCE(pl.name, ''Unknown'') AS name',
    'COALESCE(pl.name, ws_player_display_name(e.player_id_ws), ''Unknown'') AS name');
  def := replace(def,
    'COALESCE(CASE WHEN pl.name LIKE ''% %'' THEN split_part(pl.name, '' '', -1) ELSE pl.name END, ''Unknown'') AS short_name',
    'COALESCE(CASE WHEN ' || fallback_e || ' LIKE ''% %'' THEN split_part(' || fallback_e || ', '' '', -1) ELSE '
      || fallback_e || ' END, ''Unknown'') AS short_name');
  execute def;
end $$;
