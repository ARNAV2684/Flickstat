-- Alberto Risco (Getafe, born 2005) was mapped onto Isco (Real Betis, born
-- 1992). Two different people, one canonical player.
--
-- HOW IT WAS FOUND, because the method matters more than the row. Lowering
-- the percentile minutes floor in 0115 made more players qualify for
-- mv_player_radar, and rebuilding its unique index then failed:
--
--   could not create unique index "mv_player_radar_pk"
--   Key (lens_player_id, competition_code, season_start_year)
--       =(055c4a04-..., LALIGA, 2026) is duplicated.
--
-- The bad mapping had been sitting there the whole time. It was invisible
-- only because the old 900-minute floor excluded both rows, so the index
-- happened to stay unique by luck of a threshold that had nothing to do with
-- identity. Nothing about the data got worse; a constraint simply started
-- looking at a part of it that had never been examined.
--
-- THE MATCH ITSELF. "Risco" and "Isco" differ by one character, which is
-- exactly the shape of false positive a fuzzy name pass produces. Every other
-- signal disagreed and none of them was decisive on its own:
--
--   provider     external_id  name            team        dob
--   understat    2255         Isco            Real Betis  —          KEEP
--   understat    12566        Alberto Risco   Getafe      —          WRONG
--   whoscored    82989        Isco            Real Betis  1992-04-21 KEEP
--   whoscored    523331       Alberto Risco   Getafe      2005-08-30 WRONG
--
-- players.date_of_birth for this lens_player_id is 1992-04-21, so the kept
-- WhoScored row corroborates the canonical record and the dropped one is
-- thirteen years out. Different clubs, different ages, one letter apart.
--
-- No canonical player exists for Alberto Risco — he is not in our
-- Transfermarkt squad data, which is why the resolver reached for the closest
-- name it had instead of leaving him alone. After this he is simply
-- unmapped, and that is the correct state: an unmapped player is a gap,
-- whereas a wrongly mapped one silently pours a fringe player's minutes and
-- shots into a well-known player's profile.
--
-- Deleting only the two provider rows, not the player: Isco's own mappings,
-- stats and history are all correct and stay exactly as they are.
delete from public.player_external_ids
where lens_player_id = '055c4a04-8663-4e00-b719-db3cae45736f'
  and (
    (provider = 'understat' and external_id = '12566')
    or
    (provider = 'whoscored' and external_id = '523331')
  );

-- The unique index on mv_player_radar is now the standing tripwire for this
-- class of fault: any future two-people-one-player mapping makes a duplicate
-- key, the CONCURRENTLY refresh in refresh_all_caches() fails, and — since
-- _refresh_db_caches() now fails the pipeline run rather than logging a
-- warning — the nightly job goes red instead of quietly serving a merged
-- player. That is deliberately louder than deduplicating in the view would
-- be: picking "the row with more minutes" would have hidden this, and which
-- of two strangers' stats you keep is not a tie a query should break.
