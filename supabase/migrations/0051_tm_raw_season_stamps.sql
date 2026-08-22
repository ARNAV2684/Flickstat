-- Stamp the Transfermarkt raw tables with the competition-season they were
-- observed in — the missing field that let the resolver invent transfers.
--
-- WHAT WENT WRONG (2026-08-22)
--
-- raw_transfermarkt_players is a current-state snapshot with no notion of
-- WHEN a row was true, and raw_transfermarkt_teams had no season either.
-- tm_club_to_team() joins the two on club_id_tm with no filter, so a player
-- row written in March was resolved through August's club list.
--
-- Squad rows for departed clubs never expire. Wolves were relegated, so the
-- August scrape never revisited them — their players kept the club_id the
-- March scraper wrote, which under the old hardcoded club list was 762.
-- 762 is genuinely Newcastle United. Result: 21 Wolves players were
-- "transferred" to Newcastle, and club 762 ended up holding two entire
-- squads at once.
--
-- This is TM-001 resurfacing from the other side. Discovery was fixed so it
-- yields Transfermarkt's true id/name pairing; the raw PLAYER rows still
-- carry the old corrupt ids. The two errors used to cancel. Fixing one
-- uncovered the other.
--
-- The fix is not a better diff. It is recording enough to know whether a
-- row describes the present at all — without that, "which club is this
-- player at now" is unanswerable and any comparison fabricates movement.

-- ── Players ──────────────────────────────────────────────────────────────

alter table public.raw_transfermarkt_players
  add column if not exists last_seen_competition_code text,
  add column if not exists last_seen_season_year      smallint;

-- FK so a scraper config typo fails loudly instead of writing a code no
-- other table knows about — same guard as 0046.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'raw_tm_players_last_seen_competition_fkey'
  ) then
    alter table public.raw_transfermarkt_players
      add constraint raw_tm_players_last_seen_competition_fkey
      foreign key (last_seen_competition_code)
      references public.competitions (code);
  end if;
end $$;

-- Backfill from evidence only, never assumption.
--
-- Every row in this table was observed in the Premier League, so the
-- competition is safe to assert. The season is not: an upsert conflict does
-- not restamp scraped_at, so a March row refreshed in August still reads
-- March, and there is no way to tell them apart after the fact.
--
-- So we assert the minimum that is provably true — these players were seen
-- in 2025/26 — and let the next squad scrape claim 2026 for the ones that
-- are actually there. Rows created on 2026-08-21 are the exception: they
-- did not exist before that run, so they are provably 2026/27.
--
-- This deliberately fails closed. Until the re-scrape lands, a resolver
-- filtered to 2026 sees only the 189 confirmed rows rather than 716
-- unverified ones. Fewer players briefly is correct; fabricated transfers
-- are not.
update public.raw_transfermarkt_players
set last_seen_competition_code = 'EPL',
    last_seen_season_year = case
      when scraped_at::date = date '2026-08-21' then 2026
      else 2025
    end
where last_seen_competition_code is null;

create index if not exists raw_tm_players_last_seen_idx
  on public.raw_transfermarkt_players (last_seen_competition_code, last_seen_season_year);

comment on column public.raw_transfermarkt_players.last_seen_competition_code is
  'Competition whose squad pages last listed this player. Written on every squad scrape.';
comment on column public.raw_transfermarkt_players.last_seen_season_year is
  'Season start year this player was last seen in a squad. A player absent from the current season keeps the older value and must be treated as departed — NOT relabelled to whatever club now owns their stale club_id_tm.';

-- ── Teams ────────────────────────────────────────────────────────────────

alter table public.raw_transfermarkt_teams
  add column if not exists competition_code   text,
  add column if not exists season_start_year  smallint;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'raw_tm_teams_competition_fkey'
  ) then
    alter table public.raw_transfermarkt_teams
      add constraint raw_tm_teams_competition_fkey
      foreign key (competition_code) references public.competitions (code);
  end if;
end $$;

-- The 20 clubs in the 2026/27 Premier League plus the three promoted sides
-- were all re-discovered by the August run (store_teams upserts without
-- scraped_at, which is why 17 of them still read 2026-03-23 despite being
-- refreshed). Their id/name pairings are current and correct.
update public.raw_transfermarkt_teams
set competition_code = 'EPL', season_start_year = 2026
where club_id_tm not in ('543', '1132', '379');

-- These three were NOT re-discovered in August, because Wolves, Burnley and
-- West Ham were relegated. They are leftovers from the March run and carry
-- its corrupt pairings. Stamping them 2025 takes them out of the 2026
-- resolution path without destroying the record.
update public.raw_transfermarkt_teams
set competition_code = 'EPL', season_start_year = 2025
where club_id_tm in ('543', '1132', '379');

-- Two of those three names are provably wrong and are corrected here.
--
-- The evidence is internal, not recall: ids 1132 and 1148 both claimed
-- "Brentford FC", which cannot both be true. 1148 holds the real Brentford
-- squad (its August arrivals are Brentford signings), so 1132 is not
-- Brentford. No Wolverhampton row exists anywhere in the table even though
-- 543 is present. Transfermarkt's own ids are 543 = Wolverhampton
-- Wanderers and 1132 = Burnley, which is the only assignment consistent
-- with both facts.
update public.raw_transfermarkt_teams
set name_tm = 'Wolverhampton Wanderers' where club_id_tm = '543';
update public.raw_transfermarkt_teams
set name_tm = 'Burnley FC'              where club_id_tm = '1132';

-- The scraper upserts on club_id_tm alone, which is what let a relegated
-- club's row survive into the next season's lookup. Key on the
-- competition-season too, so each season keeps its own club list.
alter table public.raw_transfermarkt_teams
  drop constraint if exists raw_transfermarkt_teams_pkey;

alter table public.raw_transfermarkt_teams
  add primary key (club_id_tm, competition_code, season_start_year);

comment on column public.raw_transfermarkt_teams.season_start_year is
  'Season this club list was discovered for. Part of the primary key: a relegated club must not linger in next season''s lookup.';
