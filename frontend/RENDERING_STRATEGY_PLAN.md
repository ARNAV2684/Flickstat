# Rendering Strategy Plan — PL Cold-Storage Freeze + World Cup ISR (live layer deferred)

> Status: **IMPLEMENTED in PR #64** — Part A (PL cold storage / bake-on-demand) + Part B & D
> (WC on-demand ISR wiring) are shipped; a clean production deploy seals PL as cold storage.
> Author hand-off after a full route audit of the Next.js 16 Cache Components frontend. Live
> match layer (score/momentum/odds, relay, polling islands) remains **explicitly deferred** —
> Arnav + a collaborator will build the WebSocket/live tier separately. This plan covers
> **everything except the live layer.**

## 0. Ground truth (from the audit)

- The whole app is **Next.js 16 Cache Components** (`cacheComponents: true`). Rendering is
  governed by `'use cache'` + `cacheTag(...)` + `cacheLife('max')` — there are **zero**
  legacy `export const dynamic/revalidate/fetchCache/runtime` anywhere. `experimental.ppr`
  is off; no custom `cacheLife` profiles exist (everything uses built-in `'max'`).
- The supabase **anon client forces `fetch cache:'no-store'`**, so 100% of caching is the
  function-level `'use cache'` layer. Freshness changes ONLY via `revalidateTag`.
- House cache idiom (`lib/queries/safe-cache.ts`): an inner `_xCached()` with `'use cache'`
  + `cacheLife('max')` + `cacheTag(...)` that **throws on error**, wrapped by `safeFallback`
  returning `[]/null`. Keep this shape in any change (throw-then-fallback prevents a cached
  `null` from poisoning forever under `'max'`).
- **PL → WC swap already happened structurally:** `/` is the WC hub; EPL home was `git mv`'d
  to `/leagues/premier-league/`. PL pages still *refresh* only because the daily pipeline
  busts their tags.
- **Every WC page is already pure SSG** (full `generateStaticParams` + `cacheLife('max')` +
  `cacheTag('wc', …)`). But **`/api/revalidate` silently drops every WC tag** — its
  `VALID_TAGS = {player, match, standings, landing, team, ucl}` has no `wc`. So WC
  "on-demand ISR" is currently **non-functional** (pages are unintentionally frozen).
- WC routes live under **`/worldcup/*`** (NO hyphen) — `frontend/CLAUDE.md` says
  `/world-cup/*`; the docs are stale, the code is consistent at `/worldcup`.
- Data layer is direct anon `.from().select()` joined in JS (the `get_wc_*` RPCs exist in
  the DB but are unused) — **keeping as-is** per decision.

---

## Part A — Premier League → cold storage ("freeze + bake-on-demand")

**Premise (Arnav-guaranteed):** the EPL 2025-26 season is over; PL tables in Supabase will
not change; no more PL scraping. **Two goals:** (1) PL pages never change again, AND
(2) future WC deploys do **NOT build/render the ~1,000 PL pages at all** — PL costs ~zero
build time + ~zero Supabase egress on every WC redeploy.

> **Why the old "lightweight" wasn't enough:** in one Next app every deploy rebuilds every
> route, and PL's `generateStaticParams` returns ALL slugs → the build prerenders ~1,000 PL
> pages (each running its Supabase queries) on **every** WC deploy. Freezing the *inputs*
> makes the output identical but does **not** remove that build work/cost. The fix is to stop
> *prebuilding* PL and let pages render **on first visit** instead (then cache forever).

### Half 1 — Stop building PL at deploy (the cost win)

**A1 — Defer PL prerender (the headline change).** In `/player/[slug]`, `/team/[slug]`,
`/match/[slug]`, change `generateStaticParams` to return a **minimal stub (1 slug each)**
instead of the full list (`getAllPlayerSlugs` / `getAllTeamSlugs` / `getAllMatchSlugs`).
`dynamicParams` stays default (true), so every non-prebuilt PL page renders **on first
visit** and caches under `cacheLife('max')` forever. Keep **1** stub (not `[]`) — Cache
Components requires ≥1 prerendered entry (same reason `/compare` keeps one pair).
→ *Outcome:* the build prerenders ~3 PL pages instead of ~1,000. **~1,000 page renders +
their Supabase queries vanish from every WC build.** Pages nobody visits are never rendered
→ ~zero cost. (`/leagues/premier-league` is a single page — leave static; `/compare`,
`/matches`, `/search`, `/leagues` already don't mass-prebuild.)

### Half 2 — Guarantee those lazily-rendered PL pages are frozen forever

Since a PL page now renders on first visit, make sure that render is always identical and can
never be regenerated afterward:

**A2 — Pause the trending-media cron** (PL's only moving build input). A daily
`ingest-trending-media` pg_cron adds YouTube videos to `trending_media`/`media_teams` that PL
home/team/match pages read (`getTrendingRail`, `getTrendingForTeam`, `getMatchHighlight`).
Set `media_channels.is_active = false` (or unschedule `ingest-trending-media-daily`).
Reversible. → an on-demand PL render always produces the same media.

**A3 — Remove PL tags from `/api/revalidate`.** Drop `player, match, standings, landing,
team` from `VALID_TAGS` (keep `ucl`). → once a PL page is rendered + cached, nothing can ever
bust/regenerate it.

**A4 — Pin `/compare` stub param.** Replace its live-top-2-scorers `generateStaticParams`
with a hardcoded pair → deterministic.

**A5 — The two request-time live surfaces (accept as-is).** `/matches` (client-side
`get_matches_by_month`) and `/search` (uncached SSR `search_players`) read the live DB per
request, not at build — stable because the DB is frozen. No action; snapshot later only if
true byte-immutability is wanted.

**A6 — One clean production deploy.** From then on, every WC redeploy skips PL entirely;
PL pages bake once on first visit and stay frozen.

> **Sanity checks:** confirm no `now()`/random in `getFeaturedMatchSlug` / gameweek-leader
> selection (season in the past ⇒ stable); confirm UCL is over so the PL home `UclBand`
> (`ucl` tag) is frozen (or remove the band).

**A — Outcome:** one app, one domain, nav consistent. After one deploy, PL is cold storage:
WC redeploys **don't build or query PL** (huge build-time + Supabase-egress saving), and PL
pages can't change (frozen data + no revalidation). The first visitor to a given PL page pays
one quick on-demand render; everyone after gets it instantly from cache; un-visited pages
cost nothing.

> **If you ever want PL removed from the build *entirely* (route code included):** that's the
> **separate-deployment** option — but it fragments the app (`/search` is dual WC+EPL, shared
> header/footer would freeze, proxy seams). The A1 prerender-defer gets you ~99% of the cost
> win with none of that, so it's the chosen approach.

---

## Part B — World Cup rendering strategy (non-live)

Every WC page is already correct SSG; the work is to make **on-demand ISR functional** (so
post-matchday scrapes refresh the right pages) and close non-live coverage gaps. The live
match tier is deferred.

**B1 — Make `/api/revalidate` accept WC tags (the #1 unblock).** WC tags are dynamic
(`wc-match-57`, `wc-player-profile-{slug}`, `wc-group-a..l`, `wc-team-{slug}`) so hardcoding
~1,400 tags is brittle. Implement a **prefix allowlist**: accept a tag if it `=== 'wc'` or
`startsWith('wc-')`, in addition to the existing EPL/UCL set. Keep the Bearer-secret guard.
→ *Outcome:* the entire WC surface becomes revalidatable; standings/groups/bracket/team/
player pages refresh on demand.

**B2 — Fix the player tag-key split.** WC player data is split across `wc-player-{lensId}`
(extras) and `wc-player-profile-{slug}` (native profile); a per-player bust must hit both.
Add a coarse shared `wc-player` tag to **both** cached fns (keep the granular tags too) so
one bust covers a player. Document the taxonomy. → *Outcome:* no half-stale player pages.

**B3 — Define the WC revalidation contract (doc, for the post-kickoff pipeline).** Specify
exactly which tags the WC scrape/resolve pipeline POSTs after each event:
| Event | Tags to revalidate |
|---|---|
| Matchday results scraped | `wc-standings`, `wc-group-<letter>` (affected), `wc-match-<n>` (each finished) |
| Knockout result advances a slot | `wc-bracket`, the two `wc-match-<n>` |
| Squad/photo enrichment | `wc-team-<slug>`, `wc-player-profile-<slug>`, `wc-player` |
| Nuclear option | `wc` (busts entire WC surface) |
(The actual POST wiring is a small backend pipeline task; this round defines the contract +
the endpoint that accepts it.)

**B4 — Non-live coverage gaps (quick wins):**
- **Add WC routes to `app/sitemap.ts`** — hub, `/worldcup/teams`, `/worldcup/bracket`, all
  group/team/player/match slugs (reuse the cached slug-index fns). Currently missing.
- **Fixtures/schedule page — SKIP (decided).** Not building `/worldcup/fixtures`; the group
  pages already surface fixtures. (Spec gap accepted.)
- **Doc fix:** correct `frontend/CLAUDE.md` `/world-cup/*` → `/worldcup/*` to stop confusion.
- **WC OG images** (optional): add `/api/og` variants for WC player/team/match so shared
  links preview well (EPL already has `/api/og/player/[slug]`).

**B5 — Finished-match page body (post-match SSG) — scaffold now, wire when data lands.** The
match page body is a static "Available after kickoff" placeholder. The real finished-match
view (lineups, final score, shot map, pass map, heatmap) reuses the EPL viz components fed by
WC match data. **This is NOT the live layer** — it's post-full-time SSG. BUT it is
**data-blocked**: `wc_raw_whoscored_events_players` / `wc_raw_bsd_shots` are empty until WC
match scrapers run post-match. **Plan:** build the layout + empty states + data-fn wiring now
against the EPL viz contract; it lights up automatically as matches are scraped + the
`wc-match-<n>` tag is revalidated. **Decided: scaffold + empty states now; wire the full viz
when the first real match data lands.**

**B6 — Verify `revalidateTag(tag, "max")` signature** against this Next 16 build
(`node_modules/next/dist/docs/`), per `AGENTS.md` ("not the Next.js you know"). The audit
flagged the 2nd arg as non-standard. Quick confirm; adjust if the API differs.

**B — Outcome:** WC pages stay fast SSG but are now **properly refreshable on demand**; the
pipeline has a clear tag contract; sitemap/fixtures/doc gaps closed. Live match views remain
deferred to the separate WebSocket effort, with the finished-match SSG scaffolding ready.

---

## Part C — Execution order & outcomes

| # | Step | Type | Outcome |
|---|---|---|---|
| 1 | **A1 — defer PL prerender** (`generateStaticParams` → 1 stub on `/player`,`/team`,`/match`) | code | **~1,000 PL pages stop building every WC deploy** — the cost win |
| 2 | A3 + B1 + B2 — rewrite `/api/revalidate` (drop PL tags, add `wc`/`wc-*` prefix allow) | code | PL revalidation-immune; WC fully revalidatable; player tags unified |
| 3 | A2 — pause `ingest-trending-media` cron | DB | PL media frozen (on-demand renders stay identical) |
| 4 | A4 — pin `/compare` `generateStaticParams` pair | code | compare deterministic |
| 5 | B4 — sitemap WC routes + doc fix (fixtures page SKIPPED) | code | coverage/SEO gaps closed |
| 6 | B6 — confirm `revalidateTag` signature | check | revalidate calls correct for this Next build |
| 7 | A6 — one clean production deploy *(you run it)* | deploy | PL sealed as cold storage; WC deploys skip PL thereafter |
| 8 | B3 — document the WC pipeline revalidation contract | doc | post-kickoff refresh path defined |
| 9 | B5 — finished-match page scaffolding + empty states (defer full viz to first-match) | code | match archive ready to light up |
| — | Live layer (API routes, polling islands, relay, cacheLife short profile, Suspense split) | — | **DEFERRED** (separate WebSocket effort) |

## Part D — WC ISR model & the "run scraper once → revalidate everything" flow

**Mechanism (Cache Components + on-demand revalidation):**
1. Every WC page renders from a `'use cache'` fn tagged `cacheTag('wc', '<specific>')` +
   `cacheLife('max')`. `'max'` = the cached render never expires on its own (no timers).
2. A WC page serves the SAME cached HTML to everyone until a tag is busted.
3. Bust = `POST /api/revalidate {tags:[…]}` → `revalidateTag(tag)` → all entries with that
   tag go stale.
4. The **next visitor** to an affected page re-renders once from fresh DB data, re-filling
   the cache (under `'max'`); everyone after gets the new cached page. (= on-demand ISR.)

**Where ISR applies (what changes when matches play):**
| When | Tables refilled | Tags to bust |
|---|---|---|
| Group match finishes | `wc_group_standings`, `wc_matches` | `wc-standings`, `wc-group-<letter>`, `wc-match-<n>` |
| Match's players scraped (stats refill) | `wc_raw_*`, profiles | `wc-player-profile-<slug>`, `wc-player` |
| Knockout result advances a team | `wc_matches` slots | `wc-bracket`, the two `wc-match-<n>` |
Pre-kickoff nothing changes (standings all-zero) ⇒ nothing to revalidate.

**The run-once scraper flow (recommended):** every WC cache entry also carries the coarse
`wc` tag, so the scraper makes ONE call at the end of its run:
```
POST /api/revalidate
Authorization: Bearer <REVALIDATE_SECRET>
Body: { "tags": ["wc"] }
```
→ invalidates the entire WC surface; each page re-renders on next visit from fresh DB.
- *Optimization (optional):* post only changed tags (e.g. `["wc-standings","wc-group-a",
  "wc-match-37","wc-player"]`) to skip unaffected pages. Not needed for a matchday scraper.
- *Nuance:* pages regenerate lazily on next visit (first visitor pays one render). To warm
  eagerly, the scraper can ping key URLs after the bust — optional.
- **Prerequisite = B1.** Until `/api/revalidate` accepts `wc`/`wc-*`, the scraper's POST is a
  silent no-op. B1 is implemented first.

## Verification
- **PL freeze:** build/deploy twice with a deliberate (reverted) WC-only change between; diff
  a sample of PL pages (home, a player, a team, a match) → identical bytes. Confirm no new
  trending videos appear.
- **WC ISR:** `POST /api/revalidate` (Bearer secret) with `{"tags":["wc-standings",
  "wc-match-1","wc-player"]}` → response shows them in `revalidated[]`, not `skipped[]`.
  After a simulated standings row change + bust, the group/hub pages reflect it.
- **No regressions:** EPL/UCL tags still revalidate (UCL archive untouched); `team_analytics_cache`
  RLS note remains separate.

## Decisions (locked)
1. **PL freeze depth:** **"Freeze + bake-on-demand"** — defer PL prerender so WC deploys stop
   building the ~1,000 PL pages (A1), plus freeze the inputs so the lazily-rendered pages can
   never change (A2–A4). PL pages render once on first visit, then cache forever. Chosen over
   plain "freeze only" (which still rebuilds PL every deploy) and over separate-deployment
   (which fragments the app). Snapshot/separate-deploy remain future options if ever needed.
2. **B5 match page:** **scaffold + empty states now**, wire full viz when first match data lands.
3. **Fixtures page (B4):** **skip** — group pages already surface fixtures.
4. **WC data layer:** keep direct `.from().select()` reads (no RPC migration).

---

## Part E — Reverse swap: World Cup → Club Football (2026/27)

> Status: **Phase 1 + 2 shipped** on branch `vedant/club-football` (commits `69e01ab`,
> `cfcc248`). This is the documented reverse of Part A/the cold-storage swap — the WC ended,
> so `/` reverted to the Premier League hub and the WC hub was archived under `/worldcup`
> (mirrors `/ucl/2025-26`). **The 2026/27 season has NOT started yet: PL data is still frozen
> 25/26 and there is no live scrape pipeline.** So Phase 2 only *re-arms* the machinery; the
> actual go-live flips are deferred to kickoff (see the checklist below).

### Phase 1 — Structural swap-back (done)
- `/` renders the PL hub again (`home-content.tsx` moved back to `app/`); WC hub archived at
  `/worldcup` (new `app/worldcup/page.tsx` + archive banner).
- Root metadata + OG reframed to club football; the WC OG card moved to
  `app/worldcup/opengraph-image.tsx`, new crimson club OG at the root.
- Nav + ticker reframed ("World Cup" is now an archive link; leagues ticker is the default,
  WC ticker only under `/worldcup`).
- `/leagues/premier-league` → `/` permanent redirect (`next.config.ts`); sitemap + `/leagues`
  PL card updated.

### Phase 2 — Re-arm the PL data layer (done, but inert until data flows)
- **2.2 — `/api/revalidate` re-accepts the PL tags** (`player, match, standings, landing,
  team`) alongside `ucl` + `wc`/`wc-*`. The cold-storage "never bust PL" guard is removed.
- **2.1 — kept lazy on-demand ISR** (1-slug `generateStaticParams` on `/player`,`/team`,
  `/match`). Deliberate: never re-render the whole PL surface at deploy; new 26/27 slugs bake
  on first visit and refresh via their revalidate tag. **Not** reverted to full prebuild.
- **2.4 — kept the `/compare` `_pre/_season` stub** (on-demand by design; live top-2 seeding
  would drift the prebuilt page).
- **2.6 — freshness via tag revalidation** (`cacheLife('max')` + the tags above). No timed
  `cacheLife` profiles added.

### 📌 Season-kickoff checklist (do these when the 26/27 pipeline is live)
Deferred on purpose because the season hasn't started — **easy to forget, so they live here:**

| # | Step | Type | Why deferred |
|---|---|---|---|
| K1 | **Stand up the 26/27 scrape pipeline** — confirm `backend/scrapers` + `backend/resolver` ingest 2026/27 fixtures/events into `players`/`teams`/`matches` (was step **2.5**). | backend | No live season yet; hard prerequisite for everything else. |
| K2 | **Point the pipeline at `POST /api/revalidate`** with the PL tags (`player`/`match`/`standings`/`landing`/`team`) after each scrape. | backend | Endpoint already accepts them (2.2) — this is the wiring. |
| K3 | **Resume the trending-media cron** — `ingest-trending-media-daily` / `media_channels.is_active = true` (was step **2.3**). | Supabase/DB | Production change; no live football content yet, and resuming now would mutate the frozen archive pages. |
| K4 | *(Only if needed)* Revisit **full prebuild** (2.1) or **short `cacheLife` profiles** (2.6). | code | Lazy ISR + tag revalidation should suffice; change only if a concrete freshness/latency need appears. |

### Decisions (locked, Part E)
5. **Prebuild:** keep **lazy on-demand ISR** for `/player`,`/team`,`/match` (not full prebuild),
   even for the live season. New slugs appear via `dynamicParams`.
6. **Freshness:** **tag revalidation** (scraper POSTs the PL tags), not timed `cacheLife`.
7. **Kickoff flips (K1–K3) are deferred** until the 26/27 season/data pipeline exists.
