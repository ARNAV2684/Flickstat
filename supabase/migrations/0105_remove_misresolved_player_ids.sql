-- Give Alberto Risco and Javier Rodriguez their identities back.
--
-- Three rows in player_external_ids point a provider id at the wrong
-- person. The resolver's name matcher fell back to plain string
-- containment, which ignores word boundaries, so a shared run of letters
-- was enough to call two people the same:
--
--   "isco"  is inside "alberto risco"
--   "rodri" is inside "javier rodriguez"
--
--   lens_player_id  canonical  provider    external_id  who it really is
--   055c4a04...     Isco       understat   12566        Alberto Risco
--   055c4a04...     Isco       whoscored   523331       Alberto Risco
--   d1a67866...     Rodri      understat   12180        Javier Rodriguez
--
-- Alberto Risco plays for Getafe; Isco is Francisco Roman Alarcon Suarez
-- of Real Betis. They are not the same man, and neither are Rodri and
-- Javier Rodriguez.
--
-- SAFE TO DELETE ONLY NOW
--
-- Deleting these before the matcher was fixed would have been pointless:
-- the next resolver run re-derives them from the same containment check.
-- The commit this migration ships with removes that fallback and requires
-- two shared whole tokens when there is no birthdate to confirm with, so
-- the rows cannot come back. Regression tests cover both pairs.
--
-- WHAT HAPPENS TO THE TWO PLAYERS
--
-- They are left with no canonical record, which is the same state as any
-- unresolved player: they render as "Unknown" until the next resolver run
-- creates them properly. That is strictly better than being filed under
-- someone else's name, which is what silently corrupted Isco's and
-- Rodri's stats and made the season scatter draw them twice.
--
-- VERIFIED THESE ARE THE ONLY THREE
--
-- Swept all 4,412 rows in player_external_ids, comparing each stored
-- provider_player_name against its canonical normalized_name. Five share
-- no whole token and score under 85 on token_sort_ratio. Three are the
-- rows below. The other two are correct and deliberately left alone:
--
--   Felipe Rodrigues da Silva <- "Morato"   his full name ends in Morato
--   Savinho                   <- "Savio"    the same player; a known
--                                           nickname pair, see CLAUDE.md
--
-- Isco keeps understat 2255 and whoscored 82989; Rodri keeps understat
-- 2496 -- their real ids, which is why both still resolve after this.

delete from player_external_ids
where (provider, external_id) in (
  ('understat',  '12566'),   -- Alberto Risco, filed as Isco
  ('whoscored',  '523331'),  -- Alberto Risco, filed as Isco
  ('understat',  '12180')    -- Javier Rodriguez, filed as Rodri
);

-- Both players must still be resolvable afterwards, and neither may keep
-- a second id for the same provider.
do $$
declare
  n integer;
begin
  select count(*) into n
  from player_external_ids
  where lens_player_id = '055c4a04-8663-4e00-b719-db3cae45736f'
    and provider in ('understat', 'whoscored');
  if n <> 2 then
    raise exception 'Isco should hold exactly one understat and one whoscored id, found %', n;
  end if;

  select count(*) into n
  from player_external_ids
  where lens_player_id = 'd1a67866-4fed-47c1-9ff0-47e837ecf80b'
    and provider = 'understat';
  if n <> 1 then
    raise exception 'Rodri should hold exactly one understat id, found %', n;
  end if;
end $$;
