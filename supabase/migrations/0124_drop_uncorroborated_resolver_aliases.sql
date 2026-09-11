-- Two footballers are living inside other footballers, again.
--
-- Barcelona's XI renders TWO Rodris. There is only one canonical Rodri; he
-- owns two Understat ids, so every join through Understat fans out:
--
--     understat 2496   Rodri              Barcelona (ex-Man City)   3 apps
--     understat 12180  Javier Rodriguez   CELTA VIGO                4 apps
--
-- The second is Celta's centre-back wearing Rodri's name and photograph. The
-- same shape put Getafe's Alberto Risco inside Isco, on BOTH Understat and
-- WhoScored.
--
-- MIGRATION 0114 ALREADY DELETED THE ISCO MAPPINGS, ON 6 SEPTEMBER. They came
-- back. That is the finding that matters here: the deletion was not wrong, it
-- was incomplete, and the resolver rebuilt them within days.
--
-- WHY THEY REGENERATE. find_match's step 2 is an alias lookup with NO
-- corroboration — provider name equals a row in player_aliases, return. And
-- player_aliases is written BY THE RESOLVER: phases 4b and 4c record the
-- provider's spelling as an alias after any successful match. So one early
-- wrong match (made when canonical coverage was thinner) mints a permanent
-- alias, and every later run hits that alias first and re-makes the same
-- mistake — now reported as the "alias" method, which reads as confident.
--
-- Deleting the mapping alone therefore fixes nothing. The alias survives and
-- recreates it on the next daily pipeline. 0114 removed symptoms and left the
-- cause standing.
--
-- Verified against the live matcher before writing this:
--
--     "Javier Rodriguez" + alias    -> alias                (WRONG: Rodri)
--     "Javier Rodriguez" no alias   -> fuzzy+name(93%)      -> Javi Rodriguez
--     "Alberto Risco"    + alias    -> alias                (WRONG: Isco)
--     "Alberto Risco"    no alias   -> None
--
-- So the matcher is not at fault and needs no loosening. Remove the alias and
-- Javier Rodriguez resolves to the RIGHT player — Javi Rodriguez, Celta de
-- Vigo, centre-back, born 2003-06-27, who already holds transfermarkt,
-- whoscored and thesportsdb ids and is missing precisely one understat id.
-- Alberto Risco correctly matches nothing; he has no canonical row, and since
-- PR #217 Understat no longer invents one.
--
-- This migration removes both halves. The code half — only a dob-corroborated
-- match may mint an alias — ships alongside it in resolver_players.py, so the
-- next pipeline run cannot rewrite what is deleted here.

-- ─── 1. The aliases: the part 0114 missed ───────────────────────────────
delete from public.player_aliases a
using public.players p
where a.lens_player_id = p.lens_player_id
  and a.source = 'understat'
  and (
    (p.normalized_name = 'rodri' and a.alias = 'Javier Rodríguez')
    or
    (p.normalized_name = 'isco' and a.alias = 'Alberto Risco')
  );

-- ─── 2. The mappings they regenerated ───────────────────────────────────
-- Understat 12180 is freed rather than reassigned by hand. The next resolver
-- run matches it to Javi Rodriguez at 93% on its own, and a mapping the
-- resolver derives is one it can re-derive; a mapping stitched in by a
-- migration is a fact with no owner.
delete from public.player_external_ids e
using public.players p
where e.lens_player_id = p.lens_player_id
  and (
    (p.normalized_name = 'rodri'
       and e.provider = 'understat'  and e.external_id = '12180')
    or
    (p.normalized_name = 'isco'
       and e.provider = 'understat'  and e.external_id = '12566')
    or
    (p.normalized_name = 'isco'
       and e.provider = 'whoscored'  and e.external_id = '523331')
  );

-- ─── 3. Rebuild the views that join through those ids ───────────────────
-- mv_player_radar reaches players via understat, so Rodri keeps Celta's
-- defender in his percentile row until this is refreshed.
select public.refresh_percentile_floors();
select public.refresh_radar_caches();

-- ─── Detection query ────────────────────────────────────────────────────
-- One canonical player holding two ids from the SAME provider is always
-- wrong: providers do not issue a person two ids in one competition. This is
-- the cheapest standing check for a fusion, and it is what found both of
-- these. Worth running after a resolver pass.
--
--   select p.name, e.provider, count(*),
--          string_agg(e.external_id||' ['||e.provider_player_name||' @ '
--                     ||e.provider_team_name||']', ' | ')
--   from player_external_ids e
--   join players p on p.lens_player_id = e.lens_player_id
--    and p.deleted_at is null
--   group by p.name, e.provider, e.lens_player_id
--   having count(*) > 1;
