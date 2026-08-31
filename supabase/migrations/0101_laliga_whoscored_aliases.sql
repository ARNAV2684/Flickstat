-- Put Real Madrid back in the La Liga tables.
--
-- 0100 scoped the two comparison panels to one competition-season, and the
-- La Liga press table came back with 14 clubs instead of 20. The six that
-- vanished were never really there -- the unscoped view had simply been
-- large enough to hide the hole.
--
-- Every WhoScored-derived panel resolves a club through team_external_ids:
--
--   array_agg(te.provider_name) WHERE te.provider = 'whoscored'
--   ... JOIN raw_whoscored_events_players e ON e.team_name_ws = ANY(ws_names)
--
-- so a club whose events-feed spelling is not registered joins to nothing
-- and disappears -- silently, as an absent row rather than an error. Six
-- La Liga clubs are in that state, in two different ways:
--
--   NO whoscored row at all
--     Real Madrid, Real Sociedad, Rayo Vallecano, Racing Santander
--
--   REGISTERED UNDER A DIFFERENT SPELLING than the events feed uses
--     Atletico Madrid      events say  Atletico
--     Deportivo de A Coruna            Deportivo
--
-- The second pair is the same divergence that made the squad-coverage
-- guard cry wolf: WhoScored writes one club under several names across
-- its own feeds, and which one you get depends on which feed you read.
-- Manchester City already carries a second alias row for exactly this
-- reason ('Man City'), so the shape here is not new -- La Liga just never
-- got the same treatment.
--
-- WHAT WAS BROKEN BY IT
--
-- Not only the two comparison tables. Anything keyed on ws_names: the
-- club's own pressing zones, chance creation, goal timing, pass network
-- and formation. Real Madrid's analytics tab was reading zero events and
-- rendering empty panels, which the page treats as "no data yet" rather
-- than as a mapping failure.
--
-- Inserted as alias rows with a distinct external_id, because
-- (provider, external_id) is unique and the canonical spelling is already
-- taken for the two clubs that have one.
--
-- The materialized views are refreshed at the end so the tables fill in
-- without waiting for the nightly refresh_all_caches().

insert into team_external_ids (lens_team_id, provider, external_id, provider_name, last_synced)
select t.lens_team_id, 'whoscored', v.external_id, v.provider_name, now()
from (values
  -- club registry name          alias row id                  events-feed spelling
  ('Real Madrid',                'real-madrid-ws',             'Real Madrid'),
  ('Real Sociedad',              'real-sociedad-ws',           'Real Sociedad'),
  ('Rayo Vallecano',             'rayo-vallecano-ws',          'Rayo Vallecano'),
  ('Racing Santander',           'racing-santander-ws',        'Racing Santander'),
  ('Atlético de Madrid',         'atletico-short-alias',       'Atletico'),
  ('Deportivo A Coruña',         'deportivo-short-alias',      'Deportivo')
) as v(team_name, external_id, provider_name)
join teams t on t.name = v.team_name
on conflict (provider, external_id) do update
  set lens_team_id = excluded.lens_team_id,
      provider_name = excluded.provider_name,
      last_synced = now();

refresh materialized view mv_team_press_height;
refresh materialized view mv_team_foul_data;

-- Cached analytics for these clubs were computed with an empty ws_names.
truncate table team_analytics_cache;
