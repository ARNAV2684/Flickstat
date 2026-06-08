# World Cup 2026 — Live Data Pipeline Handoff

> Build the **post-kickoff ingestion pipeline** for WC 2026: one trigger that runs
> every scraper in order, fills the (currently empty) live/raw `wc_` tables, and
> revalidates the frontend. Mirrors the EPL `scripts/run_pipeline.py` pattern.
> Companion to `backend/wc/FRONTEND_HANDOFF.md` (which covers the static data the
> frontend already renders). Backend context: `backend/CLAUDE.md` "World Cup 2026".

## 1. Goal

The static WC data is done (squads, teams, history, legends, fixtures, bracket,
standings — all loaded). The **live layer is not built** — these tables are
**empty** and the frontend shows "after kickoff" placeholders against them:

| Target table | Filled by | Feeds (frontend) |
|---|---|---|
| `wc_raw_whoscored_matches` | WhoScored events | match registry |
| `wc_raw_whoscored_events_players` | WhoScored events | pass map, heatmap, defensive map |
| `wc_raw_whoscored_lineups` | WhoScored lineups | lineups / formation |
| `wc_raw_bsd_matches` | BSD | match shell |
| `wc_raw_bsd_shots` | BSD | **shot map** |
| `wc_raw_bsd_player_stats` | BSD | player match stats / ratings |
| `wc_live_snapshots` (latest-only) | BSD live | live score, **momentum**, team stats, xG |
| `wc_odds_snapshots` (latest-only) | BSD | **odds** |
| `wc_group_standings` | recompute (exists) | group tables (live) |

We want **one command** that runs all of this in dependency order (like the EPL
`run_pipeline.py`), plus a **live relay** for true real-time (BSD WebSocket).

## 2. The pattern to mirror

`backend/scripts/run_pipeline.py` is the model: a single orchestrator with
`STEP_NAMES`, `DEPENDENCIES`, and flags (`--steps`, `--daily`, `--dry-run`,
`--stats`) that runs steps in dependency order and prints a summary.

**New home:** `backend/wc/scripts/` already exists (empty package). Put the WC
orchestrator there:

```
python -m wc.scripts.run_live_pipeline            # one full cycle
python -m wc.scripts.run_live_pipeline --steps 1,2,3   # subset
python -m wc.scripts.run_live_pipeline --dry-run  # no writes
python -m wc.scripts.run_live_pipeline --revalidate-only
```

Reuse the shared `backend/{db,utils,config}` packages, same as the other `wc/`
modules. **Isolation rule (hard):** write ONLY `wc_` tables — never the EPL
canonical/raw tables. Everything idempotent (upsert on stable keys).

## 3. Sources → scripts → tables (templates already exist)

Port the existing EPL scrapers into `wc/scrapers/` (swap targets to `wc_` tables
and WC scope). They're close to drop-in:

| New file | Copy from | Writes |
|---|---|---|
| `wc/scrapers/bsd.py` | `scrapers/bsd.py` (built for UCL — same BSD API + `Authorization: Token`) | `wc_raw_bsd_matches`, `wc_raw_bsd_shots`, `wc_raw_bsd_player_stats`, `wc_live_snapshots`, `wc_odds_snapshots` |
| `wc/scrapers/whoscored_events.py` | `scrapers/whoscored_events.py` (soccerdata UC browser) | `wc_raw_whoscored_matches`, `wc_raw_whoscored_events_players` |
| `wc/scrapers/whoscored_lineups.py` | `scrapers/whoscored_lineups.py` | `wc_raw_whoscored_lineups` |
| (exists) `wc/seed/fixtures.py --standings` | — | `wc_group_standings` (recompute from finished group matches) |

`scrapers/bsd.py` already documents the **two BSD player-ID spaces** —
`bsd_player_id` (PK; incidents/player-stats/lineups) vs `bsd_api_id` (upstream;
shotmap/average_positions) — and backfills `bsd_api_id` from lineups. Keep that.

## 4. BSD API reference (explored 2026-06-08, token verified)

- **Base** `https://sports.bzzoiro.com` · **Auth** header `Authorization: Token <BSD_API_TOKEN>` · football under `/api/v2/…` · full OpenAPI at `/api/schema/`.
- **Match goldmine** — `GET /api/v2/events/{id}/stats/` returns in one call:
  - `stats{home,away,first_half,second_half}` — ~50 team stats; ratio stats are `{value,total,pct}` (crosses, dribbles, long_balls, duels…); includes `ball_possession, total_shots, shots_on_target, big_chances, pass_accuracy_pct, xg`.
  - `shotmap[]` — each shot `{min, player_id, home, type(goal/block/save/miss), sit, body, xg, xgot, pos{x,y,z}, gm{x,y,z}(goalmouth), gml, block{x,y,z}, gtype}` (ball-trajectory-ready 3D coords).
  - `momentum[] {m,v}` (minute, pressure index) · `xg_per_minute[]` · `average_positions{home,away}`.
- **Other per-match:** `/events/{id}/lineups/` (`lineups{home,away}` = `{team_id, formation, confidence, players[], substitutes[]}`, player `{id,name,position,jersey_number,ai_score}`), `/odds/` (`{home_win,draw,away_win,over/under 1.5/2.5/3.5, btts_*}`), `/odds/comparison/`, `/polymarket/`, `/incidents/`, `/h2h/`, `/prediction/`, `/player-stats/`, `/metadata/` (kit colours, fun facts, **AI match preview**).
- **Discovery:** `/api/v2/events/live/` (live now), events by date, `/leagues/{id}/standings/`. The **WC 2026 competition isn't in BSD yet** (checked 3 days out — only qualification leagues exist). At kickoff, find its `league_id` (`list_leagues` / events-by-date) and the per-match `event_id`s.
- **Live WebSocket (paid):** events carry `live_websocket: true`. This is the real-time channel (score + shots + odds). A **relay process** subscribes and writes `wc_live_snapshots` / `wc_raw_bsd_shots` / `wc_odds_snapshots` continuously — the periodic orchestrator handles the heavier WhoScored events/lineups after full-time.

## 5. The match bridge (critical — how providers map to our matches)

`wc_matches` already has a `bsd_event_id` column and a stable `match_no` (FIFA 1–104).

- **BSD:** map `BSD event_id → wc_matches.bsd_event_id` and `wc_match_external_ids(provider='bsd', external_id=event_id)`. BSD `team_id → wc_team_external_ids(provider='bsd')`.
- **WhoScored:** `wc_match_external_ids(provider='whoscored')` + the raw `match_id_ws`; needs the WC **stageId** (only exists once the tournament starts).
- **Players:** resolve `bsd_player_id` / `player_id_ws` → `lens_wc_player_id` via `wc_player_external_ids` (the resolver `wc/resolver/resolver.py` already maps WhoScored; **add a BSD pass**).
- **Match-state sync (do first each cycle):** pull BSD WC events → upsert `wc_matches` on `match_no` (set `bsd_event_id`, `status`, `home_score`/`away_score`). This is what flips matches to `finished` and feeds standings recompute.

## 6. Proposed pipeline steps (dependency order)

1. **Sync match state** — BSD WC events (live + by date) → update `wc_matches` (`bsd_event_id`, `status`, scores). *(no deps)*
2. **BSD live + shots + player-stats** — for live/finished matches → `wc_live_snapshots` (score, team stats, `momentum_json`, xG) + `wc_raw_bsd_shots` + `wc_raw_bsd_player_stats` + `wc_raw_bsd_matches`. *(needs 1)*
3. **BSD odds** → `wc_odds_snapshots`. *(needs 1)*
4. **WhoScored events** (after FT) → `wc_raw_whoscored_matches` + `wc_raw_whoscored_events_players`. *(needs 1; WARP OFF for Cloudflare)*
5. **WhoScored lineups** → `wc_raw_whoscored_lineups`. *(needs 4's cache)*
6. **Recompute standings** — `wc/seed/fixtures.py` `recompute_standings()` → `wc_group_standings`. *(needs 1: finished scores)*
7. **Resolve new ids** — map fresh BSD/WS player + match ids → canonical bridges. *(needs 2,4)*
8. **Revalidate frontend** — see §7. *(needs all)*

## 7. Revalidation contract (frontend)

Every WC frontend query is cached with `cacheTag("wc", <specific>)`. Tags in use
(from `frontend/lib/queries/wc/*`):

```
wc            (umbrella — on EVERY wc query)
wc-standings  wc-bracket  wc-player-slugs  wc-team-slugs
wc-group-<a..l>   wc-match-<matchNo>   wc-team-<slug>
wc-player-profile-<slug>   wc-player-<lensWcPlayerId>
```

After a cycle, the pipeline calls the existing endpoint:

```
POST https://<site>/api/revalidate
Authorization: Bearer <REVALIDATE_SECRET>
{ "tags": [...] }
```

- **Simplest:** `{"tags":["wc"]}` busts **all** WC pages (every query carries the `wc` umbrella). Fine for periodic runs.
- **Targeted (less churn):** per updated match → `["wc-match-<n>","wc-standings","wc-group-<letter>","wc-bracket"]` + each side's `wc-team-<slug>` + scorers' `wc-player-profile-<slug>`.

> ⚠️ **FRONTEND BLOCKER — must fix first.** `frontend/app/api/revalidate/route.ts`
> has `VALID_TAGS = ["player","match","standings","landing","team","ucl"]` — it
> does **NOT** include `wc`, so any `wc*` tag is silently skipped. Add the `wc`
> tags (or relax the check to allow any tag starting with `wc`). Until then,
> revalidation no-ops and pages stay stale. *(This is also tracked as a WC
> frontend follow-up.)*

## 8. Scheduling

- **Pre-kickoff:** nothing runs (no WC events in the providers yet).
- **During the tournament (~Jun 11 – Jul 19):**
  - **Live relay** (long-running): BSD WebSocket → `wc_live_snapshots` + shots + odds in real time, with frequent targeted revalidate of the live match(es).
  - **Periodic orchestrator** (`run_live_pipeline --once` on a short cron, e.g. every few minutes, and a fuller pass after each FT): WhoScored events/lineups, standings recompute, id resolution, umbrella revalidate.
- Model the cron on EPL's `--daily`, just more frequent on match days.

## 9. RPCs (serving the data)

`get_wc_match_full`, `get_wc_match_shots`, `get_wc_match_heatmap`,
`get_wc_match_pass_network`, `get_wc_live_snapshot`, `get_wc_odds_snapshot`
already exist (migration `wc_rpcs_v1`) and will return data once the tables fill.
Verify their output shapes against the frontend match-page components (which
reuse the EPL/UCL BSD viz — the BSD shapes here are nearly identical to the
`Ucl*` types). The frontend currently table-reads for static pages; for live
match data, either extend these RPCs to the needed shape or table-read.

## 10. Quick-start checklist

1. Set `BSD_API_TOKEN` in the backend env (the token is a header value: `Authorization: Token …`).
2. `wc/scrapers/bsd.py` ← port `scrapers/bsd.py` (WC team/event scope, `wc_raw_bsd_*` + `wc_live_snapshots` + `wc_odds_snapshots`).
3. `wc/scrapers/whoscored_events.py` + `whoscored_lineups.py` ← port the EPL ones (WC stageId, WARP OFF).
4. `wc/scripts/run_live_pipeline.py` ← the orchestrator (steps §6).
5. Add the `wc` tags to the frontend `VALID_TAGS` (§7) — otherwise revalidation does nothing.
6. Extend `wc/resolver/resolver.py` with a BSD player/match resolution pass.
7. At kickoff: find the WC `league_id` in BSD, map `bsd_event_id` onto `wc_matches`, run.

## 11. Gotchas

- **WhoScored stageId for WC only exists post-kickoff** — the events scraper can't run before matches start (the profiles scraper used name-search precisely because there was no pre-kickoff stageId).
- **Idempotency:** upsert on `match_no` (matches), `bsd_event_id`, raw `match_id_ws` / shot ids. Safe re-runs are essential for a frequent cron.
- **`wc_live_snapshots` / `wc_odds_snapshots` are latest-only** (relay-written) — overwrite, don't append.
- **Isolation:** never read/write EPL tables; the WC flow is fully `wc_`-prefixed.
- **WhoScored Cloudflare:** run those scrapers with WARP OFF (seleniumbase UC), per the existing notes in `backend/CLAUDE.md`.
