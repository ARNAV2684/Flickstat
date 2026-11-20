# Shots: Understat first, BSD as automatic fallback (2026/27)

> **Status, 19 November 2026: built, applied and backfilled.** Branch
> `azeem/bsd-shots-fallback`. Migrations 0155-0157 are applied to production;
> all 41 matches Understat missed have BSD shots. What changed from this plan:
>
> - **Phase 0 answers** (section 4): BSD league ids EPL = 1, LALIGA = 3. The
>   shooter is `player_id`, and it is the same id as a lineup or squad
>   player's `id` (one id space, not two). **y must be mirrored**
>   (`1 - pos_y/100`): the World Cup page's `pos_y/100` puts every shot on the
>   wrong side. **BSD files an own goal under the team that benefited**, from
>   that team's attacking end, so in the view an own goal flips side, mirrors
>   both axes back and gets 0 xG, as Understat stores it. Minutes need no
>   change (90+1' is 90 in both). xG differs by about 0.4-0.5 per team per
>   match. The rules and their evidence are in the header of 0156.
> - **D5**: a match also falls back when Understat is up but the match has
>   had no shots for two days. Without that, a match Understat never
>   publishes (Sevilla v Osasuna, 25 Oct) waits forever.
> - **D7** not done: the run stays red while Understat is down, because daily
>   step 3 (season xG/xA totals) still fails.
> - **7.3**: players are linked through the WhoScored lineup of the same match
>   (team, shirt number, name). BSD's dates of birth are often wrong, so they
>   do not veto those links.
> - **9.5**: `get_player_shots(uuid)` gained the fixture columns the player
>   shot map needs, and leaves own goals out.
>
> The rest of this document is the plan as written on 15 November.

Implementation plan.

Written 15 November 2026 against branch `vedant/fpl-optimizations` at `56ffa39`.
Facts marked **(live DB)** were read from the production database (`Lens_EU`)
with read-only queries on that date. Facts marked **(unverified)** could not be
checked because this session has no BSD API token.

---

## 1. The problem in one page

Understat has not answered since late October. The scraper still gets match
results and player data from WhoScored, but shots only ever came from
Understat, so every match since then has no shot map, no xG bar and no shot
rows on player or team pages.

Numbers **(live DB)**:

| | Premier League 2026/27 | La Liga 2026/27 |
|---|---|---|
| Finished matches in `matches` | 100 | 119 |
| Of those with no Understat link, so no shots | **20** | **21** |
| Latest match Understat gave us | 25 Oct 2026 | 25 Oct 2026 |

The last shot row was written on 26 Oct 2026. Total shot rows: 14,397.

What we want:

1. The daily run tries Understat first, exactly as today.
2. If Understat does not reply, the run fetches the same matches' shots from
   BSD (`sports.bzzoiro.com`, the provider used for the World Cup) with no
   manual step.
3. The site shows those shots everywhere shots are shown today.
4. When Understat comes back, its data takes over again without a clean-up job.

---

## 2. How shots flow today

```
scrapers/understat.py
  league page  → raw_understat_matches        (match id, teams, date, competition_code)
  match pages  → raw_understat_shots_players  (one row per shot)

resolver/match_resolver.py   → match_external_ids(provider='understat')
resolver/resolver_players.py → player_external_ids(provider='understat')   (phase 4c)
resolver/team_resolver.py    → team_external_ids(provider='understat')     (phase 3)

19 SQL functions + 4 frontend queries read raw_understat_shots_players directly
```

Three things about the current code decide the shape of this plan.

**A. The shot table is read in 23 places, all keyed on Understat ids.**
19 database functions **(live DB)** and 4 direct frontend queries join through
`match_external_ids.provider = 'understat'` and
`player_external_ids.provider = 'understat'`. A match with no Understat id is
invisible to all of them. So storing BSD shots is not enough; the read side
has to change too.

**B. The match page asks for shots by Understat match id.**
`frontend/app/match/[slug]/page.tsx:221` only calls `getMatchShots` when
`match.us_match_id` exists. For the 41 affected matches it never asks.

**C. The pipeline already survives an Understat outage, but does nothing about it.**
`backend/scripts/run_pipeline.py:583` marks daily steps 3 and 4 as
`UNDERSTAT_STEPS`: they fail, the run carries on, and the run ends red. There
is also a quiet hole: if the league page loads but carries no data (a
maintenance page), `discover_and_store_matches` logs "No played matches found"
and returns normally, so that case is not even reported as a failure.

What already exists for BSD:

| Piece | Where | Reusable? |
|---|---|---|
| HTTP client with auth, retry, 429 back-off | `backend/scrapers/bsd.py` (`_get`, `_paginate`, `_safe_get`) | Yes, as is |
| Shot row parser | `backend/wc/scrapers/bsd.py:180` (`_shot_row`, `upsert_shots`) | Yes. Use the WC version, not the club one (see 6.2) |
| BSD team → canonical team matching | `backend/wc/resolver/resolver.py:466` | Pattern only; WC tables |
| Fixture bridge matched on team pairs | `backend/resolver/resolver_fpl.py:353` | Pattern, copy closely |
| Name + date-of-birth player matcher | `resolver_players.find_match`, used by `resolver_fpl.py` | Yes, as is |
| BSD shot → site shot conversion | `frontend/lib/queries/wc/match-analysis.ts:258-340` | Logic moves into SQL |
| Club BSD tables `raw_bsd_*` | UCL archive | **Do not reuse** (see decision D2) |

---

## 3. Decisions

Each is a recommendation. D5, D7 and D8 are the ones worth a second opinion.

**D1. One read surface.** Add a database view, `club_shots`, that returns
shots from both providers in today's column shape, keyed on canonical ids
(`lens_match_id`, `lens_player_id`). Point every reader at the view. After
that, adding or removing a provider never touches the readers again.

**D2. New raw tables, not the UCL ones.** `raw_bsd_matches`, `raw_bsd_shots`
and friends hold the 2025/26 Champions League archive and are documented as
"one DROP at season end". League data goes in new `raw_bsd_league_*` tables so
that DROP, and the `get_ucl_*` functions, cannot touch it.

**D3. Raw stays raw.** BSD rows are stored as BSD sends them. Conversion to
Understat's vocabulary and coordinates happens only in the view. This keeps the
repo's rule that scrapers store untouched provider data.

**D4. "Understat first" is enforced twice.** At scrape time the run tries
Understat before BSD. At read time the view shows BSD shots for a match only
if that match has no Understat shots. So when Understat recovers and backfills,
the site switches back by itself.

**D5. When a match falls back.** A finished match with no shots goes to BSD if
either of these is true:
- Understat was unreachable in this run, or
- Understat was reachable but that match's page failed in this run.

Both act on the first daily run after the match, so during an outage shots
arrive with no extra delay. There is no time-based rule: when Understat is
working, the match waits for Understat, however long that takes.

**D6. The fallback runs after the match resolver.** BSD events are attached to
canonical matches, and today's canonical matches are only created by daily
step 7. So the fallback is a new step 8, not part of step 4.

**D7. A covered outage should not end the run red.** Today an Understat
failure fails the whole run every day. Suggested rule: if step 8 leaves no
finished match without shots, the Understat *shots* failure becomes a warning.
Note that step 3 (Understat player xG/xA totals) will still fail and keep the
run red until item 12.1 is done or the same rule is applied to it.

**D8. Mixed xG models are labelled, not hidden.** BSD and Understat use
different xG models, so the same shot gets different values. The view carries a
`source` column, and the shot map says which provider a match's xG came from.
Season totals will mix the two; section 11 lists where that shows.

---

## 4. Phase 0: check BSD before writing code

Half a day. Every item is a blocker for the phases after it.

| # | Check | How | Why it matters |
|---|---|---|---|
| 0.1 | BSD league ids for the Premier League and La Liga | `GET leagues/` (add a `--discover-leagues` flag; see 6.1) | Only UCL = 7 and World Cup = 27 are known |
| 0.2 | BSD has a shot map for 2026/27 league matches | `GET events/{id}/stats/` for one recent EPL and one La Liga match; confirm `shotmap` is non-empty | If BSD has no league shot data, this plan stops here |
| 0.3 | Field names | Same response. Confirm shooter id is `player_id` (the WC scraper reads `player_id` then `pid`) | The club scraper only reads `pid` and would store nulls |
| 0.4 | Sideways orientation | Take one match that both providers have (any before 25 Oct). Compare a known goal's `y` in both | Decides whether the view uses `pos_y/100` or `1 - pos_y/100` |
| 0.5 | Own goals | Same comparison on a match with an own goal. Which team's side does each provider put it on? | Decides the `side` rule for own goals in the view |
| 0.6 | Size of the xG difference | Sum xG per team for ~10 shared matches in both sources | Tells you how visible D8 will be |
| 0.7 | Access from CI | Run one request from the club workflow | BSD is IP-allow-listed; the WC workflow reached it through WARP, the club workflow has never tried |
| 0.8 | Lineups give names and both player ids | `GET events/{id}/lineups/` | Player matching (7.3) depends on it |

Record the answers in `backend/CLAUDE.md` next to the existing BSD notes.

---

## 5. Phase 1: database

Three migrations. Numbers assume `0154` is still the latest.

### 5.1 `0155_bsd_league_raw.sql`: new raw tables

Row-level security on, no policies (service role only), no foreign keys. Same
as the other club raw tables.

**`raw_bsd_league_matches`**: one row per BSD event.

| Column | Type | Note |
|---|---|---|
| `bsd_event_id` | integer, PK | |
| `competition_code` | text, not null | Our code (`EPL`, `LALIGA`). Same reason `raw_understat_matches` has it |
| `season_start_year` | integer, not null | |
| `bsd_league_id`, `bsd_season_id` | integer | |
| `home_team_id`, `away_team_id` | integer | BSD team ids |
| `home_team`, `away_team` | text | BSD names |
| `event_date` | timestamptz | |
| `status` | text | |
| `home_score`, `away_score` | integer | |
| `raw_payload` | jsonb | Full event |
| `scraped_at` | timestamptz default now() | |

Index on `(competition_code, season_start_year, event_date)`.

**`raw_bsd_league_shots`**: one row per shot. Copy the column list of
`wc_raw_bsd_shots` exactly (`bsd_shot_id` identity PK, `bsd_event_id`,
`minute`, `added_time`, `bsd_api_id`, `is_home`, `xg`, `xgot`, `shot_type`,
`goal_type`, `situation`, `body_part`, `pos_x/y/z`, `gm_x/y/z`, `gm_label`,
`block_x/y/z`, `raw_payload`, `scraped_at`).

Unique key `(bsd_event_id, minute, is_home, pos_x, pos_y)` with
`NULLS NOT DISTINCT`, as in migration `0009_wc_bsd_shots_natural_key.sql`. The
player id is deliberately not in the key, so a later scrape that fills it in
updates the row instead of duplicating it.

Index on `bsd_event_id` and on `bsd_api_id`.

**`raw_bsd_league_players`**: one row per BSD player seen in a lineup.

| Column | Type | Note |
|---|---|---|
| `bsd_api_id` | integer, PK | The id shots carry |
| `bsd_player_id` | integer | BSD's other id space |
| `bsd_team_id` | integer | Team in the lineup he was seen in |
| `name`, `short_name` | text | |
| `date_of_birth` | date | From the squad endpoint, when available |
| `position` | text | |
| `raw_payload` | jsonb | |
| `scraped_at` | timestamptz | |

### 5.2 `0156_club_shots_view.sql`: the single read surface

`CREATE VIEW public.club_shots`, readable only through `SECURITY DEFINER`
functions and the service role, like the tables under it.

Columns:

| Column | Understat branch | BSD branch |
|---|---|---|
| `shot_id` text | `understat_shot_id` | `'bsd_' \|\| bsd_shot_id` |
| `source` text | `'understat'` | `'bsd'` |
| `lens_match_id` uuid | via `match_external_ids` (`understat`) | via `match_external_ids` (`bsd`) |
| `lens_player_id` uuid, nullable | via `player_external_ids` (`understat`) | via `player_external_ids` (`bsd`) |
| `provider_player_id` text | `player_id_us` | `bsd_api_id::text` |
| `provider_player_name` text | bridge's `provider_player_name` | `raw_bsd_league_players.name` |
| `assist_lens_player_id` uuid, nullable | from `assisted_by_id_us` | `NULL` (see 11.3) |
| `minute` int | `minute` | `minute` |
| `x` float8 | `x` | `1 - pos_x / 100` |
| `y` float8 | `y` | `pos_y / 100` (or mirrored, per check 0.4) |
| `xg` float8 | `xg` | `xg` |
| `result` text | `result` | mapped, table below |
| `situation` text | `situation` | mapped, table below |
| `shot_type` text | `shot_type` | mapped from `body_part`, table below |
| `last_action` text, nullable | `last_action` | `NULL` |
| `side` text | `side` | `'h'` if `is_home` else `'a'` (own goals per check 0.5) |
| `is_own_goal` boolean | `result = 'OwnGoal'` | `goal_type = 'own'` |
| `match_id_us`, `player_id_us` text | as stored | `NULL` |

The last two legacy columns exist so functions can be moved over one at a time.

The rule that makes Understat win:

```sql
-- BSD branch only
WHERE NOT EXISTS (
  SELECT 1
  FROM raw_understat_shots_players us
  JOIN match_external_ids um
    ON um.provider = 'understat' AND um.external_id = us.match_id_us
  WHERE um.lens_match_id = bsd_bridge.lens_match_id
)
AND s.situation IS DISTINCT FROM 'shootout'
```

Value mappings. Left values are what BSD sent during the World Cup; right
values are the ones Understat uses, which the frontend already understands
**(live DB)**.

| BSD `shot_type` (+ `goal_type`) | `result` |
|---|---|
| `goal`, goal type `regular` or `penalty` | `Goal` |
| `goal`, goal type `own` | `OwnGoal` |
| `save` | `SavedShot` |
| `miss` | `MissedShots` |
| `block` | `BlockedShot` |
| `post` | `ShotOnPost` |

| BSD `situation` | `situation` |
|---|---|
| `assisted`, `regular`, `fast-break` | `OpenPlay` |
| `corner` | `FromCorner` |
| `set-piece`, `throw-in-set-piece` | `SetPiece` |
| `free-kick` | `DirectFreekick` |
| `penalty` | `Penalty` |
| `shootout` | row excluded |

| BSD `body_part` | `shot_type` |
|---|---|
| `right-foot` | `RightFoot` |
| `left-foot` | `LeftFoot` |
| `head` | `Head` |
| `other` | `OtherBodyPart` |

Unknown values pass through unchanged, so a new BSD label shows up as itself
instead of silently becoming a miss.

Coordinates: Understat stores 0 to 1 with the attacked goal at `x = 1`. BSD
stores 0 to 100 as distance from the attacked goal. A penalty is `x = 0.885`
in Understat and about `pos_x = 11.5` in BSD, so `1 - pos_x/100` lines up.

Speed: the view joins two bridges per branch. If any of the 19 functions gets
slower (check `EXPLAIN ANALYZE` on `get_team_xg_table` and
`get_player_match_performance`), turn it into a materialized view and add its
refresh to `_refresh_db_caches()` in `run_pipeline.py:731`.

### 5.3 `0157_repoint_shot_readers.sql`: move the 19 functions

Mechanical rule for each function: replace

```sql
FROM raw_understat_shots_players s
JOIN match_external_ids  mei ON mei.provider='understat' AND mei.external_id = s.match_id_us
JOIN player_external_ids pei ON pei.provider='understat' AND pei.external_id = s.player_id_us
```

with `FROM club_shots s` and use `s.lens_match_id` / `s.lens_player_id`
directly. Keep every function's return columns unchanged so the frontend types
do not move, except where noted.

| Function | What it reads **(live DB)** | Extra work beyond the mechanical swap |
|---|---|---|
| `get_match_shots(p_ws_match_id)` | shot id, player id, side, last action | Add `source` and `is_own_goal` to the return table. `player_name` falls back to `provider_player_name` when the player is unmatched |
| `get_match_team_stats(p_ws_match_id)` | side | None |
| `get_match_flank_stats(p_ws_match_id)` | side | None |
| `get_match_key_events(p_ws_match_id)` | player id, side | Own-goal logic from `0146`: use `is_own_goal` |
| `get_match_goalkeeper_events(p_match_id_ws, p_player_id_ws, p_match_id_us)` | shot id, player id | Third argument is an Understat match id. Resolve the match from `p_match_id_ws` instead and ignore the third argument when it is null |
| `get_goalkeeper_match_stats(uuid, text, int)` | side | None |
| `get_player_shots(uuid, text, int)` | shot id, player id, side, assist, last action | Assist is null for BSD rows |
| `get_player_shots(text p_player_id_us, text, int)` | player id, last action | Keep for now, but it cannot see BSD shots. Frontend moves to the `uuid` version (8.3), then drop this one |
| `get_shots_by_player_ids(text[])` | shot id, player id | Add a sibling `get_shots_by_lens_player_ids(uuid[])`; frontend moves to it (8.4) |
| `get_player_set_piece_shots(uuid)` | player id; also `raw_understat_matches` | Take match date from `matches` via `lens_match_id` |
| `get_player_match_performance(uuid)` and `(text)` | player id; also `raw_understat_matches` | Same: date and teams from `matches` |
| `get_month_top_scorers(int)` | player id; `raw_understat_matches` | Same |
| `get_month_overperformers(int, numeric)` | player id; `raw_understat_matches` | Same |
| `get_gameweek_top_shooter(int, text)` | player id | None |
| `get_team_xg_table(text)` | side | None |
| `get_team_fixture_details(uuid, text, int)` | player id, side | None |
| `get_team_chance_creation(uuid, text, int)` | player id | Check how it finds the creator; see 11.3 |
| `get_team_goals_list(text)` | player id; `raw_understat_matches`; no bridge join | Rewrite on `matches` + `club_shots` |

Before writing the migration, dump each current body from the live database
(`pg_get_functiondef`). Seven of these were last defined in migrations `0060`,
`0079`, `0089`, `0090`, `0135`, `0140`, `0146`; the other twelve predate the
migrations folder, so the database is the only place their text lives.

Also in this migration: add both `bsd` rows to whatever check or comment lists
the allowed `provider` values for the three bridge tables, if one exists.

---

## 6. Phase 2: backend scraper

### 6.1 `backend/config/settings.py`

1. Add a `bsd` entry to each league in `COMPETITIONS`:
   ```python
   "bsd": {"league_id": None},   # filled in after check 0.1
   ```
   `UCL` gets `{"league_id": 7}`. Leagues with `None` skip the fallback.
2. Add one setting:
   ```python
   BSD_FALLBACK_ENABLED = _env_bool("BSD_FALLBACK_ENABLED", True)
   ```
3. Add a helper `bsd_league_id(code)` beside `us_league_url`, raising the same
   kind of clear error when the id is missing.
4. Update the comment above the BSD block: it says BSD is UCL-only and gets
   dropped at season end, which stops being true.

### 6.2 New file `backend/scrapers/bsd_league.py`

Plain HTTPS, no browser. Import `_get`, `_paginate`, `_safe_get` and
`BSDError` from `scrapers/bsd.py` instead of copying them.

Functions:

| Function | Does |
|---|---|
| `fetch_league_events(code, season, date_from, date_to)` | `GET events/` with `league_id`, date window, `status=finished`. Upserts `raw_bsd_league_matches` on `bsd_event_id`, stamping `competition_code` and `season_start_year` |
| `scrape_event_shots(event_id)` | `GET events/{id}/stats/`, take `shotmap`, upsert `raw_bsd_league_shots`. Returns shot count |
| `scrape_event_lineups(event_id)` | `GET events/{id}/lineups/`, upsert `raw_bsd_league_players` on `bsd_api_id` |
| `backfill_player_dobs(team_ids)` | `GET teams/{id}/squad/` once per team per run, fill `date_of_birth` where null |
| `run(code, season, event_ids)` | Drives the three above for the given events. One failing event does not stop the rest |
| `discover_leagues()` | Prints BSD leagues matching "Premier League" / "LaLiga" (check 0.1) |

Shot parsing: copy `_shot_row` and `upsert_shots` from
`backend/wc/scrapers/bsd.py:180-226`, changing only the table name. Do **not**
copy the versions in `backend/scrapers/bsd.py:333-380`: they read the shooter
from `pid` only, and their dedupe key includes the player id. Better still,
move the WC pair into a small shared module (`backend/scrapers/_bsd_shots.py`)
taking the table name as an argument, and have both callers use it.

Command line, for manual backfills:

```
python -m scrapers.bsd_league --competition EPL --since 2026-10-25
python -m scrapers.bsd_league --competition LALIGA --event-id 123456
python -m scrapers.bsd_league --discover-leagues
```

Cost: about three requests per match at one per second. A full weekend of both
leagues is under two minutes.

### 6.3 `backend/scrapers/understat.py`

Two small changes so the pipeline can tell "down" from "nothing new".

1. Add a cheap reachability check that needs no browser:
   ```python
   def understat_reachable(code, season, timeout=15) -> bool
   ```
   A plain `requests.get` of the league URL. True only on HTTP 200 **and** the
   body containing `datesData`. Today an outage costs several browser timeouts
   before the step gives up; this answers in seconds.
2. In `discover_and_store_matches`, raise a new `UnderstatUnavailable`
   exception when the page loads but `datesData` is missing, instead of
   returning an empty list. This closes the quiet hole described in section 2C.
3. Make `main()` return a small result (`matches_attempted`, `matches_failed`)
   instead of `None`, so the caller knows which matches timed out.

---

## 7. Phase 3: resolvers

New file `backend/resolver/resolver_bsd.py`, modelled on
`backend/resolver/resolver_fpl.py`. Three functions, each idempotent, each
with `dry_run`.

### 7.1 `resolve_teams()` → `team_external_ids(provider='bsd')`

- Source: distinct `(home_team_id, home_team)` and away pairs from
  `raw_bsd_league_matches` for the competition.
- Match against `teams.normalized_name` using the same normalise-then-fuzzy
  approach as `team_resolver.find_team_match`, plus a small alias map for
  names that do not normalise to ours (the WC resolver needed one; expect
  entries such as "Wolverhampton" or "Athletic Club").
- `external_id` = BSD team id as text; `provider_name` = BSD name.
- Never creates a canonical team. Unmatched teams are logged and their matches
  skipped.

### 7.2 `resolve_matches()` → `match_external_ids(provider='bsd')`

Copy the logic of `resolver_fpl.resolve_fixtures` (`resolver_fpl.py:353`):

- Resolve both BSD team ids to `lens_team_id`.
- Build `(home lens id, away lens id) → canonical match` for this competition
  and season, the same way that function does.
- The team pair identifies the fixture. Date is a check: refuse if more than
  3 days apart.
- `external_id` = `bsd_event_id` as text.

Do not match on names or on date alone. `resolver_fpl.py` documents why: three
naming conventions disagree, and late kick-offs cross midnight.

### 7.3 `resolve_players()` → `player_external_ids(provider='bsd')`

- Source: `raw_bsd_league_players`.
- `external_id` = `bsd_api_id` as text (the id shots carry).
- Use `resolver_players.find_match(name, dob, team, ...)` unchanged.
- Carry over both safety rules from `resolver_fpl.py`: refuse a match when the
  dates of birth conflict, and require date of birth + surname + first-name
  prefix for the nickname path.
- Never creates a canonical player (Transfermarkt stays master).
- A player with no date of birth yet is matched on name + team only, the same
  standard phase 4c applies to Understat today.

An unmatched shooter still appears on the match shot map under BSD's name. His
shots are missing from his own player page until he is matched.

---

## 8. Phase 4: pipeline, config, workflow

### 8.1 `backend/scripts/run_pipeline.py`

1. **New helper `matches_missing_shots(code, season, since)`**: finished
   canonical matches (`home_score` not null) in the competition and season,
   from `since` onward, with no row in `club_shots`. Easiest as one small SQL
   function, `get_matches_missing_shots(p_competition_code, p_season_start_year, p_since)`,
   added to migration `0156`.

2. **Step 4 (Understat shots)**: before launching the browser, call
   `understat_reachable()`. If false, record `understat_down = True`, log one
   line and skip the step. Treat `UnderstatUnavailable` the same way.

3. **New daily step 8, "BSD shots fallback"**, after the match resolver:
   ```
   if not BSD_FALLBACK_ENABLED or no league id for this competition: skip
   gap = matches_missing_shots(code, season, since = cutoff with lookback)
   eligible = gap where understat_down
                    or match failed in step 4 this run
   if not eligible: log "nothing to fall back for" and return     # zero API calls
   fetch_league_events(window covering eligible matches)
   resolver_bsd.resolve_teams()
   resolver_bsd.resolve_matches()
   for each eligible match now bridged: scrape_event_shots + scrape_event_lineups
   backfill_player_dobs(teams seen)
   resolver_bsd.resolve_players()
   log: N matches covered, M still without shots (list them)
   ```
   On a normal day with Understat healthy this makes no BSD requests.

4. **Failure rules**:
   - Add step 8 to a `BSD_STEPS` set handled like `UNDERSTAT_STEPS`: a failure
     is logged and the run continues to cache refresh and revalidation.
   - Missing `BSD_API_TOKEN` while matches need covering counts as a failure
     of step 8, with a message naming the variable.
   - Per decision D7: after step 8, if `matches_missing_shots` is empty, remove
     the step 4 entry from `soft_failures` and log a warning instead.

5. **Renumber**: `DAILY_STEP_NAMES` gains entry 8 and the loop becomes
   `range(1, 9)`. The numbers are display-only (comment at line 93 says so).

6. **`show_stats()`** at line 425: add the three `raw_bsd_league_*` tables.

7. **Full pipeline** (`--steps`): no change needed for the fallback. Optionally
   add `--steps 11` as "BSD shots fallback" so a full-season rebuild can call
   it.

8. **Cache refresh and revalidation**: unchanged. The existing `match`,
   `landing` and team/player tags already cover every page that shows shots.

9. **While here**: `get_us_shots_cutoff()` (line 253) is not scoped to the
   competition, so an EPL run can move La Liga's cutoff. Not caused by this
   work, but step 8 uses the same cutoff; scope it as
   `get_ws_events_cutoff` already is.

### 8.2 `.github/workflows/_pipeline-club.yml`

Add to the job's `env` block:

```yaml
BSD_API_TOKEN: ${{ secrets.BSD_API_TOKEN }}
```

The secret already exists for the World Cup workflows. Nothing else changes;
`scheduled-epl.yml` and `scheduled-laliga.yml` call this file.

### 8.3 `backend/.env.example` and docs

- Add `BSD_API_TOKEN=` and `BSD_FALLBACK_ENABLED=true`.
- `backend/CLAUDE.md`: new section "Shots: Understat first, BSD fallback"
  covering the view, the fallback rule, the two player-id spaces and the Phase
  0 answers. Fix the line that calls the club BSD tables UCL-only.
- `backend/db/schemas.sql`: add the three tables and the view (the file is
  partial, but new tables have been added to it so far).

---

## 9. Phase 5: frontend

Four queries read the Understat table directly, and one page gates on an
Understat id. All five move to canonical ids.

### 9.1 `frontend/lib/queries/match.ts` (lines 240-304)

- `getMatchShots(usMatchId)` becomes `getMatchShots(wsMatchId)` and calls the
  existing `get_match_shots(p_ws_match_id)` function instead of reading
  `raw_understat_shots_players` and `player_external_ids` by hand.
- Player photo: the function returns the name only. Either add
  `photo_url`/`cutout_url` to its return table in `0157`, or keep the second
  query but key it on `lens_player_id`.
- Map the new `source` and `is_own_goal` fields through.

### 9.2 `frontend/app/match/[slug]/page.tsx:221` and `frontend/app/leagues/[competition]/home-content.tsx:939`

Both call `getMatchShots(match.us_match_id)` only when that id exists. Change
both to pass the WhoScored match id (which every match has) and drop the
`us_match_id` condition. This is the change that makes the 41 matches show
shots at all.

### 9.3 `frontend/lib/queries/landing.ts:262-292` (`getMatchXgTotals`)

Reads the `understat` bridge, then sums the raw table. Replace with one new
function `get_match_xg_totals(p_lens_match_ids uuid[])` over `club_shots`
(add to `0157`), returning home and away totals plus `source`.

### 9.4 `frontend/lib/queries/landing.ts:78-96` (`getShotsForPlayers`)

Selects by `player_id_us`. Move to `get_shots_by_lens_player_ids(uuid[])` and
pass canonical player ids from the caller.

### 9.5 `frontend/lib/queries/player.ts:162`

Calls `get_player_shots` with `p_player_id_us`. Switch to the existing
`p_lens_player_id uuid` version. A player signed after 25 October has no
Understat id at all, so today his shot map is empty even where data exists.

### 9.6 `frontend/types/match.ts:172`

- Add `source?: "understat" | "bsd"` to `MatchShot`.
- Change the `is_own_goal` comment: it will no longer be WC-only.
- `player_id_us` keeps its name to avoid a wide rename; for BSD rows it holds
  the BSD id. It is only used as a grouping key.

### 9.7 Display

- `frontend/components/match/shot-map.tsx` and `shot-details.tsx`: when every
  shot in the match has `source === "bsd"`, show a small "xG: BSD" note where
  the map's caption sits. `last_action` is empty for BSD shots; the details
  panel already tolerates an empty string (the WC page sends one).
- `frontend/components/layout/footer.tsx:73`: add BSD to the data-sources line.
- `frontend/public/llms.txt`, `frontend/app/about/page.tsx`: same wording
  where Understat is named as the shot source.

Nothing changes in the shot-map drawing code. `lib/utils/shot-map.ts` gets the
same 0-to-1 coordinates it gets today.

---

## 10. Phase 6: backfill and rollout order

Ship in this order. Each step is safe on its own.

1. **Phase 0 checks.** Stop if 0.2 fails.
2. **Migration `0155`** (tables). No reader is affected.
3. **Backend**: settings, `bsd_league.py`, `resolver_bsd.py`. Merge with
   `BSD_FALLBACK_ENABLED=false` in the workflow.
4. **Manual backfill**, from a laptop:
   ```
   python -m scrapers.bsd_league --competition EPL    --since 2026-10-25
   python -m scrapers.bsd_league --competition LALIGA --since 2026-10-25
   python -m resolver.resolver_bsd --competition EPL
   python -m resolver.resolver_bsd --competition LALIGA
   ```
   Expected: 20 EPL and 21 La Liga matches bridged, about 25 shots each.
5. **Audit** (section 13) before anything reads the data.
6. **Migrations `0156` and `0157`** (view, then functions). From here the site
   can show BSD shots.
7. **Frontend** changes. Deploy, then `POST /api/revalidate` with the `match`,
   `landing`, team and player tags. Remember the firewall rule in
   `docs/BOT_PROTECTION.md`.
8. **Turn the fallback on**: set `BSD_FALLBACK_ENABLED=true`, add the secret to
   `_pipeline-club.yml`, run the EPL workflow once by hand and read the step 8
   log.
9. **When Understat returns**: no action. Its scraper's cutoff is still at
   25 October, so the first healthy run backfills every match since, and the
   view switches those matches back. Confirm with the count query in 13.4.

Rollback at any point: set `BSD_FALLBACK_ENABLED=false`. To hide BSD shots
already stored, delete the `match_external_ids` rows with `provider = 'bsd'`;
the view then returns Understat rows only.

---

## 11. Known differences users may notice

1. **xG values differ between providers.** A match shown from BSD and later
   from Understat will change its xG slightly. Season totals for a team or
   player (`get_team_xg_table`, overperformers) will be a mix until Understat
   backfills. Check 0.6 says how big this is.
2. **No "last action" for BSD shots.** The shot detail line that says, for
   example, "Throughball" is blank.
3. **No assister on BSD shots.** `assisted_by_id_us` has no BSD equivalent in
   the shot map (BSD's incidents list assists for goals only). Anything that
   counts chances created from the shot table under-counts for BSD matches.
   `get_team_chance_creation` needs a look: if it relies on this column, use
   WhoScored key passes for BSD matches instead.
4. **Unmatched shooters.** Shown by BSD's name on the match map, absent from
   player pages until Transfermarkt has the player.

---

## 12. Out of scope, but related

1. **Player xG/xA season totals.** Daily step 3
   (`scrapers/understat_stats_update.py` → `raw_understat_player_profiles`)
   is also down, so season xG and xA on player pages and percentiles have been
   frozen since 25 October. This plan fixes shots only. BSD's
   `events/{id}/player-stats/` could fill that gap the same way; it deserves
   its own plan because percentile maths depends on it.
2. **Match scores.** Not affected. The resolver already prefers WhoScored's
   score.
3. **Other leagues.** Bundesliga, Serie A and Ligue 1 are in the registry but
   not scraped. They pick this up for free once they have a BSD league id.

---

## 13. Tests and audits

### 13.1 Unit tests: new `backend/tests/test_bsd_fallback.py`

- Shot row parser reads `player_id`, falls back to `pid`.
- Dedupe key ignores the player id.
- Eligibility: Understat down → every gap match eligible; a match whose page
  failed in step 4 → eligible; Understat up and the match simply not on its
  league page yet → not eligible, however old.
- `understat_reachable` is false for a 200 response with no `datesData`.

### 13.2 Pipeline tests: extend `backend/tests/test_pipeline_resilience.py`

Follow the existing `daily_run` fixture.

- Understat outage → step 8 runs and receives `understat_down=True`.
- Understat outage fully covered by BSD → run exits 0 (decision D7).
- Understat outage, BSD also failing → run reaches the resolver and
  revalidation, exits non-zero.
- No BSD token and nothing to cover → step 8 is a no-op, not a failure.
- Healthy Understat, no gap → zero BSD requests.

### 13.3 Resolver tests: extend `backend/tests/test_resolver.py`

- Fixture bridge refuses a team-pair match more than 3 days apart.
- Player with a conflicting date of birth is refused.

### 13.4 Database audits, run after the backfill

```sql
-- every finished match has shots from exactly one source
select m.competition, s.source, count(distinct m.lens_match_id)
from matches m left join club_shots s using (lens_match_id)
where m.season = '2026' and m.home_score is not null
group by 1, 2;

-- goals in shots agree with the scoreline
select m.lens_match_id, m.home_score,
       count(*) filter (where s.side = 'h' and s.result = 'Goal') as home_goals_from_shots
from matches m join club_shots s using (lens_match_id)
where s.source = 'bsd'
group by 1, 2
having m.home_score <> count(*) filter (where s.side = 'h' and s.result = 'Goal');

-- shooters with no canonical player
select provider_player_name, count(*)
from club_shots where source = 'bsd' and lens_player_id is null
group by 1 order by 2 desc;

-- no BSD player id claimed by two canonical players, and the reverse
select external_id, count(*) from player_external_ids
where provider = 'bsd' group by 1 having count(*) > 1;
```

The second query will list matches with own goals; those need the rule from
check 0.5 to come out even.

### 13.5 Frontend

- `npm run build` and type check (CI requires it).
- Open one backfilled EPL match and one La Liga match: shot map, xG bar, key
  events, team stats.
- Open one pre-October match: unchanged, no "xG: BSD" note.
- Open a player page for someone who scored in November.

---

## 14. File checklist

| File | Change |
|---|---|
| `supabase/migrations/0155_bsd_league_raw.sql` | New: three raw tables |
| `supabase/migrations/0156_club_shots_view.sql` | New: view + `get_matches_missing_shots` |
| `supabase/migrations/0157_repoint_shot_readers.sql` | New: 19 functions moved to the view, 2 new functions |
| `backend/config/settings.py` | `bsd` ids in `COMPETITIONS`, two settings, helper, comment fix |
| `backend/scrapers/bsd_league.py` | New |
| `backend/scrapers/_bsd_shots.py` | New: shared shot parser (optional but recommended) |
| `backend/scrapers/understat.py` | Reachability check, `UnderstatUnavailable`, return value |
| `backend/resolver/resolver_bsd.py` | New: teams, matches, players |
| `backend/scripts/run_pipeline.py` | Step 8, reachability pre-check, failure rules, stats, cutoff scope |
| `backend/tests/test_bsd_fallback.py` | New |
| `backend/tests/test_pipeline_resilience.py`, `test_resolver.py` | Extended |
| `backend/.env.example`, `backend/CLAUDE.md`, `backend/db/schemas.sql` | Docs |
| `.github/workflows/_pipeline-club.yml` | `BSD_API_TOKEN` in `env` |
| `frontend/lib/queries/match.ts` | `getMatchShots` by WhoScored id through the function |
| `frontend/lib/queries/landing.ts` | Two queries moved off the raw table |
| `frontend/lib/queries/player.ts` | Call the `uuid` version of `get_player_shots` |
| `frontend/app/match/[slug]/page.tsx`, `frontend/app/leagues/[competition]/home-content.tsx` | Drop the `us_match_id` condition |
| `frontend/types/match.ts` | `source` on `MatchShot` |
| `frontend/components/match/shot-map.tsx`, `shot-details.tsx`, `components/layout/footer.tsx` | Source note and attribution |

---

## 15. Open questions for the team

1. Is BSD's licence fine for showing league shot data on the public site, as
   it was for the World Cup?
2. Decision D7: should a fully covered Understat outage end the run green?
3. When Understat returns, are you happy for xG on the 41 matches to change to
   Understat's numbers, or should a match keep whichever source it was first
   shown with?
