# Fantasy Premier League — Frontend Handoff

Backend is built, running on schedule, and verified against live data. This is
what exists, how to read it, and the things that will waste your time if nobody
tells you.

**Premier League only.** FPL is a Premier League game; `competitions.has_fantasy`
is true for EPL alone. Nothing in this layer takes a competition parameter and
nothing should.

---

## 1. What exists

| | |
|---|---|
| **Ingest** | Nightly 02:00 UTC — prices, injuries, ownership, fixtures |
| | Weekly Wed 03:20 UTC — per-gameweek + past-season history |
| **Identity** | 621/652 players, 20/20 clubs, 380/380 fixtures bridged to canonical |
| **Read layer** | 5 RPCs + `frontend/lib/queries/fpl.ts` |
| **Cache busting** | Pipeline POSTs `{tags:["fpl"]}` to `/api/revalidate` |

Both cron jobs run from cron-job.org against `workflow_dispatch`, the same way
every other scheduled job here does.

## 2. Start here

Everything you need is in **`frontend/lib/queries/fpl.ts`**. It is typed,
cached (`cacheLife("max")` + `cacheTag("fpl")`), and wrapped in `safeFallback`
like every other query file.

```ts
import { getFplPlayerPool, getFplInjuryList, getFplPriceChanges,
         getFplFixtureTicker, getFplSetPieceTakers } from "@/lib/queries/fpl";

// cheap midfielders who actually play, available only
const mids = await getFplPlayerPool({
  position: "MID", maxPrice: 6.0, minMinutes: 150, availableOnly: true,
});
```

**`getFplPlayerPool()` is the workhorse** — the shape a browse, filter or
compare page is built on. The other four are narrow lists for specific
sections.

## 3. The one thing that makes this ours

Every player-shaped row carries **`lens_player_id` and `slug`**. That is the
entire reason FPL was bridged onto canonical identity instead of kept as a
silo — an FPL row can link straight into our own player page, with its shot
map, heat map and percentile radar.

```tsx
{p.slug ? <Link href={`/player/${p.slug}`}>{p.web_name}</Link> : p.web_name}
```

`lens_player_id` is **null for ~13 academy players** Transfermarkt doesn't
carry. Render those unlinked rather than filtering them out — they are real
players in the game, and a squad list that silently drops one is worse than one
showing a name without a link.

The fixture bridge means you can also go the other way: FPL gameweek points
joined to our own event data for the same match. Bruno's GW2 returns 23 FPL
points and 87 BPS alongside our 8 shots and 2.21 xG.

## 4. Fields worth knowing

- **`price`** is already divided by 10 and pinned to one decimal. `5.6` means
  £5.6m. Do not divide again.
- **`defensive_contribution`** is FPL's newer scoring category (tackles,
  interceptions, blocks, clearances, recoveries). It is often the difference
  between a cheap midfielder who returns and one who doesn't, and it is not
  visible anywhere in the official FPL UI — a genuine edge worth surfacing.
- **`penalties_order` / `freekicks_order` / `corners_order`** — 1 is first
  choice, null for most players. Roughly 135 of 650 have any duty at all.
- **`status`** — `a` available, `d` doubtful, `i` injured, `s` suspended,
  `u` unavailable (left the league). Only `a` is fine to start.
- **`next_difficulty`** is FPL's own 1–5 rating, lower is easier.

## 5. Suggested pages → backing data

| Page / section | Query |
|---|---|
| Player browse + filters | `getFplPlayerPool({ position, maxPrice, ... })` |
| Injury / availability board | `getFplInjuryList()` |
| Price risers & fallers | `getFplPriceChanges(7)` |
| Fixture ticker grid | `getFplFixtureTicker(from, to)` |
| Set-piece takers by club | `getFplSetPieceTakers()` |

`/fantasy` and `/fpl` already exist as shells. `/fantasy` is the bottom-nav
destination and is deliberately promise-free; `/fpl` is a marketing landing
page.

## 6. Gotchas that will cost you an afternoon

**Never query `raw_fpl_*` directly.** Those tables are RLS-enabled with **no
policies** — service-role only, matching the club raw layer. A
`.from("raw_fpl_elements")` call returns **zero rows, not an error**, which is
the most confusing possible failure. If you need a shape the RPCs don't
provide, ask for another RPC.

**The injury list's ownership threshold defaults to 0, and should stay there.**
Managers sell injured players fast, so ownership among unavailable players tops
out around 4–5%. Passing `5` returns an empty list that looks like a bug.

**Price history only exists because we record it.** FPL's API has no history
endpoint — `bootstrap-static` is a snapshot of *now*. `getFplPriceChanges`
reads an append-only log the nightly pipeline maintains by diffing. It cannot
be backfilled if the pipeline stops, so a gap in that data is permanent.

**Ownership history is the same.** `selected_by_percent` is overwritten
nightly; the daily series in `fpl_player_daily` is the only record of it. There
is no RPC over that table yet — ask if you want ownership trend charts.

**Cache tag is `fpl`.** The nightly pipeline busts it. If FPL data looks
frozen, check revalidation is landing before suspecting the queries.

## 7. Data shape reminders

- **Two gameweeks played.** Every "form" number is a small sample. Minutes,
  starts and set-piece order are *roles* and far more trustworthy this early
  than points or xG.
- **13 players have no canonical identity**, all on 0 minutes.
- **~102 players have no age/height** from WhoScored — the display falls back
  to Transfermarkt values, so you should not see blanks.

## 8. Not built — ask before assuming

- **Manager squad import** (`entry/{id}/…`) — `/fantasy` promises "bring your
  team in"; the endpoints are public and verified working, but nothing ingests
  them yet.
- **Live in-play points** (`event/{gw}/live/`).
- **`event-status/`** — whether bonus points and prices are final for a
  gameweek.
- **RPCs over `fpl_player_daily`** (ownership trends) and
  `raw_fpl_element_history` (per-gameweek detail) — the tables are populated,
  there is just no read function yet.

## 9. Where the backend lives

```
backend/scrapers/fpl.py              nightly ingest
backend/scrapers/fpl_history.py      weekly gameweek sweep
backend/resolver/resolver_fpl.py     identity: players, teams, fixtures
backend/scripts/run_fpl_pipeline.py  runner + revalidate
supabase/migrations/0106-0110        13 tables + 5 RPCs
```

Full design notes, including why everything is keyed on FPL's `code` rather
than `id`, are in the "Fantasy Premier League" section of `backend/CLAUDE.md`.
