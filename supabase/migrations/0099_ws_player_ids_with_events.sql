-- Stop the resolver downloading the events table to answer a DISTINCT.
--
-- load_ws_lineup_only_players() decides which lineup-only players are worth
-- creating: a player only ever renders as "Unknown" because an EVENT of his
-- needed attributing, so players with no events need no canonical record.
--
-- It answered "which players have events?" by paging the whole
-- raw_whoscored_events_players table over PostgREST — 616k rows, a thousand at
-- a time — and discarding every row after adding its id to a set. Measured on
-- a real run: 3 minutes 21 seconds, for about a thousand ids, growing with
-- every matchweek scraped.
--
--   before   3m 21s   616k rows over the wire
--   after       8.5s  one DISTINCT, 991 ids
--
-- The function itself runs in 111ms; the rest is the round trip and building
-- the set in Python.
--
-- SECURITY DEFINER for the same reason as every other read here: the anon key
-- is what the resolver holds, and raw_whoscored_events_players is not readable
-- by anon directly.

create or replace function public.get_ws_player_ids_with_events()
returns table(player_id_ws text)
language sql
stable security definer
set search_path to 'public'
set statement_timeout to '30s'
as $function$
  select distinct e.player_id_ws
  from raw_whoscored_events_players e
  where e.player_id_ws is not null;
$function$;

comment on function public.get_ws_player_ids_with_events() is
  'Distinct WhoScored player ids that appear in any event. Used by the player resolver to decide which lineup-only players are worth creating: a player is only ever rendered "Unknown" because an event of his needed attributing, so the ones with no events need no canonical record. Exists because the resolver was paging the whole 616k-row events table over PostgREST to answer this - about 3 minutes per run, growing every matchweek, for what is one DISTINCT.';

grant execute on function public.get_ws_player_ids_with_events() to anon, authenticated;
