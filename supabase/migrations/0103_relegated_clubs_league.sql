-- Stop calling three relegated clubs Premier League clubs.
--
-- teams.league lists 23 clubs as 'Premier League'. A league has twenty.
--
-- The three extra are Burnley, West Ham and Wolves, relegated after
-- 2025/26. Coventry City, Hull City and Ipswich Town came up in their
-- place and were correctly marked -- so the promoted side of the swap was
-- applied and the relegated side was not, which is how the count drifted
-- up rather than staying wrong-but-twenty.
--
-- Found while scoping the team comparison panels (0100). It does not
-- affect those panels: they derive league membership from the events
-- table, which is right. The visible damage is smaller and elsewhere --
-- a search result for Burnley reads "Premier League" underneath it.
--
-- WHAT THIS DOES NOT FIX
--
-- The column has no season. It records "which league is this club in" as
-- though that is a permanent property of a club, and it is not: three
-- clubs change leagues every August in each competition we cover. This
-- migration corrects today's rows; it does not stop the same drift next
-- summer. Doing that means keying membership on (club, competition,
-- season) the way raw_whoscored_events_players already is, and is a
-- larger change than belongs in a bug-fix PR.
--
-- Only the three rows are touched. 'Championship' is the English second
-- tier, which is where relegation from the Premier League leads; we hold
-- no Championship fixtures, so nothing starts reading these clubs as
-- though they had a season we can render.
--
-- Verified before writing:
--   * all three have zero matches on or after 2026-08-01
--   * none appear in mv_team_press_height for season_start_year = 2026
--   * the 20 clubs that do appear are all registered 'Premier League'
--
-- Their own team pages keep working and still show 2025/26 -- that is the
-- only season we hold for them, and it is their real relegation season.

update teams
set league = 'Championship'
where name in ('Burnley FC', 'West Ham United', 'Wolverhampton Wanderers')
  and league = 'Premier League';

-- Fails loudly if the Premier League is not twenty clubs after this.
do $$
declare
  n integer;
begin
  select count(*) into n from teams where league = 'Premier League';
  if n <> 20 then
    raise exception 'teams.league lists % Premier League clubs, expected 20', n;
  end if;
end $$;
