-- Merge the eleven duplicate La Liga matches into one canonical row each.
--
-- Every played La Liga match existed TWICE: once created from Understat on
-- 2026-08-23 (the mislabelled batch repaired by 0073), and once created from
-- WhoScored on 2026-08-24 when step 3 finally delivered the fixture list.
--
-- The resolver reported "US cross-linked: 9" and cross-linked none of them.
-- match_resolver.py Phase 1 checks whether the Understat id is already mapped
-- and, if it is, silently skips the link and counts it as a success — so the
-- earlier canonical row is never adopted and never removed. Fixed in the same
-- change as this migration; without that fix the Premier League's eight
-- matches will duplicate the moment its step 3 runs.
--
-- WhoScored is the master: it has the event data, the full 380-fixture season,
-- and the team names the rest of the pipeline resolves against. So the WS row
-- survives and the Understat row is folded into it — external id re-pointed,
-- score carried across where WS had none, then deleted.
--
-- Pairing is on date plus one shared team name, which is exact for nine pairs
-- and covers the two the aliases missed:
--   Alaves            vs Getafe  =  Deportivo Alaves      vs Getafe
--   Deportivo La Coruna vs Elche  =  Deportivo de A Coruna vs Elche
-- Every pair was verified 1:1 before this ran, and the nine that carry a score
-- on both sides agree on it exactly, which is the check that they are the same
-- match rather than two that merely share a day and an opponent.

create temporary table _dupe_pairs on commit drop as
with scoped as (
  select m.lens_match_id, m.match_date, m.home_team, m.away_team,
         m.home_score, m.away_score,
         exists (select 1 from public.match_external_ids e
                  where e.lens_match_id = m.lens_match_id
                    and e.provider = 'whoscored') as has_ws,
         exists (select 1 from public.match_external_ids e
                  where e.lens_match_id = m.lens_match_id
                    and e.provider = 'understat') as has_us
  from public.matches m
  join public.competitions c on c.competition_id = m.competition_id
  join public.seasons s      on s.season_id = m.season_id
  where c.code = 'LALIGA' and s.start_year = 2026
),
us_only as (select * from scoped where has_us and not has_ws),
ws_only as (select * from scoped where has_ws and not has_us)
select u.lens_match_id as us_id,
       w.lens_match_id as ws_id,
       u.home_score    as us_home_score,
       u.away_score    as us_away_score
from us_only u
join ws_only w
  on w.match_date = u.match_date
 and (w.home_team = u.home_team or w.away_team = u.away_team)
-- Only fold a pair that is unambiguous in both directions. A US row with two
-- candidate WS rows is not a duplicate, it is a bug, and deleting it would
-- destroy the evidence of which.
where (select count(*) from us_only u2 join ws_only w2
         on w2.match_date = u2.match_date
        and (w2.home_team = u2.home_team or w2.away_team = u2.away_team)
       where u2.lens_match_id = u.lens_match_id) = 1
  and (select count(*) from us_only u3 join ws_only w3
         on w3.match_date = u3.match_date
        and (w3.home_team = u3.home_team or w3.away_team = u3.away_team)
       where w3.lens_match_id = w.lens_match_id) = 1;

-- Carry the score across before the source row goes. WhoScored skips event
-- fetch for a fixture it considers unplayed, so two of these rows have no
-- score of their own and Understat is the only place the result exists.
update public.matches m
set home_score = p.us_home_score,
    away_score = p.us_away_score,
    updated_at = now()
from _dupe_pairs p
where m.lens_match_id = p.ws_id
  and m.home_score is null
  and p.us_home_score is not null;

-- Re-point the Understat id onto the surviving row. This is what keeps the
-- shot data attached: everything downstream reaches it through the external
-- id, not through the canonical row it happened to be created under.
update public.match_external_ids e
set lens_match_id = p.ws_id
from _dupe_pairs p
where e.lens_match_id = p.us_id
  and e.provider = 'understat';

update public.trending_media t
set match_id = p.ws_id
from _dupe_pairs p
where t.match_id = p.us_id;

delete from public.matches m
using _dupe_pairs p
where m.lens_match_id = p.us_id;
