-- Surface contract expiry on the player page.
--
-- get_player_by_slug already joins raw_transfermarkt_players for market
-- value, so this is one more column off a join that exists. Added beside
-- market_value_tm because they are the same kind of fact — Transfermarkt's
-- view of a player's standing at a club — and belong together in the UI.
--
-- Will be NULL for every existing player until a full profile scrape runs;
-- see 0068. The page must render that as "not on record", not as a gap.
--
-- Adding a column to RETURNS TABLE changes the return type, so the function
-- must be DROPPED, not replaced — Postgres rejects create-or-replace with
-- "cannot change return type of existing function". The definition is
-- captured before the drop, because dropping first destroys the source.
-- Adding a returned column is additive for callers: existing frontend reads
-- select named fields and are unaffected.

do $$
declare
  d text;
begin
  select pg_get_functiondef(p.oid) into d
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'get_player_by_slug';

  if d is null then
    raise exception 'get_player_by_slug not found';
  end if;

  d := replace(d, ' market_value_tm text',
                  ' market_value_tm text, contract_expires_tm date');
  d := replace(d, '    tm.market_value_tm',
                  '    tm.market_value_tm, tm.contract_expires_tm');

  drop function if exists public.get_player_by_slug(text);
  execute d;
end $$;

grant execute on function public.get_player_by_slug(text) to anon, authenticated;
