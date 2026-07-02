-- 0031_wc_predict_lineup_confirmed_only.sql
-- ─────────────────────────────────────────────────────────────────────────────
-- World Cup 2026 — tighten get_wc_predict_lineup's squad-membership guard.
--
-- The scraper (backend/wc/scrapers/bsd.py) now only ever persists a
-- CONFIRMED lineup into wc_raw_bsd_lineups (predicted-lineup rows are
-- rejected at ingestion — see upsert_lineups). This closes the remaining gap:
-- the RPC's `exists(select 1 from wc_raw_bsd_squads s where s.bsd_player_id =
-- l.bsd_player_id)` guard only checked that the id belongs to SOME nation's
-- squad, not the RIGHT one. A numeric bsd_player_id that's valid for one
-- player on one team but got attributed to a different team's lineup row
-- would still pass. Requiring the team to match too closes that path
-- entirely, as defense-in-depth alongside the ingestion fix.
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.get_wc_predict_lineup(p_event_id bigint)
 returns table(is_home boolean, lineup_index integer, jersey integer, pos text, formation text, player_id text, name text)
 language sql
 stable
 set search_path to ''
as $function$
  select
    l.is_home,
    l.lineup_index,
    nullif(l.jersey_number, '')::int as jersey,
    l.position as pos,
    l.formation,
    coalesce(p.lens_wc_player_id::text, l.bsd_player_id::text) as player_id,
    coalesce(p.full_name, l.name) as name
  from public.wc_raw_bsd_lineups l
  left join public.wc_player_external_ids x
    on x.provider = 'bsd' and x.external_id = l.bsd_player_id::text
  left join public.wc_players p
    on p.lens_wc_player_id = x.lens_wc_player_id
  where l.bsd_event_id = p_event_id
    and l.is_starter = true
    and exists (select 1 from public.wc_raw_bsd_squads s
                where s.bsd_player_id = l.bsd_player_id
                  and s.bsd_team_id = l.bsd_team_id)
  order by l.is_home desc, l.lineup_index;
$function$;
