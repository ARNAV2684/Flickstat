-- match_external_ids has had RLS enabled with zero policies since it was
-- created — every other bridge table has an anon-read policy (see
-- player_external_ids' "Allow public read access to player_external_ids"
-- and raw_understat_shots_players' "anon_read_shots"), this one just never
-- got one. With RLS enabled and no matching policy, Postgres denies by
-- default, so anon SELECTs return zero rows rather than an error.
--
-- Every other query in frontend/lib/queries/landing.ts reads through an
-- RPC (which either runs SECURITY DEFINER or only touches already-public
-- tables); getMatchXgTotals() is the one exception that queries
-- match_external_ids directly with the anon key, to bridge a match's
-- lens_match_id to its Understat external_id before summing shot xG. That
-- first-step query has been silently returning zero bridges for every
-- match, so the "Played" result cards' xG footer (frontend/components/home/
-- fixtures-section.tsx) never rendered for any match, regardless of
-- whether the underlying Understat shot data existed.
CREATE POLICY "Allow public read access to match_external_ids"
  ON public.match_external_ids
  FOR SELECT
  TO anon, authenticated
  USING (true);
