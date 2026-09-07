-- Seven footballers exist twice in `players`.
--
-- Found while chasing missing photos: Nemanja Gudelj and Matteo Prati were
-- reported as "TheSportsDB has no image", and TheSportsDB has one — on their
-- OTHER canonical row. Once that was visible the pattern was unmistakable,
-- and it is the same split every time:
--
--     Transfermarkt row            Understat / WhoScored row
--     ---------------------------  ---------------------------
--     has date_of_birth            NO date_of_birth
--     transfermarkt, thesportsdb   understat, whoscored, fpl
--     has the photo                usually has no photo
--
-- Transfermarkt creates the canonical player (it is master). The Understat
-- and WhoScored resolvers are supposed to MAP onto that player and instead
-- failed to find him and created a second one. So the identity and the
-- picture end up on one row while every statistic lands on the other, and
-- both are half a player.
--
-- That also explains a symptom that looked unrelated: these are exactly the
-- rows with no date_of_birth, which is why they kept failing every
-- DOB-anchored provider match. The missing DOB was not the disease, it was
-- the fingerprint of a row that was never supposed to exist.
--
-- MERGE DIRECTION: the Transfermarkt row survives. It is master by
-- architecture, it carries the date of birth every other matcher corroborates
-- against, and it already holds the photo. The duplicate's provider ids move
-- onto it — which is what actually repairs these players, because
-- `understat` is what mv_player_radar and every stat reader join through.
-- After this the survivor has the identity AND the statistics.
--
-- Soft delete, not DELETE. The FKs cascade, so a hard delete would destroy
-- the loser's aliases and media links before anyone could look at them, and
-- an identity merge is exactly the operation you want to be able to inspect
-- afterwards. Every reader already filters on `deleted_at is null`.
--
-- The pairs are written out rather than derived from a heuristic. The
-- heuristic that FOUND them (equal surname, one first name a prefix of the
-- other, compatible dob) is good enough to investigate with and not good
-- enough to merge identities on unattended — the same shape matched Quinten
-- and Jurrien Timber in the FPL resolver, and Wesley Fofana against David
-- Datro Fofana in the roster matcher. Each of these seven was read
-- individually. A fresh database rebuilt from the scrapers will not have
-- these ids and this becomes a no-op, which is correct.
--
-- NOT FIXED HERE: whatever makes the Understat/WhoScored resolver create a
-- player instead of matching one. Until that is found this will recur, and
-- the query at the bottom of this file is how to detect it again.
do $mig$
declare
  r record;
  merged int := 0;
begin
  for r in
    select * from (values
      -- keeper (transfermarkt, has dob)      loser (understat/whoscored)          who
      ('f017a44d-7197-4d8a-af9b-c069a281c918','8be2b4ba-a81d-4631-bf1a-7a583986a55f','Ezzalzouli'),
      ('499fa45c-2629-4c70-abb7-c6f5dfbb69e0','3368fff3-604c-4de7-bb49-b7f6c58de3f1','Arnau Martinez'),
      ('4d400bec-ced0-4d95-984a-bf8cd8cf53c8','872bd5e0-872b-40b4-880a-8850bfae0dc4','Ayyoub Bouaddi'),
      ('baf3b109-ce16-4f81-8d76-0c2efb241dda','2cad896b-78b4-4e8c-8c02-f1761ccbf6ca','Exequiel Palacios'),
      ('c2a60fad-7d3a-40a2-860c-c989bfe04573','2099e3e0-af1e-4f54-b52d-c18546555581','Matteo Prati'),
      ('39fd0ea1-d9e5-4d67-b5c5-42f0552466db','9b3bef3a-29a9-47e3-afef-bf7cd3d491bb','Mohamed-Ali Cho'),
      ('c0df56e0-31ef-4880-94a1-9209339b9572','fe563f79-fd2d-4ad9-b59c-d5da059bf255','Nemanja Gudelj')
    ) as t(keeper, loser, label)
  loop
    -- A pair already merged, or absent on a rebuilt database, is skipped
    -- rather than failing the migration.
    if not exists (select 1 from players where lens_player_id = r.keeper::uuid and deleted_at is null)
       or not exists (select 1 from players where lens_player_id = r.loser::uuid and deleted_at is null)
    then
      raise notice 'skipping % — pair not present and live', r.label;
      continue;
    end if;

    -- Keep the duplicate's display name findable. The survivor's slug is its
    -- own normalized_name, so /player/<loser slug> stops resolving; the alias
    -- keeps search working for whichever spelling someone knows him by.
    insert into player_aliases (lens_player_id, alias, source)
    select r.keeper::uuid, pl.name, 'duplicate-merge'
    from players pl
    where pl.lens_player_id = r.loser::uuid
      and not exists (
        select 1 from player_aliases a
        where a.lens_player_id = r.keeper::uuid and lower(a.alias) = lower(pl.name));

    -- (provider, external_id) is globally unique, so a row can only ever have
    -- one owner — reassigning it cannot collide.
    update player_external_ids set lens_player_id = r.keeper::uuid
     where lens_player_id = r.loser::uuid;

    update player_aliases a set lens_player_id = r.keeper::uuid
     where a.lens_player_id = r.loser::uuid
       and not exists (select 1 from player_aliases k
                        where k.lens_player_id = r.keeper::uuid
                          and lower(k.alias) = lower(a.alias));
    delete from player_aliases where lens_player_id = r.loser::uuid;

    update media_players m set lens_player_id = r.keeper::uuid
     where m.lens_player_id = r.loser::uuid
       and not exists (select 1 from media_players k
                        where k.lens_player_id = r.keeper::uuid and k.media_id = m.media_id);
    delete from media_players where lens_player_id = r.loser::uuid;

    -- Fill any identity field the survivor happens to be missing. Never
    -- overwrite: the Transfermarkt row is the authority on all of these.
    update players k set
      date_of_birth = coalesce(k.date_of_birth, l.date_of_birth),
      nationality   = coalesce(k.nationality,   l.nationality),
      position      = coalesce(k.position,      l.position),
      height        = coalesce(k.height,        l.height),
      photo_url     = coalesce(k.photo_url,     l.photo_url),
      cutout_url    = coalesce(k.cutout_url,    l.cutout_url)
    from players l
    where k.lens_player_id = r.keeper::uuid and l.lens_player_id = r.loser::uuid;

    update players set deleted_at = now() where lens_player_id = r.loser::uuid;
    merged := merged + 1;
  end loop;

  raise notice 'merged % duplicate player(s)', merged;
end
$mig$;

-- The survivors now own the understat/whoscored ids the percentile views join
-- through, so the views must be rebuilt or those players stay missing from
-- every ranking until the next nightly run.
select public.refresh_percentile_floors();
select public.refresh_radar_caches();

-- ─── Detection query, for when this recurs ──────────────────────────────
-- The resolver bug behind these is NOT fixed, so run this after a resolver
-- pass. It is a lead to investigate, never a merge to apply blind.
--
--   with p as (
--     select lens_player_id, name, date_of_birth,
--            split_part(normalized_name,' ',
--              array_length(string_to_array(normalized_name,' '),1)) as surname,
--            split_part(normalized_name,' ',1) as firstname
--     from players where deleted_at is null
--       and array_length(string_to_array(normalized_name,' '),1) >= 2
--   )
--   select a.name, b.name, a.date_of_birth, b.date_of_birth
--   from p a join p b
--     on a.lens_player_id < b.lens_player_id
--    and a.surname = b.surname
--    and length(least(a.firstname,b.firstname)) >= 3
--    and (b.firstname like a.firstname||'%' or a.firstname like b.firstname||'%')
--    and (a.date_of_birth is null or b.date_of_birth is null
--         or a.date_of_birth = b.date_of_birth);
