-- TM-001 was still living in team_external_ids.
--
-- The eight-club rotation that corrupted the Transfermarkt club ids — fixed
-- in club discovery, then again in the raw player rows — also went into the
-- canonical team mappings when the team resolver first ran:
--
--   Brentford FC    -> 1132   (1132 is Burnley)
--   Fulham FC       -> 1148   (1148 is Brentford)
--   AFC Bournemouth -> 931    (931 is Fulham)
--   Newcastle Utd   -> 989    (989 is Bournemouth)
--   Wolverhampton   -> 762    (762 is Newcastle)
--   Burnley FC      -> 543    (543 is Wolverhampton)
--   Aston Villa     -> 873    (873 is Crystal Palace)
--   Crystal Palace  -> 405    (405 is Aston Villa)
--
-- Not user-visible: the frontend joins teams to matches and players by
-- provider_name, which is correct. The damage is to mapping integrity, and
-- it is self-perpetuating — the team resolver treats (provider, external_id)
-- as "already mapped", so seeing real Brentford (1148) it finds 1148 already
-- taken by Fulham and skips, leaving Brentford permanently unmapped.
--
-- Corrected against raw_transfermarkt_teams, whose 2026/27 ids were verified
-- 20/20 against Transfermarkt by direct id lookup (--verify-discovery), and
-- whose 2025/26 rows carry the relegated three with names fixed in 0051.
--
-- BOTH seasons must be in scope. A first attempt corrected only the 20
-- current clubs and failed on a duplicate key: Wolverhampton, relegated and
-- therefore absent from 2026/27, was still holding 762 — the id Newcastle
-- needed. Correcting the current clubs alone is impossible while a departed
-- club squats on one of their ids.
--
-- Two-phase because these form a CYCLE (931->989, 989->762, 762->543, ...)
-- and (provider, external_id) is UNIQUE and not deferrable, so a single-pass
-- update collides with a row it has not moved yet.

-- Phase 1: park every mismatched row on a value that cannot collide.
update public.team_external_ids te
set external_id = 'tm-fix:' || te.external_id
from public.raw_transfermarkt_teams r
where te.provider = 'transfermarkt'
  and r.name_tm = te.provider_name
  and r.competition_code = 'EPL'
  and r.season_start_year in (2025, 2026)
  and te.external_id <> r.club_id_tm;

-- Phase 2: land them on the verified ids.
update public.team_external_ids te
set external_id = r.club_id_tm,
    last_synced = now()
from public.raw_transfermarkt_teams r
where te.provider = 'transfermarkt'
  and r.name_tm = te.provider_name
  and r.competition_code = 'EPL'
  and r.season_start_year in (2025, 2026)
  and te.external_id like 'tm-fix:%';
