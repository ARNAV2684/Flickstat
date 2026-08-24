-- Merge 34 duplicate canonical players into the records they belong to.
--
-- Two distinct causes, found together and fixed together.
--
-- GROUP A - 22 Understat-only records
--
-- Understat writes short forms and bare surnames: "Kepa" for Kepa
-- Arrizabalaga, "Gimenez" for Jose Maria Gimenez, "Alex Grimaldo" for
-- Alejandro, "Mat Ryan" for Mathew. Phase 4c matches on name at an 85%
-- fuzzy threshold and these sit at 0.28-0.72 similarity, below the bar, so
-- it created a new canonical player instead of matching.
--
-- Name distance CANNOT settle these. The genuine pairs and the false ones
-- occupy the same similarity band, so pairing was decided on club instead,
-- and the ambiguous cases were refused. Three lookalikes are deliberately
-- NOT merged, and each is a real, separate player:
--
--   Jota Silva         Forest's Portuguese winger. Three other Silvas at
--                      Forest; nothing separates them by name.
--   Alvaro Fernandez   At Real Madrid. No Fernandez on Real Madrid's books
--                      in any other feed, so there is nothing to merge to.
--   Youssef Lekhedim   Shares only a FIRST name with Youssef Enriquez, who
--                      plays for the same club. Different surnames.
--
-- Two merges specifically survived a club check that a name check would
-- have failed: "Guemissongui Ouattara" is Ipswich's Abdoul, not Brentford's
-- Dango; "Juan Camilo Hernandez" is Betis's Cucho, not Espanyol's Javi.
--
-- Keyed on (understat id -> whoscored id). Both are stable provider ids;
-- the lens uuids are generated and must not be hardcoded.
--
-- GROUP B - 12 Transfermarkt-only records
--
-- Same person, IDENTICAL name, IDENTICAL date of birth, created days ago by
-- the 2026/27 Transfermarkt ingest alongside a record that already existed
-- from WhoScored and Understat.
--
-- This is a resolver gap rather than a naming problem: Phase 4a creates
-- canonical players from Transfermarkt and never asks whether one already
-- exists from another provider, so any player the other feeds saw FIRST
-- gets a second record the moment Transfermarkt covers them. It will happen
-- again on the next competition unless Phase 4a learns to look.
--
-- Matched on name AND date of birth, which is exact - no fuzziness, no
-- judgement - and guarded to exactly two records per pair.
--
-- The winner is always the record carrying more providers, so the merge
-- preserves the most linkage. Losers hold only providers the winner lacks,
-- so no (provider, external_id) collision is possible.

-- --- GROUP A ------------------------------------------------------------

create temporary table _us_merges (us_ext_id text, ws_ext_id text) on commit drop;

insert into _us_merges (us_ext_id, ws_ext_id) values
  ('9297',  '409740'),   -- Abdelkabir Abqar      -> Abdel Abqar           (Getafe)
  ('11825', '447835'),   -- Abderrahmane Rebbach  -> Abde Rebbach          (Alaves)
  ('11866', '107252'),   -- Alex Grimaldo         -> Alejandro Grimaldo    (Atletico)
  ('14396', '440159'),   -- Alexander Freeman     -> Alex Freeman          (Villarreal)
  ('6400',  '280060'),   -- Antonio Martinez      -> Toni Martinez         (Alaves)
  ('8056',  '384005'),   -- Arnaud Kalimuendo M.  -> Arnaud Kalimuendo     (Forest)
  ('13200', '544982'),   -- Fernando Lopez        -> Fer Lopez             (Wolves 25/26)
  ('8271',  '391082'),   -- Fernando Nino         -> Fer Nino              (Elche)
  ('2278',  '135914'),   -- Gimenez               -> Jose Maria Gimenez    (Atletico)
  ('10485', '433937'),   -- Guemissongui Ouattara -> Abdoul Ouattara       (Ipswich)
  ('6986',  '362551'),   -- Hamed Junior Traore   -> Hamed Traore          (Bournemouth)
  ('13779', '443545'),   -- Jair                  -> Jair Cunha            (Forest)
  ('13310', '540468'),   -- Jamaldeen Jimoh       -> Jamaldeen Jimoh-Aloba (Villa)
  ('2280',  '115917'),   -- Jonny                 -> Jonny Otto            (Alaves)
  ('6954',  '362501'),   -- Juan Camilo Hernandez -> Cucho Hernandez       (Betis)
  ('5061',  '113880'),   -- Kepa                  -> Kepa Arrizabalaga     (Arsenal)
  ('5110',  '323236'),   -- Mariano               -> Mariano Diaz          (Alaves)
  ('2385',  '81523'),    -- Mat Ryan              -> Mathew Ryan           (Levante)
  ('10494', '434138'),   -- Pablo Barrios Rivas   -> Pablo Barrios         (Atletico)
  ('12742', '464952'),   -- Peque                 -> Peque Fernandez       (Sevilla)
  ('2555',  '270504'),   -- Remiro                -> Alex Remiro           (Real Sociedad)
  ('2229',  '56057');    -- Yuri                  -> Yuri Berchiche        (Athletic)

do $grpa$
declare
  r        record;
  v_loser  uuid;
  v_winner uuid;
  n_merged int := 0;
begin
  for r in select * from _us_merges loop
    select lens_player_id into v_loser
      from public.player_external_ids
     where provider = 'understat' and external_id = r.us_ext_id;

    select lens_player_id into v_winner
      from public.player_external_ids
     where provider = 'whoscored' and external_id = r.ws_ext_id;

    -- Skip rather than fail, so this migration stays re-runnable: a pair
    -- already merged resolves both ids to the same player.
    if v_loser is null or v_winner is null or v_loser = v_winner then
      continue;
    end if;

    update public.player_external_ids
       set lens_player_id = v_winner
     where lens_player_id = v_loser;

    -- Aliases carry no uniqueness constraint, so move only the ones the
    -- winner does not already have and drop the duplicates.
    delete from public.player_aliases a
     where a.lens_player_id = v_loser
       and exists (select 1 from public.player_aliases b
                    where b.lens_player_id = v_winner and b.alias = a.alias);

    update public.player_aliases
       set lens_player_id = v_winner
     where lens_player_id = v_loser;

    delete from public.players where lens_player_id = v_loser;
    n_merged := n_merged + 1;
  end loop;

  raise notice 'Group A: merged % Understat-only duplicates', n_merged;
end $grpa$;

-- --- GROUP B ------------------------------------------------------------

do $grpb$
declare
  r        record;
  n_merged int := 0;
begin
  for r in
    with dupes as (
      select p.normalized_name, p.date_of_birth
      from public.players p
      where p.date_of_birth is not null
      group by 1, 2
      having count(*) = 2          -- exactly two; anything else is not this bug
    ),
    ranked as (
      select p.lens_player_id, p.normalized_name, p.date_of_birth,
             row_number() over (
               partition by p.normalized_name, p.date_of_birth
               order by (select count(*) from public.player_external_ids pe
                          where pe.lens_player_id = p.lens_player_id) desc,
                        p.created_at asc
             ) as rn
      from public.players p
      join dupes d on d.normalized_name = p.normalized_name
                  and d.date_of_birth  = p.date_of_birth
    )
    select w.lens_player_id as winner, l.lens_player_id as loser
    from ranked w
    join ranked l on l.normalized_name = w.normalized_name
                 and l.date_of_birth  = w.date_of_birth
                 and l.rn = 2
    where w.rn = 1
      -- Only merge when the loser adds providers the winner lacks. Two
      -- records sharing a provider are not a split record, and merging them
      -- would violate (provider, external_id) anyway.
      and not exists (
        select 1
        from public.player_external_ids a
        join public.player_external_ids b on b.provider = a.provider
        where a.lens_player_id = w.lens_player_id
          and b.lens_player_id = l.lens_player_id
      )
  loop
    update public.player_external_ids
       set lens_player_id = r.winner
     where lens_player_id = r.loser;

    delete from public.player_aliases a
     where a.lens_player_id = r.loser
       and exists (select 1 from public.player_aliases b
                    where b.lens_player_id = r.winner and b.alias = a.alias);

    update public.player_aliases
       set lens_player_id = r.winner
     where lens_player_id = r.loser;

    -- Transfermarkt positions are finer than WhoScored's ("Centre-Forward"
    -- vs "Forward") and normalize_player_role() reads this column for the
    -- grade pools, so take the loser's only where the winner has none.
    update public.players w
       set position   = coalesce(w.position, l.position),
           height     = coalesce(w.height, l.height),
           updated_at = now()
      from public.players l
     where w.lens_player_id = r.winner and l.lens_player_id = r.loser;

    delete from public.players where lens_player_id = r.loser;
    n_merged := n_merged + 1;
  end loop;

  raise notice 'Group B: merged % Transfermarkt-only duplicates', n_merged;
end $grpb$;
