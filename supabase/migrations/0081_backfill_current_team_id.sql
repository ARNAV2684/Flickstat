-- Give players their current club back.
--
-- players.current_team_id was populated ONCE, on 2026-03-22, and never
-- written again. No scraper, resolver step or migration has touched it since.
-- By late August that left it in two bad states at the same time:
--
--   NULL for 760 of 1,281 players — every player created after that date,
--   which is the whole of La Liga.
--
--   WRONG for 52 of the 476 that could be checked (11%), because the value
--   predates the summer window. Bruno Guimaraes still read Newcastle after
--   moving to Arsenal; Bernardo Silva still read Manchester City.
--
-- The column is not decorative. It is joined by the fuzzy search RPC
-- (0039) and by all five gameweek stat-card RPCs, where it supplies the club
-- name, the crest and the team colours. That is why a La Liga stat card
-- rendered a player with no club and no badge, and why search named a
-- player's old club.
--
-- THE LIVE SOURCE
--
-- player_external_ids.provider_team_name is the column the resolver actually
-- maintains — it is what Phase 4a rewrites when it detects a transfer, and
-- what get_team_squad() reads. So the truth was already in the database,
-- one join away from the column that was wrong.
--
-- Every one of the 1,221 players carrying a Transfermarkt club resolves
-- through team_external_ids with no ambiguity, so this is a straight
-- assignment rather than a match.
--
-- The remaining players without a club after this are the Understat-only
-- records with no Transfermarkt row at all — correctly null, since we do not
-- know their club.
--
-- KEEPING IT TRUE
--
-- A backfill alone would rot again at the next transfer window, which is
-- exactly how this column got here. resolver_players.py now writes
-- current_team_id in the same three places it records a Transfermarkt club —
-- create, adopt and transfer — so the two cannot drift apart.

update public.players p
set current_team_id = te.lens_team_id,
    updated_at = now()
from public.player_external_ids pe
join public.team_external_ids te
  on te.provider = 'transfermarkt'
 and te.provider_name = pe.provider_team_name
where pe.lens_player_id = p.lens_player_id
  and pe.provider = 'transfermarkt'
  and pe.provider_team_name is not null
  and pe.provider_team_name <> ''
  and p.current_team_id is distinct from te.lens_team_id;
