-- Contract expiry from Transfermarkt.
--
-- Nullable and expected to be null for a long while. It is only readable
-- from a player's profile page, and a --squads-only run deliberately skips
-- those for players it already knows — so existing players stay null until
-- a full profile pass runs. New signings get it immediately, because their
-- profile is visited by definition.
--
-- NOT biographical, which matters for how it is refreshed. Date of birth
-- and height never change; contract expiry changes on every renewal. The
-- scraper groups it under CONTRACT_FIELDS for exactly that reason, and
-- anything displaying it should be honest that it reflects the last full
-- scrape rather than today.
--
-- Stored as a date, not text: "no contract on record" (youth players, free
-- agents) is a real state that must read as NULL rather than as a string
-- like "-", and a date column makes "expires within N months" a comparison
-- instead of a parse.

alter table public.raw_transfermarkt_players
  add column if not exists contract_expires_tm date;

comment on column public.raw_transfermarkt_players.contract_expires_tm is
  'Contract expiry from the Transfermarkt profile page. NULL means unknown or none on record — never assume expired. Refreshed only by a full profile scrape, not by --squads-only.';
