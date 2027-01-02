# Lens Data Platform — Project Context

## Overview
Football data platform that aggregates data from multiple providers (Transfermarkt, WhoScored, Understat, TheSportsDB) while resolving player/team/match identity across providers using canonical Lens IDs.

> **Two isolated flows live in this DB:**
> 1. **Premier League** (this document's main subject) — the canonical Lens layer + raw
>    providers, fully built. There is also a **UCL** archive in 7 `raw_bsd_*` tables
>    (isolated, read by `get_ucl_*` RPCs).
> 2. **World Cup 2026** — a **completely separate** `wc_`-prefixed flow (see section below).
>    Zero shared rows with EPL/UCL; its own pipeline, resolver, and RPCs (parallel, not shared).

## Database map — `db-schema.html`

`db-schema.html` in the project root shows every table and view: columns, keys,
links and what each one is for. Check it before proposing a new table or column.

After any migration that changes a table or view in `public` has been applied,
run `node supabase/scripts/update-db-schema.mjs` from the project root, give each
new table a line in the file's `schema-areas` block, add any undeclared foreign
key it reports to `schema-links`, and commit the file with the migration. Never edit its `schema-data` block by hand. The repo is public, so
keep row data, exact row counts and access rules out of it.

## World Cup 2026 Flow (`wc_` tables — isolated)

Replicates the EPL architecture (thin canonical identity + bridges + aliases, fat raw layer,
JSONB for live/rich blobs) but is fully self-contained. **25 tables + `wc_finish_enum`**
(24 from the original migration + `wc_player_honours` added for legend trophy cabinets). **RLS on all; anon read-only,
service-role writes.** Scrapers BUILT: TM (identity/bio/caps/trophies) + WhoScored profiles
(club-season form) — see the **"World Cup 2026 — Scrapers"** section below. **Resolver phases
1-3 BUILT** (`wc/resolver/resolver.py`): groups+teams, TM→canonical players (finals only),
WhoScored→canonical map — see the **"World Cup 2026 — Resolver"** section below. **TheSportsDB
imagery BUILT** (`wc/enrichment/thesportsdb.py`): team badges/logos/colours + player
photos/cutouts — see the **"World Cup 2026 — TheSportsDB"** section below. **Legends + historic
BUILT** (`wc/seed/historic.py` + `wc/enrichment/legend_trophies.py`): is_legend flag, team/player
WC history, legend trophy cabinets — see the **"World Cup 2026 — Legends & Historic"** section.
**Fixtures + standings BUILT** (`wc/seed/fixtures.py` + `data/wc_fixtures.csv`): full 104-match
schedule in `wc_matches` (72 group + 32 knockout w/ bracket linkage) + `wc_group_standings` seeded.
Remaining: live results ingestion (BSD / WhoScored events, post-kickoff ~Jun 11) + RPCs.
DDL for the WC tables is in `db/schemas.sql` (World Cup section) -- note that file is PARTIAL, describing 58 of 88 live tables; `supabase/migrations/` is the source of truth. Plan: `~/.claude/plans/…jazzy-kahan.md`.
**After a scrape run, refresh the site:** `POST /api/revalidate` with `{tags:["wc"]}` — the
endpoint accepts `wc` + any `wc-*` tag. Full contract + post-kickoff match-page wiring map:
`wc/REVALIDATION_CONTRACT.md`.

**Known gotchas (live-tournament era, learned the hard way — July 2026):**
- **`main` now has branch protection**: a PR must be rebased/merged up to date with `main` AND
  pass CI ("Type Check & Build") before it can merge. This exists because a stale-base PR
  (#136) silently reverted a performance fix in `bsd.py` with zero merge conflict — Git only
  flags *line*-level conflicts, not semantic ones. If you're opening a PR that touches
  `wc/scrapers/bsd.py`, `wc/resolver/knockout.py`, or the frontend match-header/fixtures-strip
  components (all hot files with several contributors active), **rebase onto latest `main`
  right before opening the PR**, not just when you started the branch.
- **Extra-time / penalty-shootout win detection — check BOTH, in this priority order.**
  `wc_matches.home_score`/`away_score` is normally the regulation-time score; `sync_match_state()`
  in `bsd.py` folds `extra_time_score` (from `wc_raw_bsd_matches`) into it, so a match settled by
  an actual ET goal ends up with the true final score stored (e.g. Belgium 3-2 Senegal, not a
  misleading 2-2). `penalty_shootout` is separate and deliberately NEVER folded in — a match
  decided on penalties stays level in the stored score by design, since the shootout isn't part
  of the match score. **Any code that decides "who won" from a level `home_score`/`away_score`
  must check `extra_time_score` first, then `penalty_shootout`** — not just one, not neither.
  This exact gap caused three separate bugs before being caught: the knockout bracket resolver
  (`wc/resolver/knockout.py`) never auto-advanced an ET/penalty winner, the hub's Recent Results
  "W" badge showed no winner, and the match header's minute formatting used a match-level "was
  this AET" flag instead of checking each event's own phase (wrongly reformatted a regular-time
  goal). If you add a new "who won this match" check anywhere, follow this same priority order.

**Key decisions:**
- **D1 Hybrid providers** — WhoScored for event-level data (pass maps/heatmaps) + BSD for
  shots, per-player stats/xG, live score, momentum, odds. **Understat dropped** for WC
  (no international coverage); its xG/xA role is filled by `wc_raw_bsd_player_stats`.
- **D2 Standings persisted** — `wc_group_standings` is a real table, rewritten per matchday.
- **D3 Squad folded** — no junction; `wc_players` carries `lens_wc_team_id` + `shirt_number`
  (a player is in exactly one 2026 squad). Mirrors `players.current_team_id`.

**Tables (26):**
- *Canonical / structure / history / honours (12 + enum):* `wc_groups`, `wc_teams`
  (national teams; has `fifa_code`, `badge_url`, `logo_url`, `colour_primary`,
  `colour_secondary`, `wc_group_id`), `wc_players` (incl. folded squad + `is_legend`),
  `wc_matches` (stage, bracket slots, `bsd_event_id`, `feeds_into_match_id`),
  `wc_group_standings`, `wc_player_external_ids`, `wc_team_external_ids`,
  `wc_match_external_ids`, `wc_player_aliases`, `wc_team_history`, `wc_player_history`,
  **`wc_player_honours`** (trophy cabinet, added PR #56 — read directly via PostgREST,
  not yet folded into the consolidated profile RPC); enum `wc_finish_enum`
  ('Winner'…'Group stage').
- *Raw (12):* `wc_raw_transfermarkt_players`, `wc_raw_transfermarkt_teams`,
  **`wc_raw_transfermarkt_squad`** (added PR #53 — TM nation → player linkage),
  `wc_raw_whoscored_player_profiles`, `wc_raw_whoscored_events_players`,
  `wc_raw_whoscored_lineups`, `wc_raw_whoscored_matches`, `wc_raw_bsd_matches`,
  `wc_raw_bsd_shots`, `wc_raw_bsd_player_stats`, `wc_raw_thesportsdb_players`,
  `wc_raw_thesportsdb_teams`.
- *Live (2, relay-written via service-role, latest-only):* `wc_live_snapshots`
  (score/stats/xg + `momentum_json`), `wc_odds_snapshots` (`odds_json`, display-only).

**Provider ID suffixes:** `_tm`, `_ws`, `_tsdb`, `_bsd`. **Transfermarkt is master** for
canonical WC players (same rule as EPL). Map BSD `event_id` → `lens_wc_match_id` in
`wc_match_external_ids` (provider='bsd') and `wc_matches.bsd_event_id`.

**Player slugs (collision-safe, migration `wc_player_slug_collisions_v1`):**
Three-tier policy in `wc_player_slug_map()` — bare `wc_slugify(normalized_name)` if
unique; else `…-<fifa_code>` if unique within nation; else
`…-<fifa>-<first 4 hex of lens_wc_player_id>`. Used by both
`get_all_wc_player_slugs` (generateStaticParams) and `get_wc_player_full_profile` (resolution).
Real cases in 2026: `emiliano-martinez-arg` / `-uru`; `danilo-bra-0df4` / `-b29a`.

## World Cup 2026 — Scrapers (BUILT; resolver next)

Code lives in `backend/wc/` (parallel package, reusing shared `backend/{utils,config,db}`).
Run modules from `backend/`: `python -m wc.scrapers.X`. Raw tables only; the resolver (next)
does identity/mapping. Current state: **1,320 TM players across all 48 squads; 1,277 (96.7%)
matched on WhoScored, 0 wrong matches.**

**`wc/wc_teams.py`** — frozen `WC_TEAMS_2026` (48 dicts: country, fifa_code, slug, verein_id,
group). Harvested once via `wc/scrapers/harvest_team_ids.py` (TM competition hub
`gesamtspielplan/pokalwettbewerb/FIWC` → 12 group tables) and FROZEN. Scrapers read this only.

**Script 1 — `wc/scrapers/transfermarkt.py`** (Playwright async) → `wc_raw_transfermarkt_teams`
+ `wc_raw_transfermarkt_players`. National-team squad pages use the club URL pattern
`/{slug}/startseite/verein/{id}`, so the EPL parser ports over. Captures identity/bio/value +
**international caps/goals** (senior row of the `<tm-player-national-team-career>` Svelte
component, matched by verein_id — it lazy-hydrates, so scroll + `wait_for(attached)` before
reading; blank goals cell on a matched senior row ⇒ 0, not unknown) + **headline trophy
cabinet** (`trophies_tm` JSONB, `.data-header__badge-container`). Idempotent upsert on
`player_id_tm`; CLI `--teams ARG,BRA`, `--resume` (re-attempts only dob-null), `--teams-only`.
Resilience: `_goto_with_retry`, DB-write retry, per-team errors non-fatal. WARP on/off both OK.
- **TM raw is an ADDITIVE superset.** Squads finalize over weeks; re-run `--resume` as each
  nation announces (done so far: Uruguay +Bentancur/Zalazar, Mexico 15→26, Algeria, Ghana
  +Luckassen…). It never deletes, so **cut players remain** — the official 26-man selection
  happens later in canonical `wc_players`. Don't over-invest matching cut/fringe players.

**Script 2a — `wc/scrapers/whoscored_profiles.py`** (seleniumbase UC mode; **run with WARP OFF**
— WhoScored's Cloudflare challenges WARP IPs) → `wc_raw_whoscored_player_profiles` (club-season
form: full per-competition stat objects in `season_stats_ws` JSONB + rating + bio).
- **Discovery = name search** (`/search/?t=`) — there is NO WhoScored WC stageId pre-kickoff, so
  the EPL team-stage-feed approach can't be used. For each TM player: search → disambiguate →
  open the chosen profile (`require.config.params['args'].tournaments[]` holds ~69 stat keys in
  one load; the on-page category tabs are client-side, no extra request).
- **Disambiguation / NO-WRONG-DATA gate:** accept only if name_score ≥ 80 (accent-folded,
  `max(token_sort_ratio, token_set_ratio)` — token_set covers WS middle names) AND age_ok
  (a KNOWN age conflict is a veto) AND (nationality flag matches OR age corroborates). Ranking
  is corroboration-first (a corroborated candidate beats a higher-name-score impostor). Ties
  (same name+age+nat across ids) are resolved by **dob** (the candidate whose dob == TM dob);
  WhoScored sometimes SPLITS one player across two ids (competitions divided) → those are merged.
- **Query normalisation:** de-hyphenate (`Min-jae`→`Min jae`); `_TRANSLIT` for letters NFKD
  doesn't decompose (Turkish ı, ø, æ, ł, đ, ß, œ…); apostrophe→space (`Ngal'ayel`→`Ngal Ayel`,
  `O'Neill`). (Accents themselves are fine — WS is mostly accent-insensitive and we fold both sides.)
- **Override map** `wc/scrapers/_ws_overrides.json` = `{player_id_tm: player_id_ws}`, hand-verified
  (dob-matched from the WS profile URL), for players the search can't surface/distinguish:
  mononyms (Gabriel/Rayan), dual-nationals flagged their birth country (Mamadou Sarr), nickname /
  accent-index quirks (Samú Costa, Tomás Araújo). The scraper scrapes the id directly, skips search.
- **DOB-AUDIT — the wrong-match backstop, run after EVERY batch.** Every stored WS row was
  scraped FOR a TM player, so a correct match's `dob_ws` must equal some TM `dob_tm`:
  `SELECT * FROM wc_raw_whoscored_player_profiles w WHERE w.dob_ws IS NOT NULL AND NOT EXISTS
  (SELECT 1 FROM wc_raw_transfermarkt_players t WHERE t.dob_tm = w.dob_ws);`
  Any row returned = a wrong match (delete + override the right one). It found 4 wrong matches
  that prevention missed (Gabriel/Matheus Cunha/Wesley/Oh). Known FALSE-POSITIVES (correct
  player, providers disagree on dob by a few days — ignore): player_id_ws 275634, 544540,
  450471, 458379, 386115, 526763, 303656 (Cubas), 253962 (Kaku).
- CLI: `--teams CRO,ENG`, `--reset` (re-attempt a team's players after a matcher fix, keeping
  other teams' checkpoint), `--fresh`. Resume checkpoint `_ws_profiles_progress.json`
  (gitignored) keyed by player_id_tm+outcome. Cloudflare block-recovery: a blocked search is
  retried (never logged as not_found); 5 consecutive blocks aborts cleanly for `--resume` later.
- **Empty profiles are kept** (identity-only): domestic-league players (Qatar/Jordan/Uzbek/Saudi/
  Ghana) WhoScored doesn't statistically track — their tournament stats come from BSD later.

**Run order whenever squads update:** `transfermarkt.py --resume` → `whoscored_profiles.py
--resume` (checkpoint covers only the newly-added players) → dob-audit → **squad snapshot**
(`transfermarkt.py --snapshot`, see below) → resolver.

## World Cup 2026 — Resolver (phases 1-3 BUILT)

`wc/resolver/resolver.py` — turns the raw provider tables into the canonical layer. Run from
`backend/`: `python -m wc.resolver.resolver [--phase teams|players|whoscored|all]`. Fully
idempotent / re-runnable. TM is master (creates canonical players); WhoScored maps onto them.

- **Squad snapshot is the finals gate.** `wc_raw_transfermarkt_players` is an additive superset
  (keeps cut players). The TM scraper's **`--snapshot`** mode does a light pass over the 48 squad
  PAGES (no profile visits) recording the CURRENT call-up + shirt numbers into
  **`wc_raw_transfermarkt_squad`** (verein_id, player_id_tm, shirt_number; delete-then-insert per
  team). The resolver promotes ONLY snapshot members. Re-run `--snapshot` whenever squads change,
  then re-run the resolver. (After a snapshot, cross-check membership ⊆ players + WS coverage; new
  call-ups may need a TM `--resume` + WhoScored `--resume` backfill first.)
- **Phase 1 (groups+teams):** 12 groups (on group_label) + 48 teams from frozen `WC_TEAMS_2026`,
  idempotent (teams keyed on fifa_code — no unique constraint, so update-if-exists else insert);
  `wc_team_external_ids(transfermarkt)` upsert on (provider,external_id).
- **Phase 2 (TM→canonical players, finals only):** driven by the snapshot. Keyed on
  `wc_player_external_ids(provider='transfermarkt', external_id=player_id_tm)`: existing→update,
  new→insert+bridge. Writes ONLY TM-owned fields (leaves `club_team`/photo fields for later
  phases so re-runs don't clobber). `market_value_tm` text→`market_value_eur` bigint
  (`€80.00m`→80000000). Cut reconciliation: players dropped from the snapshot are soft-deleted
  (`deleted_at`), re-added ones revived. Result: 1246 players, 48 teams (25-26 each).
- **Phase 3 (WhoScored→canonical map):** the inverse of the dob-audit. *Pass A* dob-anchored:
  join canonical `date_of_birth` == `dob_ws`, confirm by name (≥80); a lenient path accepts a
  weaker name (≥60) when the dob is exact AND nationality agrees AND the SURNAME is near-exact
  (≥85) — recovers apostrophe/token quirks (`Ngal'ayel`→`ngalayel` vs WS `Ngal Ayel`) without
  admitting same-dob coincidences. *Pass B* name fallback (≥88) for null-dob / provider
  dob-disagreement; nationality breaks near-ties, never required. Global greedy assignment
  (dob-anchored > name-anchored, higher score wins) guarantees each `player_id_ws` is claimed
  by ≤1 player. Writes `wc_player_external_ids(whoscored)`, sets `wc_players.club_team` from
  `team_name_ws`, rebuilds `wc_player_aliases(source='whoscored')` (wipe+insert — no unique key).
  Result: 1207/1246 mapped, 0 double-claims, 0 wrong matches; 39 unmatched = genuine WS gap.
- **Audits after a run:** double-claim check (group by external_id), and dob-disagreement review
  (mapped rows where `dob_ws<>date_of_birth`) — should only ever be the known same-player
  provider-day-disagreements.

## World Cup 2026 — TheSportsDB imagery (BUILT)

`wc/enrichment/thesportsdb.py` — adds imagery the resolver leaves null. Premium TSDB API
(key in settings). Run from `backend/`: `python -m wc.enrichment.thesportsdb
[--teams-only|--players-only|--stats|--dry-run|--limit N]`. Idempotent (skips teams/players that
already have imagery). **Two dedicated PUBLIC buckets** (isolation): `wc-sportsdb-teams`,
`wc-sportsdb-players`. Per-write `_retry` (4 attempts) + per-player try/except so a transient
"Server disconnected" never kills the ~1200-player run.
- **Phase 1 — Teams (48/48):** search TSDB by country; the senior men's team is uniquely
  `strLeague == "FIFA World Cup"` (youth/women/Olympic carry other leagues) — robust even when
  TSDB's spelling differs (Czech Republic, Turkey, Bosnia-Herzegovina; Curaçao folds via accent
  strip). Raw `wc_raw_thesportsdb_teams` → `wc_team_external_ids(thesportsdb)` → upload
  badge+logo → `wc_teams` badge_url/logo_url/colour_primary/colour_secondary. 48 badges, 47 logos,
  32 colours (some nations have no logo/colour on TSDB — fine).
- **Phase 2 — Players (1173/1246 photos, 1126 cutouts):** name+DOB matcher, exact-DOB passes
  first, then name+**nationality** (nationality is a hard gate — every WC player has a reliable
  WC-nation); particle-strip + mononym→full-name retries. Raw `wc_raw_thesportsdb_players` →
  `wc_player_external_ids(thesportsdb)` → upload **cutout→`cutout_url`, thumb→`photo_url`**
  (photo_url falls back to cutout). 1213 matched (39 matched-but-no-image); ~33 genuinely not on
  TSDB.
- **POST-RUN AUDIT (the no-wrong-photo backstop):** mapped rows where `date_born_tsdb <>
  date_of_birth` (the name+nationality matches with no DOB anchor). 21 found, 20 confirmed
  same-player (off-by-days / `YYYY-01-01` placeholders / day-month swaps / unique-name TSDB dob
  typos verified via club). **1 genuine miss — Roberto Fernández (Paraguay):** TSDB matched the
  real 2026 CB (b.2000, Dynamo Moscow) but canonical has dob 1988 → a different namesake; an
  UPSTREAM TM/resolver identity issue (TM grabbed the wrong Roberto Fernández). Its TSDB
  photo+mapping were removed pending an upstream fix. ASCII-folded log lines (cp1252 console).

## World Cup 2026 — Legends & Historic (BUILT)

Curated, frozen historic layer from CSVs (no raw landing table — static, editorially curated,
sourced from Wikipedia/RSSSF + Transfermarkt). Run from `backend/`.

**`wc/seed/historic.py`** (`python -m wc.seed.historic [--legends-only|--player-history-only|
--team-history-only|--validate|--dry-run]`). Idempotent (history tables wiped+reloaded). Reads
`wc/seed/data/*.csv`:
- **`wc_legends.csv` → `wc_players.is_legend`** (48 flagged). Legends are NOT new rows — they're
  EXISTING current squad members who are WC veterans (3rd+ World Cup, or a major WC honour:
  Mbappé/Kane/Neuer/James…). No all-time retired icons (Pelé etc.) — rooted in the present.
- **`wc_team_history.csv` → `wc_team_history`** (338 rows, all-time WC record for the 44 historied
  nations; 4 debutants have none). Sourced from Wikipedia per-nation tables, every row
  cross-checked (round vs match-count) and **validated against the official all-time totals
  checksum** (consolidated "National team appearances" table — per-edition P/W/D/L/GF/GA must sum
  to the published total). Pre-1986 second-group-stage → Quarter-final; semifinalists by final
  placement (3rd/4th; the 3rd-place match is a placement game). Czechia = option B (includes
  Czechoslovakia, tagged "as Czechoslovakia"); DR Congo includes Zaire 1974.
- **`wc_player_history.csv` → `wc_player_history`** (129 rows, the 48 legends' past-tournament
  participation; squad membership counts). `finish_with_team` is DERIVED from `wc_team_history`
  (single source of truth); apps/goals null (backfillable); curated honour notes (Golden Ball/
  Boot/Glove, etc.). Auto-checked: every legend-year maps to a real nation participation.

**`wc/enrichment/legend_trophies.py`** (`python -m wc.enrichment.legend_trophies [--players|
--stats|--dry-run]`) → **`wc_player_honours`** (398 rows, legend-only trophy cabinet).
- **Transfermarkt /erfolge/ is the SOURCE OF TRUTH** (correct trophy names/counts/years) —
  TheSportsDB's lookuphonours data has real ERRORS (phantom Messi 2020 Ballon d'Or [cancelled
  award]; Son credited a fictional Barcelona Champions League). **TheSportsDB is used ONLY for the
  transparent trophy PNG**, matched to the TM trophy by canonical name (`_CANON` map + fuzzy);
  falls back to TM's white-bg image when no clean match (never a wrong image). Re-hosted to public
  bucket `wc-sportsdb-trophies` (tm/ + tsdb/ namespaced, deduped).
- Curation: ALL team silverware (category international/club from TM's image PATH —
  `/images/erfolge/` = team, `/images/titel/` = individual) + marquee individual awards (Ballon
  d'Or, The Best, European Golden Shoe). WC Golden Ball/Boot/Glove already live in
  `wc_player_history` notes. Counts validated vs reality (Ronaldo 5 CL/5 BdO, Messi 8 BdO/10 LaLiga,
  Modrić 6 CL). TM Playwright scrape (reuses `accept_consent`); name normalisation joins
  apostrophes (Ballon d'Or) + drops the stray "WINNER" token (TM puts it before OR after).

## World Cup 2026 — Fixtures & standings (BUILT)

`wc/seed/fixtures.py` + `wc/seed/data/wc_fixtures.csv` → full **104-match** schedule (72 group +
32 knockout) in `wc_matches` + `wc_group_standings` (48 rows). `python -m wc.seed.fixtures
[--standings|--validate|--dry-run]`. Sourced from Wikipedia's per-group (`2026_FIFA_World_Cup_Group_A`
…`_L`) + knockout pages (FIFA's official page is JS-rendered → unusable for WebFetch).
- **`wc_matches.match_no`** = canonical FIFA 1-104 (added via migration), the **stable idempotency
  key** — upsert on it so re-runs preserve `lens_wc_match_id` (live scores / `bsd_event_id` survive).
- Group matches carry both team ids; knockout matches carry **slot labels** ("Winner Group A",
  "3rd Group C/E/F/H/I", "Winner Match 74", "Loser Match 101"). **`feeds_into_match_id` is DERIVED**
  from "Winner Match N" slots (M73→M90→M97→M101→M104; SF feeds Final, 3rd-place takes SF losers via
  slot label). 30 links (matches 73-102); 103/104 terminal.
- `kickoff_utc` = local time − UTC offset; knockout kickoffs are date-level (per-slot times TBD).
- **Validation** (in the loader): 104 matches, 72/32 split, **every group a complete 6-match
  round-robin** (catches any fixture error), 30 bracket links, 48 standings.
- `recompute_standings()` computes P/W/D/L/GF/GA/GD/Pts/rank from FINISHED group matches (all zeros
  pre-tournament) — this is the **live hook**: post-kickoff, ingest scores into `wc_matches`
  (status='finished', scores) → re-run `--standings`.

## Architecture

### Core Principle
Raw provider data → Resolver (Python, in-memory) → Canonical Lens entities + Mapping tables

- Scrapers ONLY store raw untouched data
- Resolver handles ALL identity creation, matching, and mapping
- Downstream APIs/frontend ONLY use Lens IDs, never provider IDs

### Data Flow
```
Script 1: TM Scraper        → raw_transfermarkt_players + raw_transfermarkt_teams
Script 2a: WS Profiles      → raw_whoscored_player_profiles
Script 2b: WS Events        → raw_whoscored_matches + raw_whoscored_events_players
Script 3: Understat Scraper → raw_understat_player_profiles + raw_understat_matches + raw_understat_shots_players
Script 4: Resolver          → players + player_external_ids + player_aliases
                              + teams + team_external_ids
                              + matches + match_external_ids
  - Phase 4a: Resolve TM players (creates canonical players since TM is master)
  - Phase 4b: Resolve WhoScored players (matches against existing canonical)
  - Phase 4c: Resolve Understat players (matches against existing canonical)
  - Phase 4d: Resolve teams (creates canonical teams from TM/TSDB)
Script 5: TheSportsDB Enrichment → raw_thesportsdb_players + raw_thesportsdb_teams
                                   + photos to Supabase Storage
                                   + updates players.photo_url/cutout_url
                                   + updates teams.badge_url/logo_url
```

### Execution Order
- Scripts 1, 2, 3 can run in any order (or parallel)
- Script 4 must run after 1, 2, 3
- Script 5 must run after 4

## Database (Supabase Postgres)

### Project Details
- **Project name:** Lens_EU
- **Project ID:** oesmqklbdslpxfhsuwcv
- **Organization:** azeem
- **Region:** eu-central-1 (Frankfurt)
- **Connection:** Python + supabase-py client library

### Tables (17 total)

#### Raw Layer (10 tables — untouched provider data, no FK relationships)

**raw_transfermarkt_players** (master source)
- player_id_tm (text, PK)
- name_tm (text, NOT NULL)
- dob_tm (date)
- age_tm (int4)
- market_value_tm (text)
- position_tm (text)
- club_id_tm (text)
- citizenship_tm (text)
- current_international_tm (text)
- height_tm (text)
- scraped_at (timestamptz, DEFAULT now())

**raw_whoscored_player_profiles** (player bio + aggregated stats from WhoScored)
- player_id_ws (text, PK)
- name_ws (text)
- full_name_ws (text)
- team_name_ws (text)
- shirt_number_ws (int4)
- dob_ws (date)
- age_ws (int4)
- height_ws (text)
- nationality_ws (text)
- positions_ws (text)
- season_stats_ws (jsonb) — e.g. [{"tournament":"LaLiga","apps":"22(2)","mins":1963,"goals":14,...,"rating":8.24}]
- position_stats_ws (jsonb) — e.g. [{"position":"AMR","apps":21,"goals":11,"assists":9,"rating":8.06}]
- strengths_ws (jsonb) — e.g. [{"trait":"Key passes","level":"Very Strong"}]
- weaknesses_ws (jsonb) — e.g. [{"trait":"Aerial duels","level":"Weak"}]
- style_of_play_ws (jsonb) — e.g. ["Likes to cut inside","Likes to dribble"]
- overall_rating_ws (float8)
- scraped_at (timestamptz, DEFAULT now())

**raw_whoscored_events_players** (event-level data, one row per event)
- whoscored_event_id (text, PK)
- match_id_ws (text)
- player_id_ws (text)
- team_name_ws (text)
- minute (int4)
- second (int4)
- period (text)
- event_type (text)
- outcome (text)
- x (float8)
- y (float8)
- end_x (float8)
- end_y (float8)
- is_goal (boolean, DEFAULT false)
- card_type (text)
- is_key_pass (boolean, DEFAULT false)
- is_progressive (boolean, DEFAULT false)
- is_shot_assist (boolean, DEFAULT false)
- scraped_at (timestamptz, DEFAULT now())

**raw_understat_shots_players** (shot-level data, one row per shot)
- understat_shot_id (text, PK)
- match_id_us (text)
- player_id_us (text)
- assisted_by_id_us (text)
- minute (int4)
- x (float8)
- y (float8)
- xg (float8)
- result (text)
- situation (text)
- shot_type (text)
- last_action (text)
- side (text)
- scraped_at (timestamptz, DEFAULT now())

**raw_thesportsdb_players** (photos + metadata)
- thesportsdb_id (text, PK)
- name_tsdb (text, NOT NULL)
- team_name_tsdb (text)
- nationality_tsdb (text)
- date_born_tsdb (date)
- position_tsdb (text)
- original_thumb_url (text)
- original_cutout_url (text)
- scraped_at (timestamptz, DEFAULT now())

**raw_thesportsdb_teams** (team badges + colours from TheSportsDB)
- thesportsdb_id (text, PK)
- name_tsdb (text, NOT NULL)
- league_tsdb (text)
- country_tsdb (text)
- colour1_tsdb (text)
- colour2_tsdb (text)
- colour3_tsdb (text)
- badge_url_tsdb (text)
- logo_url_tsdb (text)
- equipment_url_tsdb (text)
- scraped_at (timestamptz, DEFAULT now())

**raw_transfermarkt_teams** (TM team metadata)
- club_id_tm (text, PK)
- name_tm (text, NOT NULL)
- league_tm (text)
- country_tm (text, DEFAULT 'England')
- scraped_at (timestamptz, DEFAULT now())

**raw_whoscored_matches** (raw WhoScored match registry — populated by Script 2b)
- id (uuid, PK, DEFAULT gen_random_uuid())
- whoscored_match_id (integer, UNIQUE NOT NULL)
- competition (text)
- season (text)
- match_date (date)
- home_team (text)
- away_team (text)

#### Canonical Layer (7 tables — FK-linked)

**players** (single source of truth)
- lens_player_id (uuid, PK, DEFAULT uuid_generate_v4())
- name (text, NOT NULL)
- normalized_name (text, NOT NULL)
- first_name (text)
- last_name (text)
- date_of_birth (date)
- nationality (text)
- position (text)
- height (text)
- current_international (text)
- photo_url (text) — Supabase Storage URL for headshot
- cutout_url (text) — Supabase Storage URL for transparent PNG
- created_at (timestamptz, DEFAULT now())
- updated_at (timestamptz, DEFAULT now())
- deleted_at (timestamptz)

**player_external_ids** (mapping table — bridges providers to Lens IDs)
- id (uuid, PK)
- lens_player_id (uuid, FK → players, ON DELETE CASCADE)
- provider (text, NOT NULL) — 'transfermarkt', 'whoscored', 'understat', 'thesportsdb'
- external_id (text, NOT NULL)
- provider_player_name (text)
- provider_team_name (text)
- last_synced (timestamptz, DEFAULT now())
- UNIQUE (provider, external_id)

**player_aliases** (alternate name forms)
- id (uuid, PK)
- lens_player_id (uuid, FK → players, ON DELETE CASCADE)
- alias (text, NOT NULL)
- source (text)

**matches** (canonical match table — populated by resolver)
- lens_match_id (uuid, PK, DEFAULT gen_random_uuid())
- match_date (date)
- home_team (text)
- away_team (text)
- competition (text)
- season (text)
- home_score (integer)
- away_score (integer)
- created_at (timestamptz, DEFAULT now())
- updated_at (timestamptz, DEFAULT now())

**match_external_ids** (bridges provider match IDs to lens_match_id)
- id (uuid, PK, DEFAULT gen_random_uuid())
- lens_match_id (uuid, FK → matches, ON DELETE CASCADE)
- provider (text, NOT NULL) — 'whoscored' | 'understat'
- external_id (text, NOT NULL)
- provider_home (text)
- provider_away (text)
- last_synced (timestamptz, DEFAULT now())
- UNIQUE (provider, external_id)

**teams** (canonical team table)
- lens_team_id (uuid, PK, DEFAULT gen_random_uuid())
- name (text, NOT NULL)
- normalized_name (text, NOT NULL)
- country (text)
- league (text)
- badge_url (text) — Supabase Storage URL for team badge
- logo_url (text) — Supabase Storage URL for team logo
- colour_primary (text)
- colour_secondary (text)
- created_at (timestamptz, DEFAULT now())
- updated_at (timestamptz, DEFAULT now())

**team_external_ids** (mapping table — bridges provider team IDs to Lens team IDs)
- id (uuid, PK, DEFAULT gen_random_uuid())
- lens_team_id (uuid, FK → teams, ON DELETE CASCADE)
- provider (text, NOT NULL) — 'transfermarkt', 'whoscored', 'understat', 'thesportsdb'
- external_id (text, NOT NULL)
- provider_name (text)
- last_synced (timestamptz, DEFAULT now())
- UNIQUE (provider, external_id)

### Indexes
- idx_player_external_ids_lens_player_id ON player_external_ids(lens_player_id)
- idx_player_external_ids_provider_external ON player_external_ids(provider, external_id)
- idx_player_aliases_lens_player_id ON player_aliases(lens_player_id)
- idx_players_normalized_name ON players(normalized_name)
- idx_players_last_name ON players(last_name)
- idx_whoscored_profile_name ON raw_whoscored_player_profiles(name_ws)
- idx_whoscored_event_player_id ON raw_whoscored_events_players(player_id_ws)
- idx_understat_player_id ON raw_understat_shots_players(player_id_us)
- idx_understat_profile_name ON raw_understat_player_profiles(name_us)
- idx_understat_match_date ON raw_understat_matches(match_date_us)
- idx_thesportsdb_name ON raw_thesportsdb_players(name_tsdb)
- idx_match_external_ids_lens_match ON match_external_ids(lens_match_id)
- idx_match_external_ids_provider ON match_external_ids(provider, external_id)

### Triggers
- set_updated_at: auto-updates players.updated_at on row modification

## Resolver Logic (Script 4)

### Pipeline Order (each step is a progressively expensive filter)
1. **Mapping table lookup** — O(1), check if (provider, external_id) already mapped
2. **Name normalization** — lowercase, remove accents (unicode NFKD), remove punctuation, trim
3. **Exact match** — normalized_name equality against canonical players
4. **Deterministic rules** — last_name + first_initial match, alias table check
5. **Candidate filtering** — narrow by team/league/position
6. **Fuzzy matching** — rapidfuzz on filtered candidates, threshold > 0.85
7. **Decision** — match found → create mapping; no match → create new canonical player

### Key Rules
- Transfermarkt is the master source (Phase 4a creates canonical players)
- WhoScored/Understat only MAP to existing canonical players (Phase 4b/4c)
- Provider IDs are suffixed: _tm, _ws, _us, _tsdb
- Extract WS players from profiles table: SELECT player_id_ws, name_ws, full_name_ws, team_name_ws FROM raw_whoscored_player_profiles
- Extract US players via: SELECT DISTINCT player_id_us FROM raw_understat_shots_players

## TheSportsDB Integration

### API Details
- Free API with key '3': https://www.thesportsdb.com/api/v1/json/3/
- Search players: /searchplayers.php?p=Player_Name
- Returns: idPlayer, strPlayer, strTeam, strNationality, dateBorn, strPosition, strThumb, strCutout
- Free tier: 2 results per search, rate limited (add 1-2s delay between requests)

### Photo Pipeline
1. Query canonical players WHERE photo_url IS NULL
2. Search TheSportsDB API by player name
3. Match result to confirm correct player
4. Download image bytes from TheSportsDB CDN
5. Auto-name file: {lens_player_id}_thumb.jpg / {lens_player_id}_cutout.png
6. Upload to Supabase Storage bucket "player-photos"
7. Update players.photo_url and cutout_url with Supabase Storage URLs

## Tech Stack
- **Database:** Supabase (Postgres 17)
- **Scrapers:** Python + Playwright (async) for TM; seleniumbase UC mode for WhoScored
- **Resolver:** Python + rapidfuzz for fuzzy matching
- **DB Client:** supabase-py
- **Storage:** Supabase Storage for player/team photos

## Current Phase
All raw tables populated. Resolver + enrichment complete. Daily pipeline operational.

### Progress
- ✅ Script 1 — Transfermarkt scraper DONE (`raw_transfermarkt_players` + `raw_transfermarkt_teams`)
- ✅ Script 2a — WhoScored player profiles scraper DONE (`scrapers/whoscored_profiles.py`)
  - ✅ 521 unique EPL players — rating, dob, positions, nationality, height, season_stats_ws populated
  - ⚠️  strengths_ws, weaknesses_ws, style_of_play_ws — NULL (not available on profile page, backfill later)
- ✅ Script 2b — WhoScored events scraper DONE (`scrapers/whoscored_events.py`)
  - ✅ 380 EPL matches → `raw_whoscored_matches` + `raw_whoscored_events_players` (471,884 events)
- ✅ Script 3 — Understat scraper DONE (`scrapers/understat.py`)
  - ✅ `raw_understat_player_profiles` (521), `raw_understat_matches` (306), `raw_understat_shots_players` (7,583)
- ✅ Script 4 — Resolver DONE
  - ✅ `players` (590), `player_external_ids` (2,128), `player_aliases` (87)
  - ✅ `teams` (20), `team_external_ids` (81)
  - ✅ `matches` (380), `match_external_ids` (686)
- ✅ Script 5 — TheSportsDB enrichment DONE
  - ✅ `raw_thesportsdb_players` (559), `raw_thesportsdb_teams` (20)
  - ✅ Player photos + team badges uploaded to Supabase Storage
- ✅ Daily pipeline — `scripts/run_pipeline.py --daily` operational
  - Step 1: WhoScored stats update (whoscored_stats_update.py)
  - Step 2: WhoScored new match events (whoscored_events.py --since)
  - Step 3: Understat stats update (understat_stats_update.py)
  - Step 4: Understat new shots (understat.py --matches-only --since)
  - Step 5: Match resolver (match_resolver.py)

## WhoScored Scraper — Technical Notes

### Cloudflare Bypass
WhoScored is behind Cloudflare. Must use seleniumbase with UC mode (`Driver(uc=True)`).
Playwright gets blocked. soccerdata uses the same seleniumbase UC driver internally.
Always warm up session on WhoScored homepage before scraping pages.

### Player Discovery — How it works
WhoScored does NOT put player links in the initial HTML. Player data loads via XHR.
Regex on page source returns 0 results. The working approach:

1. Visit team page → extract `stageId` from `require.config.params['args']` JS object
   (EPL 2025/26 stageId = 24533, same for all teams)
2. Call WhoScored's internal StatisticsFeed JSON API:
```
   https://www.whoscored.com/StatisticsFeed/1/GetPlayerStatistics
     ?category=summary&subcategory=all&statsAccumulationType=0
     &isCurrent=true&teamIds={team_id}&stageId={stage_id}
     &sortBy=Rating&page={page}&includeZeroValues=true&numberOfPlayersToPick=10
```
3. Parse `playerTableStats` array — gives `playerId` + `name` directly
4. Paginate via `paging.totalPages`

### EPL 2025/26 Team IDs (all verified March 2026)
```python
EPL_TEAMS_2526 = [
    {"team_id_ws": "13",  "team_name_ws": "Arsenal"},
    {"team_id_ws": "24",  "team_name_ws": "Aston Villa"},
    {"team_id_ws": "183", "team_name_ws": "Bournemouth"},
    {"team_id_ws": "189", "team_name_ws": "Brentford"},
    {"team_id_ws": "211", "team_name_ws": "Brighton"},
    {"team_id_ws": "184", "team_name_ws": "Burnley"},       # promoted 25/26
    {"team_id_ws": "15",  "team_name_ws": "Chelsea"},
    {"team_id_ws": "162", "team_name_ws": "Crystal Palace"},
    {"team_id_ws": "31",  "team_name_ws": "Everton"},
    {"team_id_ws": "170", "team_name_ws": "Fulham"},
    {"team_id_ws": "19",  "team_name_ws": "Leeds United"},  # promoted 25/26
    {"team_id_ws": "26",  "team_name_ws": "Liverpool"},
    {"team_id_ws": "167", "team_name_ws": "Manchester City"},
    {"team_id_ws": "32",  "team_name_ws": "Manchester United"},
    {"team_id_ws": "23",  "team_name_ws": "Newcastle"},
    {"team_id_ws": "174", "team_name_ws": "Nottingham Forest"},
    {"team_id_ws": "16",  "team_name_ws": "Sunderland"},    # promoted 25/26
    {"team_id_ws": "30",  "team_name_ws": "Tottenham"},
    {"team_id_ws": "29",  "team_name_ws": "West Ham"},
    {"team_id_ws": "161", "team_name_ws": "Wolves"},
]
```

### Profile Data Extraction — What's populated vs NULL
`require.config.params['args']` on the player profile page has 3 keys:
`currentTeamId`, `playerId`, `tournaments[]`

**Populated:** `player_id_ws`, `name_ws`, `team_name_ws`, `dob_ws`, `age_ws`,
`height_ws`, `nationality_ws`, `positions_ws`, `overall_rating_ws`, `season_stats_ws`

**NULL (not available on profile page):** `strengths_ws`, `weaknesses_ws`,
`style_of_play_ws`, `position_stats_ws`, `shirt_number_ws`, `full_name_ws`

Strengths/weaknesses/style are loaded from a separate WhoScored internal endpoint
not yet reverse-engineered. Backfill task for later.

### season_stats_ws JSONB structure
```json
[
  {
    "tournament": "Premier League",
    "season_id": 10743,
    "apps": "28(3)",
    "goals": 5,
    "assists": 8,
    "yc": 3,
    "rc": 0,
    "spg": 0.71,
    "key_passes": 42,
    "total_passes": 1847,
    "accurate_passes": 1601,
    "total_tackles": 89,
    "aerial_won": 34,
    "aerial_lost": 28,
    "dribbles": 12,
    "rating": 7.31
  }
]
```
Multiple entries if player appeared in multiple competitions.

### Resume Protection
`_get_already_scraped()` paginates `raw_whoscored_player_profiles` (handles >1000 rows).
Re-running the script is always safe — skips already scraped player IDs.
If table has bad/empty data: `TRUNCATE TABLE raw_whoscored_player_profiles;` then re-run.

## File Structure
lens-data-platform/
├── .gitignore
├── .env.example
├── .env                          # git-ignored
├── CLAUDE.md                     # this file
├── requirements.txt
│
├── config/
│   └── settings.py
│
├── scrapers/
│   ├── transfermarkt.py          # Script 1: TM raw data ✅
│   ├── whoscored_profiles.py     # Script 2a: WS player profiles ✅
│   ├── whoscored_events.py       # Script 2b: WS match events ✅
│   ├── whoscored_stats_update.py # Daily: WS league stats page (fast) ✅
│   ├── understat.py              # Script 3: Understat full scrape ✅
│   ├── understat_stats_update.py # Daily: Understat league JSON (fast) ✅
│   ├── debug_ws_squad.py         # Debug utility (can delete)
│   └── debug_ws_player.py        # Debug utility (can delete)
│
├── resolver/
│   ├── resolver.py               # Script 4: Player/team entity resolution ✅
│   └── match_resolver.py         # Script 4b: Match entity resolution ✅
│
├── enrichment/
│   └── thesportsdb.py            # Script 5: Photos + metadata ✅
│
├── db/
│   ├── client.py
│   └── schemas.sql
│
├── utils/
│   ├── helpers.py
│   └── logger.py
│
├── tests/
│   └── test_helpers.py
│
└── scripts/
└── run_pipeline.py

## WhoScored Events Scraper — Technical Notes

### Library
Uses `soccerdata` library (UC browser, bypasses Cloudflare) — same approach as Script 2a.

### Config
- COMPETITION = "Premier League", SEASON = "2025", LEAGUE = "ENG-Premier League"
- Sleep 4-7s between matches, 90s retry on rate limit

### Key Architecture
- No player mapping at scrape time — stores raw `player_id_ws` only
- Writes to `raw_whoscored_matches` (match registry) + `raw_whoscored_events_players` (events)
- `match_id_ws` is raw WhoScored integer stored as text — no UUID FK
- soccerdata re-fetches full 10-page schedule per match (~2-3 min/match)
- 380 EPL matches × ~2-3 min = ~12-15 hours total runtime
- Future fixtures return 0 events → skipped automatically
- Resume protection: checks `raw_whoscored_matches` before processing each match

### Derived Fields
- `is_key_pass` — detected from qualifiers array (`KeyPass` displayName)
- `is_progressive` — pass that moves ball 75%+ closer to goal (geometry calc)
- `is_shot_assist` — same as `is_key_pass` (alias)

## Understat Scraper — Technical Notes

### Season URL
`https://understat.com/league/EPL/2025` (2025 = starting year of 2025/26 season)

### Data Extraction
Understat embeds all data as hex-encoded JSON strings in inline `<script>` tags:
- `var playersData = JSON.parse('...')` — season stats for all EPL players
- `var datesData = JSON.parse('...')` — all fixtures with isResult flag
- `var shotsData = JSON.parse('...')` — per-match shot data (on match pages)

Extraction strategy: try direct JS variable access first (`typeof X !== 'undefined'`), then regex fallback on script tag source. Use `wait_for_function` guard before evaluating.

### Three-Phase Pipeline
- **Phase 1** (`scrape_player_profiles`) — league page → `raw_understat_player_profiles`
- **Phase 2** (`discover_and_store_matches`) — league page → `raw_understat_matches` + returns match ID list
- **Phase 3** (per-match loop) — each match page → `raw_understat_shots_players`

Run modes:
```
python -m scrapers.understat                # Full run (all 3 phases)
python -m scrapers.understat --profiles-only  # Phase 1 + 2 only
```

### Key Design Decisions
- Raw IDs only — no player/match resolution at this stage (Script 4 handles that)
- `assisted_by_id_us` = NULL when `assist_player_id` is missing, empty, "0", or 0
- Batch upsert in chunks of 500, `on_conflict="understat_shot_id"` for idempotency
- Resume protection: queries existing `match_id_us` values before scraping
- Adaptive pause after 3 consecutive timeouts (5 min pause + fresh browser)
- Proactive browser restart every 40 matches for stability
- `US_HEADLESS = False` for debugging, set `True` for production

### venv Fix (March 2026)
venv was broken — pointed to `C:\Python312` (deleted). Fixed `venv/pyvenv.cfg` to use `C:\Users\arnav\AppData\Local\Programs\Python\Python312\python.exe`.

## Fantasy Premier League (FPL) — daily ingest (BUILT)

Prices, injuries, ownership, set-piece order and fixture difficulty, plus the identity
bridge onto canonical players. **EPL only** (`competitions.has_fantasy` is true for EPL
alone). Run from `backend/`: `python -m scripts.run_fpl_pipeline [--dry-run|--skip-resolver]`.

The lightest flow in the repo: **no browser, no key, no Cloudflare, no WARP** — two plain
HTTPS GETs, ~15s end to end. `bootstrap-static/` (1.7 MB, 652 players x 109 fields, 20
clubs, 38 gameweeks) and `fixtures/` (380 fixtures with FPL's own difficulty ratings).
`FPL_BASE_URL` is env-overridable so a mirror/proxy can be swapped in without a code change.

**KEY ON `code`, NEVER ON `id`.** FPL ships two identifiers per player. `id` is
**reassigned every season** — it runs 1..~650 densely and is grouped by club (Raya id=1,
Saka id=12, both Arsenal), so it renumbers as squads change. `code` is the stable Opta
person id (= `opta_code` minus the leading `p`). Everything keys on the code; the id is an
ordinary column. Keying on `id` looks perfect all season and then silently re-points every
mapping at a different player at the rollover. Clubs split the same way (`code` stable,
Arsenal = 3; `id` 1..20 per season).

**`opta_code` is NOT our WhoScored id.** Tempting, since WhoScored is Opta-powered — but
tested and false: Raya is 154561 in FPL, 276366 in WhoScored; Saka 223340 vs 367185. Every
pair differs. Identity is resolved by name + DOB like every other provider.

**Tables (13, migrations 0106-0108) + 5 RPCs (0109-0110).** Latest state: `raw_fpl_elements` (PK
`fpl_code`), `raw_fpl_teams` (PK `fpl_team_code`), `raw_fpl_events` (gameweeks +
`deadline_time`), `raw_fpl_fixtures` (both difficulty ratings, team ids AND stable
codes). Reference: `raw_fpl_element_types` (the GKP/DEF/MID/FWD lookup — `element_type`
is a bare 1-4 and its meaning used to live only in a comment), `raw_fpl_chips`,
`raw_fpl_phases`. History: `fpl_price_changes`, `fpl_status_changes`,
`fpl_player_daily`, `fpl_game_daily`. Each raw table carries `raw_json` with the full
payload, so a field we do not read yet never needs a backfill we cannot do.

**WHAT IS LATEST-STATE AND WHAT IS HISTORY — the thing to understand before reading
any of this.** `raw_fpl_elements` is **latest-state only**: one row per player,
overwritten every run. Today's ownership, price and news are in it; yesterday's are
not. History is split by the SHAPE of the thing that changes:

| | shape | table |
|---|---|---|
| price | discrete steps | `fpl_price_changes` (row only when it moved) |
| status / news | discrete steps | `fpl_status_changes` (row only when it changed) |
| ownership, form, points, transfers | continuous | `fpl_player_daily` (one row per player per day) |
| `total_players` + config | continuous | `fpl_game_daily` (one row per day) |

Ownership had to go in the third: `selected_by_percent` drifts for nearly every player
every day (493 of 652 are non-zero owned), so a change table for it would write ~650
rows daily — a snapshot in disguise. Price is the opposite; a daily row for it would be
almost all noise. **Get this backwards in either direction and you either lose the data
or drown in it.** The first cut of this flow had no ownership history at all and would
have silently discarded it forever.

`fpl_game_daily.total_players` (~10.4M) is the **denominator for effective ownership**
and moves daily — a stored percentage is uninterpretable across weeks without the
population it was taken over. `fpl_player_daily` is keyed `(fpl_code, snapshot_date)`,
so a second run the same day overwrites rather than duplicating. ~189k rows and ~14 MB
per season.
**RLS enabled with NO policies — service-role only**, matching the club raw layer
(`raw_understat_player_profiles` etc.). This is deliberately NOT the `wc_` treatment,
which is anon-readable because that prototype reads tables directly; club-flow reads go
through `SECURITY DEFINER` RPCs. No FKs, per the raw-layer convention.

**Change history, not snapshots.** `bootstrap-static` says what a player costs *today*;
overwrite the row and the history is gone with no endpoint to recover it. So every run
reads stored price/status/news FIRST, appends a row only where a value actually moved,
then upserts latest state. **Running twice in a day must append zero change rows** — that
property is the whole history layer, and it is worth re-checking after any edit to
`diff_changes()`. A player's first observation is a baseline, never a change row.

**Cadence: once daily, ~02:00 UTC.** FPL applies price changes at ~01:30 UTC, so one
well-placed run captures each move exactly once. Run it BEFORE that window and the day's
moves fold into the next run as a single larger jump — the table stops being one row per
actual move. `.github/workflows/scheduled-fpl.yml` is `workflow_dispatch` only, triggered
by cron-job.org like every other scheduled job here.

**Resolver** (`resolver/resolver_fpl.py`) reuses `find_match()` from `resolver_players.py`
rather than growing a second matcher — its `(name, dob, team)` signature already takes
exactly what FPL provides. FPL never CREATES canonical players; Transfermarkt stays master.
Two additions on top:
- **Diminutive recovery** (`dob+surname+firstname_prefix`): FPL sends legal first names
  where canonical has the known one, so "Benjamin White" missed "Ben White" despite an
  identical DOB. Requires exact DOB **and** exact surname **and** one first name being a
  prefix of the other. All three, because the first two alone map **Quinten Timber onto his
  twin brother Jurrien** — same birthday, same surname. Neither first name prefixes the
  other, so the rule refuses them.
- **DOB conflict refused at match time**, not left to the audit. `find_match`'s exact-name
  and alias steps do not check DOB, which is how FPL's display name "Andre" landed on a
  different Andre four years older. Catching it only in the audit meant mapping and
  dropping him again on *every* run, forever.

**DOB audit** distinguishes two things that look alike. Far-apart dates or a
non-corroborating name = a wrong match, dropped (a wrong mapping is worse than none —
everything downstream trusts it). A near-identical name within `DOB_TOLERANCE_DAYS` = the
same footballer with two providers disagreeing about his birthday, kept and logged. The
first run of this resolver got that backwards and dropped a correct **El Hadji Malick
Diouf** mapping over a single day.

**Per-gameweek history — SEPARATE WEEKLY JOB.** `scrapers/fpl_history.py` sweeps
`element-summary/{id}/` for every player into `raw_fpl_element_history` (one row per
player per FIXTURE) and `raw_fpl_element_history_past` (past seasons).
`.github/workflows/scheduled-fpl-history.yml`, weekly, e.g. Tuesday ~03:00 UTC.

Not folded into the nightly job because it is ~650 requests and ~6.5 minutes against
two requests and 15 seconds, and the data only changes when matches are played. It also
contains the risk: two requests a night is unremarkable on an undocumented keyless API,
650 in a burst is where throttling becomes plausible — keep them apart and a blocked
sweep never stops prices and injuries.

**Timing barely matters here, unlike the nightly job.** element-summary is
RETROSPECTIVE — it serves the whole season to date on every call, so a late or missed
run loses nothing and the next catches up. That is why starting this after the daily
series cost nothing: the sweep still backfilled 610 gameweek-1 rows the daily series
never saw. Ownership is the opposite and is why `fpl_player_daily` had to exist.

**PK is `(fpl_code, fixture_id)`, not `(fpl_code, round)`** — a double gameweek gives a
player two fixtures in one round, and keying on round would silently drop one.
`history.element` is the SEASON-SCOPED id and is translated through `raw_fpl_elements`;
`history_past` already carries `element_code`. Individual player failures are tolerated
and reported, but >5% failing raises rather than looking like a thin success.

**MANAGER HISTORY — DAILY** (0151, 0174).
`python -m scrapers.fpl_managers` saves every settled gameweek not saved yet, for
every manager linked in `profiles`: squads, transfers, mini-league ranks, team name
and manager name, plus every player's points (`fpl_player_gameweeks`). `/fantasy/team`
reads finished gameweeks from here, so it works while FPL is down.
`.github/workflows/scheduled-fpl-managers.yml`, daily ~09:00 UTC, from cron-job.org.

- **FPL answers 403 to Vercel some of the time** (seen since 2026-10-05; on 2027-01-02 it
  refused one visit and answered another 30 minutes later). `/fantasy/team` then shows the
  newest saved gameweek, so if this job stops, that gets older every week.
- **A gameweek must be saved before the next deadline.** Later still works, but its
  mini-league ranks are then lost for good.
- **The repo's Actions logs are public.** The workflow prints totals only; keep team
  ids, names, points and ranks out of it.
- Rows are written once. The two names are the only values it updates.
- **The manager name is personal data.** It lives only in `fpl_manager_seasons`, never
  in `profiles` (which anyone can read), and a trigger clears it once no profile links
  that team. Don't add it to any table or function the public can read.
- Needs `PL_BASE_URL`, like everything on the `fantasy` package. `--dry-run` writes nothing.

**FIXTURE BRIDGE (resolver phase 3).** `match_external_ids(provider='fpl',
external_id=fixture_id)` links all 380 FPL fixtures to canonical matches. Without it FPL
is a parallel silo -- this is what lets a player's gameweek points sit beside his shot
map. **Matched on (home lens_team_id, away lens_team_id), NOT on names**: three naming
conventions are in play and none agree (`matches.home_team` "Spurs", `teams.name`
"Tottenham Hotspur", `raw_fpl_teams.name` "Spurs"), so a direct name join matches 60 of
380 while resolving both sides to lens ids matches all 380. Date is a CHECK, not part of
the key -- 376 agree exactly and 4 are one day out (late kickoffs crossing midnight UTC);
keying on date would have dropped those four. A gap over 3 days is refused.

**READ LAYER (0109/0110).** Five `get_fpl_*` SECURITY DEFINER functions are the ONLY way
the frontend sees FPL data: `get_fpl_player_pool` (the workhorse -- filterable, with photo,
badge and next fixture folded in), `get_fpl_injury_list`, `get_fpl_price_changes`,
`get_fpl_fixture_ticker`, `get_fpl_set_piece_takers`. Every player-shaped one returns
`lens_player_id` + slug so an FPL row links into our own player pages -- the reason FPL was
bridged onto canonical identity at all. Frontend wrappers: `frontend/lib/queries/fpl.ts`.
Handoff brief for whoever builds the UI: **`backend/FPL_FRONTEND_HANDOFF.md`**.

The injury list's ownership threshold defaults to 0 deliberately: managers sell injured
players fast, so ownership among unavailable players tops out near 4.5%, and a 5% floor
returns an empty list that reads as a broken query.

**Current state: 621/652 mapped (95.2%), 20/20 clubs, 380/380 fixtures, 0 wrong mappings.
Zero unmatched among players who have actually played. History: 1,236 gameweek rows,
2,093 past-season rows across 20 seasons.**

**CI gotcha, learned the hard way.** An undefined GitHub repository variable is passed
into a job as an **empty string**, not left unset — so `os.environ.get(key, default)`
never fires its default. `FPL_BASE_URL` collapsed to `"/"` and the ingest died on
`unknown url type: '/bootstrap-static/'`. It passed locally and would have broken the
first scheduled run with an error naming neither the variable nor the workflow. Settings
use `os.environ.get(k) or default` for exactly this reason. Also settled by that run:
**FPL serves a GitHub Actions runner without complaint** — no WARP needed.

**UNMATCHED IS USUALLY TRANSFERMARKT LAG, NOT A RESOLVER FAULT.** FPL lists a transfer the
day it happens; a canonical player only exists once the TM scraper has seen him. With the
TM scrape ~10 days old, the 39 active unmatched are dominated by recent signings (Goretzka
at Villa, Chilwell at Palace, Harwood-Bellis) and youth callups — genuinely absent from
`players`, not mis-matched. A further 18 carry `status='u'` (left the league). **Re-run the
TM scraper, then this, before treating any unmatched player as a matching bug.** The
resolver logs this note itself.

## Shots: Understat first, BSD as the fallback (BUILT, Nov 2026)

Understat went down behind a 200 "We will come back soon" page in early
November 2026. Shots now come from Understat when it delivers them and from
BSD (`sports.bzzoiro.com`) when it does not. Plan, Phase 0 answers and the
decisions: `docs/BSD_SHOTS_FALLBACK_PLAN.md`.

- **One read surface: the `club_shots` view (0156).** It returns Understat
  shots plus BSD shots in Understat's shape, keyed on lens ids. BSD rows show
  for a match only while it has no Understat shots, so Understat wins
  whenever it turns up. Every shot reader goes through it (0157). Never read
  `raw_understat_shots_players` directly in a new reader.
- **Conversion lives only in that view**, and its header has the evidence.
  y = `1 - pos_y/100` (BSD runs the other way: the World Cup page's
  `pos_y/100` mirrors every shot). An own goal flips side, mirrors both axes
  back and gets 0 xG. After any change, check that every BSD match's
  scoreline still adds up from `club_shots`.
- **Daily step 8** (`run_pipeline.daily_bsd_fallback`, after the match
  resolver) fetches BSD for finished matches with no shots: at once when
  Understat is down, after two days when it is up. `understat_reachable()`
  treats the holding page as down. Off switch: `BSD_FALLBACK_ENABLED=false`.
- **Raw tables** `raw_bsd_league_{matches,shots,players}`, not the UCL
  `raw_bsd_*` archive. **Resolver** `resolver/resolver_bsd.py`: teams by
  name among the season's 20 clubs, matches by team pair (date as a check),
  players through the WhoScored lineup of the same match (team, shirt,
  name). BSD's dates of birth are often wrong (day/month swaps, 1 January
  placeholders), so they never veto a lineup link.
- Manual backfill: `python -m scrapers.bsd_league --competition EPL --since
  YYYY-MM-DD`, then `python -m resolver.resolver_bsd --competition EPL`.
- **Player season totals: `mv_player_season_totals` (0159).** Every reader of
  season goals, minutes, npxG, xA etc. (player stats, radar and Grades,
  percentile floors, scatter, top scorers, over/underperformers) joins it on
  `lens_player_id`, not `raw_understat_player_profiles` on an Understat id.
  Before 2026/27 it holds Understat's own totals; from 2026/27 it is rebuilt
  from WhoScored events/lineups and `club_shots` (validated against Understat:
  goals 99.6% exact, npxG 98.2%, xA r=0.988). **xGChain and xGBuildup stay
  Understat's own values** (frozen while it is down, Azeem's call); they
  resume once daily step 3 reaches Understat again. Refreshed by
  `refresh_percentile_floors()` (0161), which every pipeline version already
  calls first. Our Understat shots never stored the assister, so xA comes
  from WhoScored key pass -> shot -> `club_shots` xG.

## The revalidate call goes through a firewall

`POST /api/revalidate` (step 7 of the pipeline) reaches a site behind Vercel Bot
Protection. It only gets through because of a custom bypass rule matching
`/api/revalidate` **plus an `Authorization` header** -- this request is a Python
script, and Bot Protection challenges non-browser clients.

**Drop the header, or lose the rule, and the call fails silently:** a challenge page
instead of a 200, no error, and the site quietly stops updating. If frontend data
looks stale, check the firewall before debugging the pipeline.

Full context: `docs/BOT_PROTECTION.md`.
