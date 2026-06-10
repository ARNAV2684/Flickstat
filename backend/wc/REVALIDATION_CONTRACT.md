# World Cup — Revalidation Contract (for the WC scrape pipeline)

> How the WC scraper refreshes the frontend after a run. The frontend caches every WC page
> permanently (`cacheLife("max")`) and only refreshes when a cache **tag** is busted via the
> revalidate webhook. This doc is the contract the scraper must follow.

## The endpoint

```
POST https://www.flickstat.com/api/revalidate
Headers: { "Authorization": "Bearer <REVALIDATE_SECRET>", "Content-Type": "application/json" }
Body:    { "tags": ["wc"] }
```

- Auth: `REVALIDATE_SECRET` env var (same secret the EPL pipeline used).
- Accepted tags: **`wc`** (coarse, busts the whole WC surface) and any **`wc-*`** granular tag.
  EPL tags (`player/match/standings/landing/team`) are **rejected** on purpose — EPL is frozen
  cold storage. UCL (`ucl`) still accepted.
- Response: `{ "revalidated": [...], "skipped": [...], "timestamp": ... }`. Anything in
  `skipped` was not a valid tag (typo or an EPL tag) — check it if a page won't refresh.

## The simple flow (recommended for a run-once scraper)

After the scraper finishes writing to the `wc_` tables, make **one** call:

```python
import os, requests

def revalidate_wc(tags=("wc",)):
    r = requests.post(
        "https://www.flickstat.com/api/revalidate",
        headers={"Authorization": f"Bearer {os.environ['REVALIDATE_SECRET']}"},
        json={"tags": list(tags)},
        timeout=20,
    )
    r.raise_for_status()
    print("revalidated:", r.json())

# end of pipeline run:
revalidate_wc()              # busts the ENTIRE WC surface in one call
```

Every WC cached function also carries the coarse `wc` tag, so `["wc"]` refreshes **all** WC
pages. Each page then re-renders from the fresh DB on its next visit and re-caches. Done.

> Pages re-render **lazily on next visit** (first visitor pays one render). To warm them
> eagerly, optionally GET the key URLs after the bust (hub `/`, `/worldcup/bracket`, each
> `/worldcup/group/<a..l>`). Not required.

## Granular tags (optional optimization)

If you'd rather refresh only what changed (skips re-rendering untouched pages), post the
specific tags instead of `wc`:

| What changed in the scrape | Tags to post |
|---|---|
| Group-stage result(s) | `wc-standings`, `wc-group-<letter>` (each affected, lowercase a–l), `wc-match-<n>` (each finished match number) |
| Knockout result advances a team into a slot | `wc-bracket`, the two affected `wc-match-<n>` |
| A player's stats refilled (their match scraped) | `wc-player` (umbrella — busts every player's cached profile + extras) |
| Squad / nation data changed | `wc-team-<slug>` (slug = `wc_teams.normalized_name`, spaces→hyphens), `wc-team-slugs` |
| Slug set changed (player added/removed) | `wc-player-slugs` |

Notes:
- `wc-match-<n>` uses the **FIFA match number** (1–104), matching `/worldcup/match/<n>`.
- `wc-group-<letter>` is lowercase (`wc-group-a` … `wc-group-l`).
- `wc-player` is an **umbrella** tag carried by both player cache fns (profile keyed by slug +
  extras keyed by EPL lens id) — post it once to refresh all player pages; you don't need to
  enumerate per-player slugs.
- The hub `/` and `/worldcup/bracket` read standings, so `wc-standings` + `wc-bracket` cover them.

When unsure, just post `["wc"]` — correctness over micro-optimization.

---

## Appendix — Post-kickoff: lighting up the match page (frontend, deferred work)

The match page (`/worldcup/match/[match_no]`) currently renders a static scaffold
(`components/world-cup/wc-match-analysis.tsx`) with six "Available after kickoff" cards. When
match data starts landing in the `wc_raw_*` tables, wire each card to real data + the EPL viz
components (the data layer stays the house `"use cache"` + `safeFallback` pattern):

| Card | WC data source (build a `lib/queries/wc/*` reader, tag `wc-match-<n>`) | Reuse EPL component |
|---|---|---|
| Lineups | `wc_raw_whoscored_lineups` (formation, XI, subs) | `components/match/formation-display` |
| Shot Map | `wc_raw_bsd_shots` (or RPC `get_wc_match_shots`) | `components/match/shot-map` |
| Pass Network | `wc_raw_whoscored_events_players` (or `get_wc_match_pass_network`) | `components/match/match-pass-network` |
| Heatmaps | WhoScored events (or `get_wc_match_heatmap`) | `components/match/match-heatmap` |
| Momentum & xG | `wc_raw_bsd_matches.momentum` / `xg_per_minute` | `components/match/match-momentum`, `xg-bar` |
| Match Stats | `wc_raw_bsd_matches.team_stats_*` / `wc_raw_bsd_player_stats` | `components/match/stat-bars`, `player-scatter` |

Each reader is tagged `wc-match-<n>`, so the scraper's revalidate bust refreshes the page
automatically. **Live (in-play) views** — split a cached shell from an uncached `<Suspense>`
live region polling `/api/wc/live/[matchId]` + `/api/wc/odds/[matchId]` — are a **separate**
effort (WebSocket relay) and are NOT part of this contract. See
`backend/wc/LIVE_PIPELINE_HANDOFF.md` and `frontend/RENDERING_STRATEGY_PLAN.md`.
