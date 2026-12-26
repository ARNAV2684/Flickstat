# FPL manager-gameweek dataset — database design

Companion to `FPL_MANAGER_DATASET_DESIGN.md` (the brainstorm). That document
decides **what** to store and why (D1–D17). This one decides **how it sits in
Postgres**: grain, keys, indexes, write path, maintenance. Every decision is
given with the measurement or the concrete failure it is based on.

**STATUS (2026-11-07):**

| Migration | Production (Lens_EU) |
|---|---|
| `0151_fpl_manager_dataset.sql`: manager tables + two helpers | **Applied** 2026-11-07, history version `20261107112453`, verified |
| `0152_fpl_manager_dataset_lock_down.sql`: revoke public-key SELECT on the 0151 tables, per 0143 | Written, **not applied** |
| `0150_fpl_season_key.sql`: season key on the raw tables + five RPCs | **Not applied**: must land in the same window as the scraper change reaching `main` |

- **Number collision:** production already holds `0150_service_role_statement_timeout`
  (applied 2026-11-03 from `origin/azeem/fix-scraper-runner`, not merged here).
  Production records migrations by timestamp, so the two `0150_` names do not
  conflict, and the repo already tolerates duplicates (0106, 0133).
- `supabase/migrations/0150_fpl_season_key.sql` adds the season key to the
  existing raw tables and scopes five RPCs to the current season.
- `supabase/migrations/0151_fpl_manager_dataset.sql` adds the manager tables
  and two helper functions.
- `backend/scrapers/fpl.py` and `backend/scrapers/fpl_history.py` send the
  season. They **must ship together with 0150** (see DB8).
- Nothing writes to the 0151 tables yet. The weekly ingestion job is the next
  piece of work.
- The brainstorm's §5 understanding lock was still marked "awaiting
  confirmation" when this was written. If an answer there changes, re-check the
  decisions that cite it.

How to read this file:
- **Part A** explains every idea in plain language, with FPL examples. Start
  there if databases are new to you.
- **Part B** is the engineering record: the decisions, the measurements and
  the test results.

---

# Part A — explained simply

## A1. The ideas you need, in plain words

**Table, row, column.** A table is a spreadsheet with strict rules. Each row is
one thing; each column is one fact about it. In `fpl_manager_gameweeks`, one
row reads: *manager 555, season 2026/27, gameweek 9, 71 points, captain in
slot 7*.

**Grain.** The grain is what *one row means*. "One row per manager per
gameweek" and "one row per player in a squad" are different grains. They give
very different table sizes for the same information, which is decision DB1.

**Primary key (PK).** The column, or columns, that make a row unique, like a
roll number. The database refuses a second row with the same key. That is
useful, but only if the key is *really* unique. FPL numbers its gameweeks 1–38
**every season**, so "gameweek 1" is not unique once you store two seasons. A
key of `event_id` alone lets 2027/28's GW1 silently overwrite 2026/27's GW1.
This was demonstrated in a test (§9.1), and migration 0150 fixes it by making
the key `(season_start_year, event_id)`.

**Index.** A shortcut for finding rows without reading the whole table, like
the index at the back of a book. Every index makes **reads faster and writes
slower**, because each new row must also be added to every index. So you add
an index only for a question you really ask.

**B-tree index.** The normal kind. It works like a phone book sorted by name:
it can jump straight to "manager 555". It is precise, but big: one entry for
every row.

**BRIN index.** "Block Range INdex". Instead of listing every row, it labels
each *shelf* of the table: "this shelf only holds gameweeks 9 to 10". It is
tiny (kilobytes rather than megabytes) and only works when the rows are
already stored in order. Ours are, because each weekly run adds a whole
gameweek after the previous one. That is decision DB3.

**Array column.** One cell holding a list. `pick_codes` holds the 15 players of
a squad in order, `{400,100,101,…}`. `pick_codes[7]` is the 7th player and
`pick_codes[12:15]` is the bench. That is decision DB1.

**Upsert.** "Insert this row, and if it already exists, do something else."
`ON CONFLICT DO UPDATE` overwrites the row. `ON CONFLICT DO NOTHING` skips it.

**Dead tuple.** Postgres never edits a row in place. An update writes a *new
copy* and marks the old one dead. It is like correcting a notebook by crossing
out a line and writing it again below. The crossed-out lines still take up
space until a clean-up job called **VACUUM** erases them. Updating a row to
the *same* values still creates a dead copy, which is why decision DB5 uses
`DO NOTHING`.

**Migration.** A numbered SQL script that changes the database's structure.
It runs once, in order (`0150` before `0151`), and inside a **transaction**,
which means all or nothing. If any line fails, every change in that file is
undone. The test in §9.3 relies on this.

**RLS (row level security) and RPCs.** Our raw tables are a locked room: RLS is
on and there are no policies, so the browser can read nothing directly. The
website asks a **SECURITY DEFINER function** (an "RPC", e.g.
`get_fpl_current_event`) instead. That function runs with the owner's keys,
like a receptionist who fetches only what you are allowed to see.

**Default value.** What a column gets if the insert does not say. Defaults can
hide bugs: a default of `2026` would quietly label 2027/28 data as 2026. So
0150 uses the default only while adding the column, then removes it (DB8).

**Selection bias.** If you pick "today's top 5,000 managers" and then study
their *earlier* gameweeks, you are only looking at people whose earlier weeks
went well. A model trained on that learns that "risky moves always pay off",
because the managers whose risks failed are not in the group. Those rows are
"selected on outcome". Decision DB4 is about how we label them.

## A2. The whole fantasy database at a glance

Three layers. Data flows top to bottom: FPL's API → the pipeline (Python on the
Actions cron) → tables → RPCs → the website.

**Player side (already built, 0106–0133).** The same for every user.

| Table | One row is… | Filled by |
|---|---|---|
| `raw_fpl_elements` | a player, as of right now (price, injury, form) | `scrapers/fpl.py`, nightly |
| `raw_fpl_teams` | a club | nightly |
| `raw_fpl_events` | a gameweek, **per season** since 0150 | nightly |
| `raw_fpl_fixtures` | a match, **per season** since 0150 | nightly |
| `raw_fpl_element_history` | a player in one match, **per season** since 0150 | `scrapers/fpl_history.py`, weekly |
| `raw_fpl_element_history_past` | a player's whole past season | weekly |
| `fpl_player_daily` | a player on one day (price and ownership over time) | nightly |
| `fpl_price_changes`, `fpl_status_changes` | one price move / one injury-news change | nightly |
| `fpl_game_daily` | the game on one day (total managers) | nightly |
| `raw_fpl_element_types`, `raw_fpl_chips`, `raw_fpl_phases` | lookups: positions, chips, months | nightly |

**Read layer (RPCs).** The `get_fpl_*` functions are how the website reads all
of the above. Five of them now filter on `fpl_current_season()` (0150).

**Manager side (new, 0151).** What managers did. Not shown on the site; it
exists to train models.

| Table | One row is… |
|---|---|
| `fpl_manager_gameweeks` | one manager's gameweek: squad (15 codes), captain, chip, points, rank, money |
| `fpl_manager_transfers` | one transfer: who came in, who went out, both prices, when |
| `fpl_manager_seasons` | one manager's season (when they joined) |
| `fpl_manager_past_seasons` | one manager's finished season (points, final rank) |
| `fpl_manager_memberships` | one reason we track a manager: linked user, top cohort or random control |
| `fpl_manager_league_standings` | a linked user's rank in one mini-league in one gameweek |
| `fpl_player_deadline` | a player as managers saw him at one deadline |
| `fpl_ingest_runs`, `fpl_ingest_failures` | bookkeeping: each pipeline run, and each manager it failed to fetch |

The link between a FlickStat account and an FPL team is
`profiles.fpl_manager_id` (0106). Nothing in the manager tables stores a
FlickStat user id. DB4 explains why.

---

# Part B — the engineering record

Method: the database-optimizer workflow (baseline → bottlenecks → design →
validate → monitor). There was no table to `EXPLAIN` yet, so the **baseline was
the layout the brainstorm implies** (§4.7: one row per pick). It was built next
to the proposed layout on a throwaway local PostgreSQL cluster, with synthetic
data at year-1 and year-3 volume, and the same queries were run against both.
Caveats are in §7.

## 0. Decisions at a glance

| # | Decision | Measured or concrete reason |
|---|---|---|
| DB1 | The 15 picks are **typed arrays on one manager-gameweek row**, not 15 rows | 7.6× smaller (437 MB vs 3.3 GB at year 3); faster or equal on every access pattern; 6× faster weekly write |
| DB2 | PK is `(manager_id, season_start_year, event)`: manager first | Matches the writer and the one interactive reader; the season-first order cost the baseline a second 70 MB B-tree |
| DB3 | **BRIN**, not B-tree, on `(season_start_year, event)` | 56 kB vs ~50–70 MB at year 3; serves the per-GW export in 10 ms because the weekly append *is* the physical order |
| DB4 | Linked/top/random is a **membership table keyed by draw**; `selected_on_outcome` is **derived, not stored**; the linked membership holds **no user id** | The same row is clean for one population and biased for another, and a column cannot say both; D7 then holds by construction |
| DB5 | Writes are **insert-only, `ON CONFLICT DO NOTHING`**; corrections go through a guarded `UPDATE` | One weekly `DO UPDATE` re-send left 175,000 dead tuples and grew the table 23 → 41 MB; `DO NOTHING` left 0 |
| DB6 | The ledger stores **failures only**; "done" means the fact row exists | Saves ~266k rows a season and a second source of truth; the missing-set query is a 2.6 ms anti-join |
| DB7 | A small `fpl_player_deadline` snapshot, taken by one call just after each deadline | Rebuilding "as of the deadline" from the nightly change logs gets late news wrong |
| DB8 | Season retrofit: `season_start_year smallint`, added with a default that is **dropped in the same migration** | Metadata-only (filenode unchanged, no rewrite); a scraper that forgets the season then fails loudly instead of stamping 2026 forever |
| DB9 | Narrow types: `smallint` for season, GW, slots and money in tenths; `bigint` ids per house convention; ~~no manager names~~ (names added in 0174, D19) | Every byte is paid ~1.6M times by year 3 |
| DB10 | Raw payloads in Storage, not `jsonb` (confirms D12) | Never queried; would sit in every backup and PITR window |
| DB11 | **No partitioning** yet, with a stated trigger | Largest table is 1.6M rows / 437 MB at year 3; partitioning costs more than it saves below ~10M rows |
| DB12 | Parquet export uses `COPY` over a direct connection, not PostgREST paging | PostgREST's 8 s limit already killed one pipeline query (0145); paging 800k rows with `OFFSET` is quadratic |
| DB13 | When sharding arrives (D17), shard by `manager_id % N`, **never by cohort** | Cohorts overlap; sharding by cohort fetches a dual-member manager twice, and the binding budget is FPL calls |

---

## 1. The workload

**Postgres is the system of record and the ingestion target here. It is not
the analytics engine.** D13 already sends training through frozen Parquet
exports. So the indexing rule for these tables is: **index for the writer and
for the one interactive read path, and for nothing else.** Analytical questions
("how often does the top 5k captain the most-owned player?") are answered in
Parquet, where a scan is free, and they do not get to add write cost to
production.

The access patterns that do run against Postgres:

| | Pattern | Who | Frequency |
|---|---|---|---|
| W1 | Insert one GW for every tracked manager | weekly Actions run | once per GW |
| W2 | Re-run: fetch and insert only what is missing | same job, on resume | rare |
| Q1 | One linked user's season history | a SECURITY DEFINER RPC, if a feature ever needs it (A5) | interactive |
| Q2 | Every row for one GW | Parquet export | once per GW |
| Q3 | Cohort ownership of one player in one GW | ad hoc / sanity checks | rare |
| Q4 | Expected managers minus captured managers, for one GW | the resume logic and the coverage report | per run |

Volume follows D17 (never drop, top up each season):

| | Managers tracked | Manager-GWs that season | Cumulative manager-GWs | Cumulative pick rows if one row per pick |
|---|---|---|---|---|
| Year 1 (2026/27) | ~7k | 266k | 266k | 4.0M |
| Year 2 (2027/28) | ~14k | 532k | 798k | 12.0M |
| Year 3 (2028/29) | ~21k | 798k | 1.6M | 23.9M |

---

## 2. Baseline: the implied layout, measured

### 2.1 Setup

- **Layout A (baseline):** `a_gw`, one row per manager-GW for the header
  fields, plus `a_picks`, one row per pick. `a_picks` has
  `PK (season, event, manager_id, slot)` plus indexes on
  `(manager_id, season, event)` for Q1 and `(season, event, fpl_code)` for Q3.
  `a_gw` has `PK (season, event, manager_id)` plus `(manager_id, season, event)`.
  This is the normalised design that §4.7's "~4M rows a season" describes,
  indexed as it would need to be for Q1–Q4.
- **Layout B (proposed):** `b_gw`, one row per manager-GW, with the squad as
  `pick_codes bigint[15]` and captain/vice as slot numbers.
  `PK (manager_id, season, event)` plus a BRIN on `(season, event)`.
- Data was inserted GW by GW, the same order the weekly run will produce. Pick
  codes are drawn from a 650-player pool, skewed so that popular players are
  popular.

### 2.2 Size

| | Layout A (a_gw + a_picks) | Layout B (b_gw) | Ratio |
|---|---|---|---|
| Year 1: rows | 266k + 3.99M | 266k | |
| Year 1: total | **553 MB** (heap 284, indexes 270) | **73 MB** (heap 61, indexes 12) | 7.6× |
| Year 3: rows | 1.6M + 23.9M | 1.6M | |
| Year 3: total | **3,343 MB** (heap 1,701, indexes 1,643) | **437 MB** (heap 367, indexes 70) | 7.6× |

Year-3 index detail: `a_picks_pkey` **988 MB**, `a_picks_mgr` 325 MB,
`a_picks_own` 212 MB, `a_gw_mgr` 70 MB, `a_gw_pkey` 48 MB. On B: `b_gw_pkey`
70 MB and the BRIN **56 kB**.

### 2.3 Queries (`EXPLAIN (ANALYZE, BUFFERS)`, warm cache)

A "buffer" is one 8 kB page of data the query had to touch. Fewer buffers
means less work.

| | Year 1: A | Year 1: B | Year 3: A | Year 3: B |
|---|---|---|---|---|
| Q1 linked user's season | 11.0 ms · 728 buffers | **0.26 ms · 41** | 23.1 ms · 772 | **3.4 ms · 41** |
| Q2 export one GW | 30.8 ms · 1,114 | **1.3 ms · 286** | 193 ms · 86,967 | **10.6 ms · 722** |
| Q3 ownership of one player | 1.50 ms · 874 | 1.48 ms · 274 | 4.7 ms · 2,619 | 4.4 ms · 710 |
| Q4 missing set (70 of 7,000) | 2.56 ms · 65 | 2.57 ms · 274 | — | — |

### 2.4 Write: one GW at year-3 size (21k managers)

| | Rows written | Wall time (local) | PostgREST requests at the scrapers' 500-row chunk |
|---|---|---|---|
| A | 21k header + 315k picks, into 5 B-trees | 16.6 s | 672 |
| B | 21k, into 1 B-tree + 1 BRIN | **2.7 s** | **42** |

### 2.5 The bottlenecks, with the plan lines that show them

1. **The split grain forces a join that exists only to undo the split.** Q2 on
   A at year 3 is a `Nested Loop` doing **21,000 index probes** into
   `a_gw_pkey` (83,677 buffers) to re-attach header fields to their picks. B
   has nothing to join.
2. **Fan-out on the per-manager read.** Q1 on A shows `Index Searches: 38` and
   `Memoize … Misses: 38` on `a_picks_pkey`: one B-tree descent per gameweek,
   629 pages read from disk at year 3. B reads 41 buffers in one PK range
   scan at either volume.
3. **Index weight.** A's picks primary key alone (988 MB) is more than twice
   the whole of layout B. Unique keys get no B-tree deduplication, and each
   entry carries a 4-column key and its own tuple header.
4. **Write amplification.** Every pick row costs a heap tuple plus 3 index
   insertions: 15 × 4 = 60 writes per manager-GW, against 2 for B.

---

## 3. Decisions

Each decision states what was chosen, why, a worked example, and what it costs.

### DB1 — The squad is one value, stored on one row

**In plain words:** a squad is one decision a manager made at one deadline, so
it gets one row. The 15 players sit in a list inside that row instead of being
spread over 15 rows.

**Decision.** `fpl_manager_gameweeks` holds one row per `(manager, season, GW)`
with the squad as parallel typed arrays:
`pick_codes bigint[]` (slot order, so position 12–15 is the bench order) and
`multipliers smallint[]`, with `captain_slot` / `vice_slot` as scalars.
Auto-subs are `autosub_in` / `autosub_out bigint[]` (0–4 entries, null when
there are none). The GW-level fields from `entry_history` (points, bench
points, ranks, bank, value, transfers, hit cost, active chip) sit on the same
row.

**Why.** The squad has a fixed cardinality (15) and an intrinsic order, it is
written once, it is never updated pick by pick, and it is always read whole.
§2 shows the result: 7.6× less storage, Q1 and Q2 an order of magnitude
faster, Q3/Q4 equal, and a write that is 6× faster in 16× fewer requests.

**Example.** A linked user opens their season. On A that is 38 descents into a
988 MB index plus a join and a sort (23 ms at year 3). On B it is one PK range
scan that returns 38 rows already holding their squads (3.4 ms, 41 buffers).
A 15-element `bigint[]` is 24 + 120 = 144 bytes, far under the 2 kB TOAST
threshold, so it is stored inline and never detoasted on read.

**Integrity moves into constraints** (both tested in §9.4):
- `fpl_mgw_fifteen_picks`: `cardinality(pick_codes) = 15 and cardinality(multipliers) = 15`
- `fpl_mgw_captaincy`: captain and vice are slots 1–15 and differ

"Exactly one captain" becomes structural: a single number cannot hold two
values. With per-pick `is_captain` booleans, it would need a partial unique
index or a trigger to enforce.

**Cost.** "Every manager who owned X" is `X = any(pick_codes)` instead of an
index lookup. Q3 shows it costs nothing in practice: 4.4 ms against 4.7 ms,
because the BRIN narrows the scan to one GW and the filter runs over ~21k
small arrays. If an in-database per-player query ever becomes hot, add
`gin (pick_codes)` **then**, measured, rather than now on speculation.
Per-pick analysis belongs in Parquet, where exploding an array column is one
call.

`multipliers` is stored as served even though it is mostly derivable from slot,
captain and chip. Thirty bytes a row is cheaper than being wrong about how FPL
reports multipliers after an auto-sub. Check it against the derivation on the
first backfill; if they always agree, it can go.

### DB2 — Primary key `(manager_id, season_start_year, event)`

**In plain words:** the order of the columns in a key decides which questions
are fast. We put the manager first because the most common questions are
about one manager.

**Why.** The writer works manager by manager (one picks call, one row). The
only interactive reader, Q1, is "one manager, one season". GW-wide access
(Q2–Q4) is handled by DB3 at almost no cost. Putting season first would serve
Q2 through the PK but would need a **second B-tree** for Q1: that is
`a_gw_mgr`, 70 MB at year 3, maintained on every insert.

**Example.** `fpl_ingest_failures` uses the *opposite* order,
`(season_start_year, event, manager_id)`, because its only question is "what
failed in GW n". The same three columns in a different order are the right key
for a different question.

### DB3 — BRIN on `(season_start_year, event)`

**In plain words:** instead of a giant index listing every row, we label each
shelf of the table with the gameweeks on it. That works because the rows are
added one gameweek at a time, so each shelf holds only one or two gameweeks.

**Decision.** `using brin (season_start_year, event) with (pages_per_range = 32)`.
No B-tree on these columns.

**Why.** BRIN stores the min/max of each column per range of heap pages. It is
exact enough when the heap is physically ordered by the indexed value, and this
table will be: the weekly run appends all of GW n, then all of GW n+1. At year 3
the BRIN is **56 kB** where a B-tree would be 50–70 MB, and it costs almost
nothing on insert. Q2 reads one GW in 10.6 ms. The plan's
`Heap Blocks: lossy=272 · Rows Removed by Index Recheck: 2232` is the expected
price: it reads a few neighbouring pages and discards their rows.

**Example of the condition it depends on.** The GW1–8 backfill (D8) must loop
**gameweek-outer, manager-inner**: all managers' GW1, then all managers' GW2.
If it ran manager-outer (each manager's GW1–8 together), every block range in
those ~56k rows would summarise `event 1..8`. A GW3 query would then read all
of them, about 8× the pages for those weeks. The loop order costs nothing to
choose, and the picks endpoint is per (manager, GW) either way.

**Health check:** `select correlation from pg_stats where tablename =
'fpl_manager_gameweeks' and attname = 'event'` should stay near 1. If
corrections (DB5) or an out-of-order backfill drag it down, `brin_summarize_range`
or a one-off `CLUSTER` restores it.

### DB4 — Linked vs sample: membership by draw, flag derived, no user id

**In plain words:** we keep a separate list of *why* we track each manager,
because one manager can be tracked for several reasons at once. Whether an old
row is "biased" depends on which reason you are studying, so we work it out
when needed instead of writing it on the row.

**Decision.** `fpl_manager_memberships` has one row per
`(manager_id, cohort, drawn_season)`, where cohort is `linked | top | random`,
plus a validity window (`from_season/from_event`, nullable `to_season/to_event`),
`frozen_at_event` for top/random, and `rank_band_lo/hi` and `sampling_weight`
for random (A2). The fact table carries **no cohort column and no
`selected_on_outcome` column**.

**Why the flag is derived, not stored.** The bias a row carries depends on
*which population you are reading it for*.

**Example (run as a test, §9.4).** Manager 555 is a linked FlickStat user and
is also in the top 5k frozen at GW8. Their GW3 row is:
- **clean** as a linked-user row: they linked for their own reasons, not
  because GW3 went well, and
- **selected on outcome** as a top-cohort row: they are in that cohort
  *because* GW1–8 went well.

A single `selected_on_outcome` boolean on the row must be wrong for one of the
two. Derived at export time
(`cohort <> 'linked' and event < frozen_at_event`), it is right for both. It
also turns the brainstorm's open A3 ("does the random control get the flag
too?") into a `WHERE` clause chosen per dataset version, instead of an `UPDATE`
over tens of thousands of rows that has to be undone if the answer changes.

**Why keyed by draw.** D17 adds a fresh draw each season, and a manager can be
drawn twice. For example, manager 555 is in the 2026 top 5k and also lands in
the 2027 random control. The 2027 control must be drawn from the whole
population for its sampling weights to mean anything, so the overlap is kept,
not filtered out. That gives two membership rows, each with its own weight and
freeze point. Facts are keyed by manager, so the manager is still fetched once
and stored once. The partial unique index `fpl_memberships_one_open` allows
one open membership per manager, cohort and draw.

**Why the linked membership holds no user id.** `profiles.fpl_manager_id` is
already the link, and `profiles.id` cascades from `auth.users` on delete
(0001). `fpl_reconcile_linked_memberships(season, event)`, run at the start of
each weekly pass:
- opens a linked membership for every manager on a profile that lacks one;
- closes every open linked membership whose manager is no longer on any
  profile.

When an account is deleted, its profile row goes, the next run closes the
membership, and the FPL dataset **never held a user id to remove**. That is D7
by construction, with no deletion hook to forget. `distinct` matters: 0106
deliberately allows two profiles to point at the same manager, and §9.4 tests
that case.

### DB5 — Insert-only writes; corrections through a guarded update

**In plain words:** when the weekly job re-sends data we already have, it should
be skipped, not rewritten. Rewriting identical data still leaves crossed-out
copies behind that something has to clean up.

**Decision.**
- Weekly facts: `upsert(rows, on_conflict=…, ignore_duplicates=True)`, which is
  `ON CONFLICT DO NOTHING` in supabase-py. A re-run that re-fetches a manager
  writes nothing.
- Transfers: `entry/{id}/transfers/` returns the whole season every call.
  Filter client-side to transfers with `event` ≥ the last captured GW, and
  insert those with `DO NOTHING`.
- FPL point corrections (A8): write through an RPC that does
  `UPDATE … FROM jsonb_to_recordset($1) … WHERE (points, total_points, …) IS DISTINCT FROM (…)`,
  so only rows that actually changed get a new version. *Not written yet:* its
  shape depends on the ingestion job.

**Why.** In Postgres, `ON CONFLICT DO UPDATE` writes a new tuple version
*even when every value is identical*. Measured on the transfers shape (7k
managers × 25 transfers, re-sent once):

| | n_tup_upd | HOT updates | Dead tuples | Size |
|---|---|---|---|---|
| `DO UPDATE` | 175,000 | 0 | **175,000** | 23 → **41 MB** |
| `DO NOTHING` | 0 | 0 | **0** | 23 MB |

**Example.** Re-sending every manager's season of transfers with `DO UPDATE`
at GW20 rewrites 175k rows to change none of them. Over a season that is ~3.3M
dead tuples on a 175k-row table, with autovacuum running behind the job each
week. The same mistake on the outcome refresh (re-upserting all 30 past GWs
of `history` at GW30) rewrites 210k manager-GW rows to apply perhaps a few
dozen real corrections. The `IS DISTINCT FROM` guard makes that work
proportional to the corrections, not the table.

No HOT updates appeared because the pages were full at the default
`fillfactor = 100`. That is correct for these append-only tables. A lower
fillfactor would only buy room for updates that DB5 exists to avoid.

### DB6 — The ledger records failures; success is the row itself

**In plain words:** we do not keep a separate "done" list. If a manager's row
exists, they are done. We only write down the ones that failed, and why.

**Decision.** Two small tables instead of one per-manager-GW ledger:
- `fpl_ingest_runs`: one row per run, with GW, started/finished, expected,
  captured, failed, raw-payload object path.
- `fpl_ingest_failures`: one row per `(season, event, manager_id)` that failed,
  with attempts, last error, last attempt, and `resolved_at` once a later run
  captures it.

**Why.** D14 asks for three things: re-runs fetch only what is missing,
coverage is ≥99% or flagged, and gaps are never silent. A `done/failed` row for
every manager-GW (~266k a season, 798k in year 3) would satisfy them by storing
what the fact table already proves. It would also create a second source of
truth that can disagree: "ledger says done" with no fact row, after a partial
batch failure. Instead:
- **missing** = `fpl_expected_managers(season, event)` anti-join
  `fpl_manager_gameweeks`. That is Q4, **2.6 ms** for 7,000 expected with 70
  missing.
- **coverage** = `captured / expected` on the run row.
- **why it is missing** = `fpl_ingest_failures`, which holds about 1% of the
  rows.

**Example.** A run dies at 03:10 after 5,100 of 7,000 managers. On restart, Q4
returns the 1,900 without a row. There is no "in-progress" state to clean up
and no ledger to reconcile, because the only claim of "done" is the data.

### DB7 — A deadline snapshot, not a reconstruction

**In plain words:** to judge a manager's choice fairly, we need to know what
*they* could see at the deadline. So we take a photo of every player just
after each deadline, instead of guessing it later from logs.

**Decision.** `fpl_player_deadline (season_start_year, event, fpl_code)` holds
price, ownership, status, news, chance of playing, form, set-piece orders and
`element_type`. It is captured by **one** bootstrap-static call just after each
deadline: ~650 rows a GW, ~25k a season, and needs no index beyond the PK.

**Why not rebuild it from what exists.** It is tempting:
`fpl_price_changes` and `fpl_status_changes` are event logs indexed on
`(fpl_code, changed_at desc)`, so "the last change before `deadline_time`" is
one index probe per player. But those logs only know a change **when the
nightly scrape sees it**, so their timestamps are scrape times, not news times.

**Example.** News drops at 17:00: "Knock – 50% chance of playing". The deadline
is 18:30, and the nightly scrape runs at 02:00 the next morning. The change log
records the transition after the deadline, so a reconstruction says the player
was fit at the deadline. Every manager could see he was doubtful, so the model
learns that managers irrationally benched a fit player. That is exactly the
point-in-time leak the brainstorm's §1.3 warns about, in the opposite
direction.

`element_type` belongs here because positions are reclassified between seasons
(MID → FWD), and `raw_fpl_elements` only knows the current one.

### DB8 — Season retrofit mechanics (D11) — `0150`

**In plain words:** we add a "season" column to the three tables whose numbers
repeat every year, make it part of their key, and teach the website's reading
functions to look only at the current season.

**Decision.** `season_start_year smallint`, the house convention used by 0050,
0113 and 0145. Add it with `default 2026`, assert the data really is 2026/27,
widen the keys, then **drop the default in the same migration**.

**Why each step.**
- **Add with a constant default is metadata-only.** Postgres 11+ stores the
  default in the catalog and does not rewrite the table. Verified on the real
  migration (§9.2): the table's filenode was 16657 before and after.
- **Assert, don't assume.** All three tables were created on 2026-09-04,
  inside 2026/27, so `2026` is right for every existing row. The migration
  fails if any row predates 2026-07-01, because a silent mislabel here is the
  bug this migration exists to prevent. Verified in §9.3.
- **Drop the default.** With the default left in place, a scraper that forgets
  to send the season would keep stamping `2026` into 2027/28: the rollover
  collision again, just one column later. Without it, the insert fails loudly.
  Verified in §9.2.
- **Key order follows the reads.** `raw_fpl_element_history` gets
  `PK (fpl_code, season_start_year, fixture_id)` because every reader asks
  about specific players. `raw_fpl_events` becomes
  `(season_start_year, event_id)` and `raw_fpl_fixtures`
  `(season_start_year, fixture_id)`.
- **Secondary indexes are re-keyed, not pruned.** `idx_fpl_el_hist_code`
  becomes `(fpl_code, season_start_year, round)`; 0124 names it as the index
  its laterals use. `idx_fpl_el_hist_round` becomes
  `(season_start_year, round)`, and `idx_fpl_fixtures_event` is replaced by
  `idx_fpl_fixtures_season_event`. Dropping any of them is a separate,
  measured change (§6): one change at a time, so a regression can be
  attributed.

**Deploy-order example.** `scrapers/fpl.py` used `on_conflict="event_id"` and
`"fixture_id"`, and `scrapers/fpl_history.py` used `"fpl_code,fixture_id"`.
PostgREST requires the `on_conflict` columns to match a unique constraint
exactly, and once the PK widens the old strings fail ("there is no unique or
exclusion constraint matching the ON CONFLICT specification", reproduced in
§9.2). Both scrapers are updated in the same change. Apply 0150 between cron
windows, then deploy.

**The read side.** `fpl_current_season()` returns
`max(season_start_year)` from `raw_fpl_events`, a single backward probe of the
new PK. `scrapers/fpl_history.py` reads the same value, so the rows it writes
and the RPCs that filter on it always agree. Five RPCs gain
`season_start_year = fpl_current_season()`:

| RPC | What would go wrong at the rollover without it |
|---|---|
| `get_fpl_current_event` | `max(event_id) where finished` returns last May's **38** on day one of 2027/28 |
| `get_fpl_player_gw_history` | the same, then matches history by round across both seasons |
| `get_fpl_fixture_ticker` | `event_id between lo and hi` returns both seasons' fixtures for those gameweeks |
| `get_fpl_replacement_candidates` | price and ownership trends and the fixture run mix seasons |
| `get_fpl_player_defcon` | "how many times this season" becomes "ever" |

`get_fpl_player_pool` and `get_fpl_players_by_element_ids` are unchanged: they
read only the next **unfinished** fixture, and every fixture of a past season
is finished.

### DB9 — Types and widths

- `manager_id bigint`, per 0106's reasoning ("FPL entry ids are ~11M today and
  the id space is not promised to stay inside int4").
- `fpl_code bigint`, matching every existing FPL table, so joins never cast.
- `smallint` for `season_start_year`, `event`, slots, `points`, and **money in
  FPL's native tenths** (`team_value 1012` = £101.2m; smallint holds 32,767).
  Never `numeric` for money that is already an integer count of £0.1m.
- `integer` for ranks (overall rank ~11M).
- 8-byte columns are declared before 2-byte ones. Postgres pads each `bigint`
  to an 8-byte boundary, so a `smallint, bigint, smallint, bigint` order wastes
  12 bytes a row. That is small on 1.6M rows but free to avoid. This is why
  the columns in 0151 look out of their "natural" order.
- **Names: superseded by D19.** This used to say no manager or team names,
  because no model needs them. The team page does, so 0174 adds `team_name` and
  `manager_name` to `fpl_manager_seasons`: one row per manager-season, not on
  the per-gameweek rows. They are the one exception to DB5, updated in place
  because a manager can change them. A trigger on `profiles` clears
  `manager_name` once no profile links the team.
- **`fpl_player_gameweeks`** (0174) is keyed `(season_start_year, event,
  fpl_code)` and keeps FPL's `explain` as `jsonb`: it is shown on the page as it
  is, never queried by field.

### DB10 — Raw payloads stay in Storage (confirms D12)

Postgres would TOAST-compress the ~3 kB picks payloads, so the brainstorm's
800 MB a season would shrink, but it would still sit in every backup and every
PITR window, and nothing ever queries it. Keep D12, with one convention: one
gzipped JSONL object per run per GW at
`fpl-manager-raw/{season}/{event}/{run_id}.jsonl.gz`, with the path stored on
the `fpl_ingest_runs` row rather than repeated on 21k fact rows.

### DB11 — No partitioning, and when to revisit

At year 3 the largest table is 1.6M rows / 437 MB. Declarative partitioning
would make every PK include the partition key, add planning overhead to every
query, and add moving parts to a pipeline with one writer, for no plan
improvement: DB3 already gives GW-level pruning for 56 kB.

**Revisit when any of these is true:** a table passes ~10M rows; a retention
rule needs to drop a whole season (then `LIST (season_start_year)` partitions
make it a `DETACH` instead of a `DELETE`); or autovacuum on the fact table
starts taking longer than the gap between weekly runs.

### DB12 — Export with COPY over a direct connection

The pipeline talks to Postgres through PostgREST (supabase-py), which enforces
a statement timeout. 0145 records a service-role query killed at 9.1 s against
PostgREST's 8 s. Paging a season export through it is the wrong tool: a
year-3 season is 798k rows, and `OFFSET` paging rescans everything before each
page, so total work grows with the square of the row count.
`COPY (select …) TO STDOUT` over a direct Postgres connection streams once and
writes Parquet as it goes.

This needs a direct connection string in the export job's environment. There
is no such variable in `backend/.env.example` today, so it will be a new name,
to be added there with a placeholder.

### DB13 — Shard by manager, never by cohort (D17, before 2027/28)

**Example.** Manager 555 is in the linked and top cohorts. If job 1 runs
"linked" and job 2 runs "top", both fetch 555. With `DO NOTHING`, one insert
waits on the other's row lock and then writes nothing, so the database is
fine. But the fetch was spent twice, and FPL calls at ~1/sec (A6) are the
binding budget. `fpl_expected_managers()` returns each manager once; give
shard *k* the managers with `manager_id % N = k`. The shards are disjoint by
construction, so no two jobs ever contend for a row.

---

## 4. The migrations

The files are the source of truth. This is a map of them.

**`0150_fpl_season_key.sql`**
1. Guard: aborts if any existing row predates 2026/27.
2. `season_start_year smallint not null default 2026` on `raw_fpl_events`,
   `raw_fpl_fixtures` and `raw_fpl_element_history`.
3. The three primary keys widened (DB8 for the order).
4. Three secondary indexes re-keyed with the season.
5. Defaults dropped.
6. `fpl_current_season()`, not executable by anon/authenticated.
7. Five RPCs re-created with the season filter; signatures and return shapes
   unchanged, so their grants stay.

**`0151_fpl_manager_dataset.sql`**
1. Facts: `fpl_manager_gameweeks` (PK + BRIN + two check constraints) and
   `fpl_manager_transfers` (PK + BRIN).
2. Manager attributes: `fpl_manager_seasons`, `fpl_manager_past_seasons`.
3. Population: `fpl_manager_memberships` (three check constraints and the
   one-open-membership partial unique index).
4. `fpl_manager_league_standings`, storing `entry_rank` and `entry_last_rank`
   only, which is what `entry/{id}` provides (see §8).
5. `fpl_player_deadline`.
6. Bookkeeping: `fpl_ingest_runs`, `fpl_ingest_failures`.
7. `fpl_expected_managers()` and `fpl_reconcile_linked_memberships()`,
   pipeline-only.
8. RLS on every table, no policies, no foreign keys.

**Scrapers (ship with 0150).** `fpl.py` derives the season from GW1's deadline
in bootstrap-static and sends it on event and fixture rows. `fpl_history.py`
reads it from `raw_fpl_events`. Both use the widened `on_conflict` strings.

Every index in 0151 is created with its table, while the table is empty, so
there is no lock to worry about. **Later** indexes on populated tables cannot
use `CREATE INDEX CONCURRENTLY` inside a migration, because migrations run in a
transaction (0145). Build those in the SQL editor with `CONCURRENTLY` outside
the cron windows, then commit the migration with `if not exists` so the history
matches.

---

## 5. Validation plan (after the first backfill, on a Supabase branch first)

The numbers in §2 come from a laptop. This step replaces them with
measurements from the real plan and the real data.

1. **`ANALYZE`** every new table straight after the backfill. A bulk load
   leaves the planner with no statistics until autovacuum notices it.
2. **Re-run Q1–Q4** with `EXPLAIN (ANALYZE, BUFFERS)` and compare them to §2.3:
   ```sql
   -- Q1: expect Index Scan / Bitmap on fpl_manager_gameweeks_pkey, ~40 buffers
   explain (analyze, buffers) select event, points, pick_codes
   from fpl_manager_gameweeks where manager_id = $1 and season_start_year = 2026;
   -- Q2: expect Bitmap Index Scan on fpl_mgw_gw_brin, lossy heap blocks, not a Seq Scan
   explain (analyze, buffers) select * from fpl_manager_gameweeks
   where season_start_year = 2026 and event = $1;
   -- Q4: expect Hash Anti Join, single-digit ms
   explain (analyze, buffers)
   select x.manager_id from fpl_expected_managers(2026::smallint, $1::smallint) x(manager_id)
   where not exists (select 1 from fpl_manager_gameweeks g
                     where g.manager_id = x.manager_id
                       and g.season_start_year = 2026 and g.event = $1);
   ```
   If Q2 shows `Seq Scan`, check `pg_stats.correlation` (DB3) before reaching
   for a B-tree.
3. **Size check** against §2.2. Year 1 should land near 75 MB for
   `fpl_manager_gameweeks`; a large miss means the payload is wider than
   assumed.
4. **Check the weekly write** on the run row: `finished_at - started_at` should
   be dominated by the ~1 s/call FPL budget, not by Postgres.

## 6. Monitoring

```sql
-- Growth: compare against §1's volume table each month
select relname, n_live_tup, pg_size_pretty(pg_total_relation_size(relid))
from pg_stat_user_tables where relname like 'fpl_%' order by pg_total_relation_size(relid) desc;

-- Unused indexes: after one full season, idx_scan = 0 means drop it
-- (first candidates: the re-keyed idx_fpl_el_hist_round and idx_fpl_el_hist_code)
select relname, indexrelname, idx_scan, pg_size_pretty(pg_relation_size(indexrelid))
from pg_stat_user_indexes where relname like 'fpl_%' or relname like 'raw_fpl_%' order by idx_scan;

-- Churn: should stay near zero on insert-only tables (DB5). A rising number means
-- something is re-upserting with DO UPDATE.
select relname, n_dead_tup, n_tup_upd, last_autovacuum
from pg_stat_user_tables where relname like 'fpl_manager_%';

-- BRIN health (DB3): near 1.0 is good
select tablename, attname, correlation from pg_stats
where tablename in ('fpl_manager_gameweeks', 'fpl_manager_transfers') and attname = 'event';

-- Coverage (D14): every GW should be >= 0.99, or have open failures explaining why
select season_start_year, event, kind, expected, captured,
       round(captured::numeric / nullif(expected, 0), 4) as coverage
from fpl_ingest_runs order by run_id desc limit 20;
```

---

## 7. Caveats on the measurements

- **Local PostgreSQL 18.3**, warm cache, `shared_buffers = 256MB`, on a laptop.
  Supabase runs **Postgres 17** (per `backend/db/schemas.sql`). The features
  relied on here (BRIN, arrays, `ON CONFLICT`, metadata-only
  `ADD COLUMN … DEFAULT`, row-constructor comparisons) behave the same in 17.
  PG18's B-tree skip scan did not feature in any plan. Treat absolute
  milliseconds as indicative and the **ratios** as the finding.
- **Synthetic data.** Squads are random draws from a skewed pool, not real
  squads, and the two layouts got independent random draws. That is why their
  Q3 counts differ, which is irrelevant to the timings.
- **Year-3 volume assumes D17 as written.** If a retirement rule replaces it,
  every ratio holds but the absolute sizes shrink.
- **The migration tests used stand-ins** for `profiles`, `players`, `teams` and
  their external-id tables, and no Supabase default privileges. Test 0150 on a
  Supabase branch before production.
- The benchmark and test scripts are not committed.

## 8. What this refines in the brainstorm

These belong in the brainstorm's §2/§3 as new entries if accepted, not as
edits to the old ones:

- **D9 / A3:** `selected_on_outcome` becomes a derived property of membership
  (DB4), not a stored flag, and A3 becomes a per-dataset choice.
- **D14:** the per-manager-GW ledger becomes runs + failures, with "done" =
  the fact row exists (DB6). All three D14 guarantees are kept.
- **§1.3 problem 2:** the point-in-time fix is a captured snapshot (DB7), not a
  reconstruction from the change logs.
- **Q15 / D16:** `entry/{id}`'s `leagues.classic[]` carries the manager's own
  `entry_rank` and `entry_last_rank`, but not, as far as I know, the leader's
  points. 0151 stores the two ranks. "Gap to the leader" would need one
  standings call per league, which is not free; verify before adding it.
- **New env name:** a direct Postgres connection string for the export job
  (DB12), to be added to `backend/.env.example`.

## 9. Test findings (local, 2026-11-07)

A fresh database was built from the real migrations
(0106/0107/0108/0117/0120/0124/0129/0130/0133), with stand-ins for tables owned
elsewhere, and seeded with a deterministic 2026/27 season (4 clubs, 5 players,
10 gameweeks, 6 played).

### 9.1 The bug is real (before 0150)

What `scrapers/fpl.py` does today when a 2027/28 fixture arrives with a reused
id, with `on conflict (fixture_id) do update`:

| | fixture_id | teams | kickoff |
|---|---|---|---|
| before | 1 | LIV v ARS | 2026-08-16 |
| after | 1 | MCI v ARS | 2027-08-14 |

There is no error, and there is still only one row with id 1: the 2026/27
fixture is gone.

### 9.2 0150 changes nothing today and fixes the rollover

- Applied as one transaction. The `raw_fpl_element_history` filenode was 16657
  before and after: **no table rewrite**.
- **The five RPCs returned byte-identical output before and after** (79 lines
  of captured results, `diff` clean).
- An insert without `season_start_year` fails:
  `null value in column "season_start_year" … violates not-null constraint`.
- The old `on_conflict (fixture_id)` fails:
  `there is no unique or exclusion constraint matching the ON CONFLICT specification`.
- **Rollover simulated:** 38 new events and 20 fixtures with reused ids. Both
  seasons are now stored side by side (20 + 20 fixtures). Before 2027/28 GW1:
  - `get_fpl_current_event` → `(null, 1)`;
  - the ticker shows only 2027/28 fixtures;
  - GW history and DefCon return 0 rows;
  - the replacement table's trend series are empty.
- **After 2027/28 GW1–2 were played:** current event `(2, 3)`, and history,
  DefCon and price series cover rounds 1–2 of 2027/28 only. The 30 rows of
  2026/27 history are still stored.

### 9.3 The guard

On a separate database holding one 2025/26 event, 0150 aborted with
`pre-2026/27 FPL rows present…`. Because it runs as one transaction, **zero**
season columns were left behind.

### 9.4 0151

- **Constraints:** a 14-pick squad, captain = vice, and a linked membership with
  a freeze point were each rejected by their check constraint.
- **Re-runs:** a valid squad written by run 1 and re-sent by run 2 with
  `DO NOTHING` kept run 1's row. `pick_codes[captain_slot]` and
  `pick_codes[12:15]` read the captain and the bench in order.
- **Accounts and links:**
  - GW9: users A and C both link manager 555, and B links 777. Reconcile
    opened **2** memberships (distinct). The expected set was `{555, 777, 888}`.
  - GW10: A deleted their account. Reconcile closed **0**, because C still
    links 555.
  - GW11: C and B deleted theirs. Reconcile closed **2**. The expected set was
    `{555, 888}`: 555 is still tracked through the top cohort.
  - No column in the manager tables holds a user id.
- **Re-linking:** 999 linked, unlinked and re-linked inside GW12. It ended
  with one open membership; the reopen path worked instead of colliding on
  the PK.
- **The derived flag:** for 555, the GW3 row is `selected_on_outcome = true`
  for the top cohort and `false` for linked. The GW9 row is `false` for both.
- **Permissions:** anon cannot execute `fpl_reconcile_linked_memberships` or
  `fpl_current_season`, and keeps execute on `get_fpl_current_event`.

## 10. Follow-ups found along the way

- **`resolver/resolver_fpl.py` has the same rollover bug outside the
  database.** It stores the bare `fixture_id` as the external id in
  `match_external_ids` and skips ids it has seen. In 2027/28 every reused id
  will be skipped as "already mapped". It needs a season-qualified external id
  (e.g. `2027:1`) before August 2027. It also now reads both seasons'
  fixtures, so it should filter on the current season.
- `backend/db/schemas.sql` (documentation only) still shows the old keys for
  the three tables.
- Still to build: the weekly ingestion job (writes 0151, calls the two helpers,
  loops gameweek-outer on the backfill), the deadline-snapshot job, the
  corrections RPC (DB5) and the Parquet export (DB12).
