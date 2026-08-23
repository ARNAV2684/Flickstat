-- Remove clubs from a competition-season they never played in.
--
-- team_competition_seasons said the 2026/27 Premier League had 23 members.
-- The team resolver read every row of raw_transfermarkt_teams — which at the
-- time still held the relegated three alongside the current twenty — and
-- recorded each as a participant. Season scoping is fixed in the resolver
-- now (it filters on competition_code/season_start_year, columns that only
-- exist since 0051); this clears what the unscoped runs left behind.
--
-- Membership is decided by Transfermarkt club id, NOT by name. An earlier
-- name-based check flagged Arsenal as stale, because teams.name is "Arsenal"
-- while Transfermarkt calls it "Arsenal FC" — deleting on that basis would
-- have removed the champions from their own league. Ids are safe to use here
-- only because 0064 corrected them.

delete from public.team_competition_seasons tcs
using public.seasons s, public.competitions c
where s.season_id = tcs.season_id
  and c.competition_id = s.competition_id
  and c.code = 'EPL'
  and s.start_year = 2026
  and not exists (
    select 1
    from public.team_external_ids te
    join public.raw_transfermarkt_teams r
      on r.club_id_tm = te.external_id
     and r.competition_code = 'EPL'
     and r.season_start_year = 2026
    where te.lens_team_id = tcs.lens_team_id
      and te.provider = 'transfermarkt'
  );
