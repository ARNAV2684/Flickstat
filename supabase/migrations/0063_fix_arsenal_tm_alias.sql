-- Arsenal's team page has been serving an empty squad.
--
-- team_external_ids stores each provider's own name for a club — Liverpool
-- is "Liverpool FC" to Transfermarkt and "Liverpool" to WhoScored, and both
-- rows exist. Arsenal's Transfermarkt row said "Arsenal".
--
-- The 2026-08-22 resolver run rewrote every Arsenal player's
-- provider_team_name to "Arsenal FC", which is what Transfermarkt's live
-- club discovery returns. Those were the harmless-looking "Arsenal →
-- Arsenal FC" lines in that run's transfer log. Harmless they were not:
-- get_team_squad and friends match players to a club by provider name, so
-- 31 players stopped matching the only alias Arsenal had. Squad size zero,
-- silently, on one of the most-visited team pages.
--
-- Verified this is the only club affected: every other provider_team_name
-- in player_external_ids matches a known team name or alias.
--
-- Follow-up worth doing separately: team_resolver should refresh
-- provider_name when discovery reports a different one, so a club renaming
-- itself at the source can't quietly orphan its squad again.

update public.team_external_ids
set provider_name = 'Arsenal FC',
    last_synced   = now()
where provider = 'transfermarkt'
  and external_id = '11'
  and lens_team_id = (select lens_team_id from public.teams where name = 'Arsenal');
