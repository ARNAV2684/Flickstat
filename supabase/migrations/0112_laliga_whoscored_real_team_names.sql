-- Six La Liga clubs were invisible to every match RPC that identifies a side
-- by WhoScored team name.
--
-- team_external_ids.external_id for provider='whoscored' holds the team NAME,
-- not a numeric id. That is the convention the match RPCs rely on:
--
--   JOIN team_external_ids tei
--     ON tei.provider = 'whoscored' AND tei.external_id = e.team_name_ws
--
-- Migration 0101 added La Liga aliases with INVENTED PLACEHOLDER keys instead
-- ('real-madrid-ws', 'atletico-short-alias', ...). They point at the correct
-- canonical teams, so the table looks right, and they are useless in the join:
-- no WhoScored event ever carries the string 'real-madrid-ws'.
--
-- THE SYMPTOM WAS SILENT AND LOOKED LIKE A PRODUCT DECISION.
-- get_match_player_stats() resolves the home side through that join and
-- RETURNS NULL when it fails, so the player-comparison scatter simply did not
-- render on any Real Madrid, Real Sociedad, Atletico, Deportivo, Rayo or
-- Racing match. No error, no empty state -- the section was absent, which
-- reads as "we don't show that here" rather than "this is broken".
--
-- EPL was unaffected because its migration added the real names AND the
-- placeholders; only the La Liga one stopped at placeholders.
--
-- lens_team_id is taken FROM the existing placeholder rows rather than matched
-- by name, which sidesteps the accents that made this hard to spot in the
-- first place ('Atletico' as WhoScored writes it vs 'Atlético de Madrid'
-- canonically), and settles the two ambiguous short names using the mapping
-- whoever wrote 0101 already intended: Deportivo -> Deportivo A Coruña.
insert into public.team_external_ids (lens_team_id, provider, external_id, provider_name)
select x.lens_team_id, 'whoscored', v.ws_name, v.ws_name
from (values
  ('real-madrid-ws',        'Real Madrid'),
  ('real-sociedad-ws',      'Real Sociedad'),
  ('racing-santander-ws',   'Racing Santander'),
  ('rayo-vallecano-ws',     'Rayo Vallecano'),
  ('atletico-short-alias',  'Atletico'),
  ('deportivo-short-alias', 'Deportivo')
) as v(placeholder, ws_name)
join public.team_external_ids x
  on x.provider = 'whoscored' and x.external_id = v.placeholder
on conflict (provider, external_id) do nothing;
