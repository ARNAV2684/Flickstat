-- 0138: remove the leftover WhoScored placeholder rows, which were doubling
-- every statistic for six La Liga clubs.
--
-- ─────────────────────────────────────────────────────────────────────────
-- THE STORY
--
-- 0101 added La Liga WhoScored aliases with INVENTED external_id keys
-- ('real-madrid-ws', 'atletico-short-alias', ...). 0112 found that those keys
-- match nothing, because team_external_ids.external_id for provider
-- 'whoscored' holds the team NAME and no event ever carries the string
-- 'real-madrid-ws'. It fixed the lookup by INSERTING correct rows.
--
-- It did not delete the placeholders. So six clubs ended up with TWO rows
-- carrying the same provider_name:
--
--   lens_team_id   provider    external_id             provider_name
--   9e9168cc…      whoscored   Real Madrid             Real Madrid
--   9e9168cc…      whoscored   real-madrid-ws          Real Madrid
--
-- Joins on external_id were fixed by 0112 and are unaffected: the placeholder
-- simply never matches. Joins on PROVIDER_NAME match both rows, and every
-- event row for those clubs is returned TWICE.
--
-- ─────────────────────────────────────────────────────────────────────────
-- WHAT IT BROKE
--
-- Possession on the fixtures tab, which get_team_fixture_details computes as
-- a share of passes and which joins on provider_name. Barcelona at home:
--
--   vs Racing Santander   shown 53.2%   actually 69.4%
--   vs Rayo Vallecano     shown 51.0%   actually 67.5%
--
-- Sixteen points out, and plausible enough on screen to pass for a fact. It
-- hit any match involving Real Madrid, Real Sociedad, Atlético, Deportivo,
-- Rayo or Racing Santander, across every RPC that joins this way:
-- get_match_by_slug, get_match_flank_stats, get_match_key_events,
-- get_match_momentum_events, get_match_team_stats, get_team_fixture_details.
--
-- Deleting the dead rows fixes all of them at once, which is the right level
-- for this: the bug is in the data, and patching six queries would leave the
-- seventh to be written wrong.
--
-- Safe to delete: checked that no row in raw_whoscored_events_players carries
-- any placeholder string as team_name_ws, so nothing resolves through them.

delete from public.team_external_ids
where provider = 'whoscored'
  and external_id in (
    'real-madrid-ws',
    'real-sociedad-ws',
    'racing-santander-ws',
    'rayo-vallecano-ws',
    'atletico-short-alias',
    'deportivo-short-alias'
  )
  -- Only when the club still has its proper row, so a mistake here cannot
  -- make a club invisible the way 0112 describes.
  and exists (
    select 1 from public.team_external_ids keep
    where keep.provider = 'whoscored'
      and keep.lens_team_id = team_external_ids.lens_team_id
      and keep.external_id = keep.provider_name
  );

-- Stop it coming back. One club per provider name: two rows with the same
-- name is either a duplicate like this one, or a genuine ambiguity about
-- which club an event belongs to. Both are worth refusing at write time
-- rather than discovering as a wrong number on a chart months later.
create unique index if not exists team_external_ids_provider_name_uniq
  on public.team_external_ids (provider, provider_name)
  where provider_name is not null;
