-- Move the eleven La Liga matches out of the Premier League.
--
-- Created by a step 9 run invoked as --competition EPL: the match resolver
-- loads every Understat match regardless of league and stamps orphans with
-- the competition it was told, so La Liga's opening weekend was written into
-- the English league table. Alaves vs Getafe, Espanyol vs Real Madrid, and
-- nine more.
--
-- This ran against production data, not a hypothetical — the rows existed
-- and were wrong for about ten minutes.
--
-- Repaired rather than deleted: the rows themselves are correct — right
-- teams, right scores, right dates, and their Understat shot data is already
-- linked through match_external_ids. Only the competition and season
-- attribution is wrong, so re-pointing them preserves everything downstream.
--
-- Identified by the raw table's competition_code, backfilled in 0072 from
-- Understat id ranges that the team names independently confirm.

update public.matches m
set competition_id = c.competition_id,
    season_id      = s.season_id,
    competition    = c.name
from public.match_external_ids mei
join public.raw_understat_matches rum
  on rum.match_id_us = mei.external_id
join public.competitions c
  on c.code = rum.competition_code
join public.seasons s
  on s.competition_id = c.competition_id
 and s.start_year = rum.season_us::int
where mei.lens_match_id = m.lens_match_id
  and mei.provider = 'understat'
  and rum.competition_code = 'LALIGA'
  and m.competition_id <> c.competition_id;
