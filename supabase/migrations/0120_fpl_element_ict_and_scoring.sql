-- raw_fpl_elements: hoist the ICT block and the rest of the scoring counters
-- out of raw_json into real columns.
--
-- FOR THE REPLACEMENT-SUGGESTIONS TABLE (frontend/FPL_REPLACEMENT_SUGGESTIONS_PLAN.md
-- §0.3). That table shows every number FPL publishes about a player side by
-- side with every other candidate in his position, and roughly half of what it
-- needs was never hoisted: 0106 took ~30 of bootstrap's ~109 element fields and
-- left influence/creativity/threat/ICT, the clean-sheet and card counters, and
-- expected_goals_conceded in raw_json.
--
-- WHY COLUMNS RATHER THAN `raw_json->>'ict_index'` IN THE READ FUNCTION.
-- Both work. Columns win on three counts, and the third is the one that
-- decided it:
--
--   1. The scraper already hoists a set exactly like this one, so this is the
--      established shape rather than a new one (backend/scrapers/fpl.py).
--   2. The type is declared once here instead of cast at every read site, and
--      a cast written twice is a cast written differently twice.
--   3. More columns are coming to that table. The cheap thing to repeat should
--      be "add a column", not "add another ::numeric cast to a growing select".
--
-- EVERY CAST IS FROM TEXT, AND EVERY ONE IS `nullif(..., '')`. `->>` yields
-- text whatever the underlying JSON type, so the integer counters and the
-- string-valued ICT fields are handled identically. The nullif matters because
-- FPL sends `""` — not null, and not an omitted key — for a player it has no
-- figure for, and `''::integer` is an error rather than a null.
--
-- SAFE AGAINST A MISSPELLED FIELD NAME. `->>` on a key that does not exist
-- returns null, so a wrong name here yields a column of nulls rather than a
-- failed migration, and the frontend renders those as an em dash. Confirm
-- against a live bootstrap payload anyway:
--   select count(ict_index), count(expected_goals_conceded) from raw_fpl_elements;
-- Zero on either means the name is wrong, not that the data is missing.
--
-- IDEMPOTENT. `add column if not exists` plus an unconditional backfill, so a
-- re-run is a no-op on the schema and a refresh on the data.

-- ─── Columns ────────────────────────────────────────────────────────────────
-- Numerics: FPL publishes these as decimal STRINGS ("1234.5", "0.87").
alter table public.raw_fpl_elements
  add column if not exists influence                numeric,
  add column if not exists creativity               numeric,
  add column if not exists threat                   numeric,
  add column if not exists ict_index                numeric,
  add column if not exists expected_goals_conceded  numeric;

-- Counters: integers in the payload, and season totals rather than per-match.
alter table public.raw_fpl_elements
  add column if not exists clean_sheets       integer,
  add column if not exists goals_conceded     integer,
  add column if not exists own_goals          integer,
  add column if not exists penalties_saved    integer,
  add column if not exists penalties_missed   integer,
  add column if not exists yellow_cards       integer,
  add column if not exists red_cards          integer,
  add column if not exists saves              integer,
  add column if not exists bonus              integer,
  add column if not exists bps                integer;


-- ─── Backfill ───────────────────────────────────────────────────────────────
-- One statement, not fifteen: the row is rewritten either way, so splitting it
-- per column would rewrite the whole table fifteen times.
update public.raw_fpl_elements set
  influence               = nullif(raw_json->>'influence', '')::numeric,
  creativity              = nullif(raw_json->>'creativity', '')::numeric,
  threat                  = nullif(raw_json->>'threat', '')::numeric,
  ict_index               = nullif(raw_json->>'ict_index', '')::numeric,
  expected_goals_conceded = nullif(raw_json->>'expected_goals_conceded', '')::numeric,
  clean_sheets            = nullif(raw_json->>'clean_sheets', '')::integer,
  goals_conceded          = nullif(raw_json->>'goals_conceded', '')::integer,
  own_goals               = nullif(raw_json->>'own_goals', '')::integer,
  penalties_saved         = nullif(raw_json->>'penalties_saved', '')::integer,
  penalties_missed        = nullif(raw_json->>'penalties_missed', '')::integer,
  yellow_cards            = nullif(raw_json->>'yellow_cards', '')::integer,
  red_cards               = nullif(raw_json->>'red_cards', '')::integer,
  saves                   = nullif(raw_json->>'saves', '')::integer,
  bonus                   = nullif(raw_json->>'bonus', '')::integer,
  bps                     = nullif(raw_json->>'bps', '')::integer;


-- No index. Every one of these is a DISPLAY column read for a set of rows
-- already selected by position and price — never a predicate, never a join
-- key. An index on ict_index would be paid for on every nightly upsert of 650
-- rows and used by nothing.
