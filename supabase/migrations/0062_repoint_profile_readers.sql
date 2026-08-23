-- Repoint every club reader of the raw profile tables at the season-scoped
-- views from 0061.
--
-- Sixteen functions join raw_understat_player_profiles /
-- raw_whoscored_player_profiles on player id alone. Those tables are keyed
-- (player, season, competition) since 0046, so on the first 2026/27 scrape
-- every returning player gains a second row and each of these joins fans
-- out — duplicate players in leaderboards, duplicated squads, player pages
-- returning two records, doubled team aggregates.
--
-- The bodies are otherwise untouched: this is a table-to-view substitution,
-- which keeps behaviour identical today (the views return exactly the same
-- 537 rows) while making it correct once a second season exists.
--
-- Word-boundary anchors (\m \M) matter. wc_raw_whoscored_player_profiles
-- CONTAINS raw_whoscored_player_profiles as a substring, and a plain replace
-- would have rewritten the World Cup functions to read club views. In
-- Postgres regex, underscore is a word character, so wc_raw_... is a single
-- word and \m refuses to match inside it. Verified before AND after running:
-- the two get_wc_* functions still reference wc_raw_whoscored_player_profiles.
--
-- Functions rewritten (16):
--   get_compare_candidates, get_gameweek_top_goalkeeper, get_player_by_slug,
--   get_season_player_scatter, get_season_xg_overperformers,
--   get_season_xg_underperformers, get_team_analytics, get_team_formation,
--   get_team_goals_list, get_team_latest_formation, get_team_squad,
--   get_top_creators, get_top_defensive_workhorses, get_top_dribblers,
--   get_top_scorers, search_players

do $$
declare
  defs text[];
  d    text;
  nd   text;
begin
  -- Materialise the definitions BEFORE rewriting any of them, so the loop
  -- isn't iterating a set whose membership it is changing.
  select array_agg(pg_get_functiondef(p.oid))
    into defs
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prokind = 'f'
    and (pg_get_functiondef(p.oid) ~ '\mraw_understat_player_profiles\M'
      or pg_get_functiondef(p.oid) ~ '\mraw_whoscored_player_profiles\M');

  if defs is null then
    raise notice 'nothing to rewrite';
    return;
  end if;

  foreach d in array defs loop
    nd := regexp_replace(d,  '\mraw_understat_player_profiles\M', 'v_display_us_profiles', 'g');
    nd := regexp_replace(nd, '\mraw_whoscored_player_profiles\M', 'v_display_ws_profiles', 'g');
    execute nd;
  end loop;

  raise notice 'rewrote % function(s)', array_length(defs, 1);
end $$;
