@AGENTS.md

# World Cup 2026 — Frontend

Flickstat's WC 2026 frontend. Backend data layer is complete & validated — see
`backend/wc/FRONTEND_HANDOFF.md` (display-focused) and the "World Cup 2026"
sections of `backend/CLAUDE.md`. Naming/slug/URL rules: `frontend/CONVENTIONS.md`.

## Cold-storage swap (the big structural change)

The EPL season is done, so **`/` is now the World Cup hub**, not the EPL homepage.
- Old EPL home content moved to `app/leagues/premier-league/` (still live EPL data,
  reachable via the Leagues link). The move was a `git mv` of `home-content.tsx`.
- When EPL/LaLiga return next season the plan is to restore `/` to EPL and archive
  the WC hub under `/worldcup` (mirrors how `/ucl/2025-26` is an archive today).
- Root metadata (`app/layout.tsx`) is reframed to World Cup 2026.
- **PL is now true cold storage (PR #64):** EPL `player`/`team`/`match`
  `generateStaticParams` prebuild ONE stub each, so WC redeploys no longer build the
  ~1,000 PL pages — they bake on first visit and cache forever (`cacheLife("max")`). EPL
  revalidate tags were removed from `/api/revalidate` and the trending-media cron paused,
  so PL data can't change. Full design: `frontend/RENDERING_STRATEGY_PLAN.md`.

## Area structure

The **hub is at `/`** (root). All WC **sub-pages live under `/worldcup/*`**:
- `app/page.tsx` → `app/wc-hub-content.tsx` — the hub (hero + 12 groups + bracket teaser)
- `app/worldcup/group/[id]/` — group detail (id = lowercase group letter `a`–`l`)
- `app/worldcup/bracket/` — full knockout bracket
- later (Vedant): `app/worldcup/team/[slug]/`, `app/worldcup/player/[slug]/`,
  match pages, legends showcase

Components in `components/worldcup/`. Queries in `lib/queries/wc/`. Types in
`types/wc.ts`. Constants/palette in `lib/constants/wc.ts`. WC is fully isolated
from EPL/UCL (separate `wc_` tables, components, queries).

## Data layer

Prototype phase reads the `wc_` tables **directly via the anon key** (every wc_
table is anon-read RLS) with supabase-js `.from().select()`, joined in JS. Wrapped
in the house cache pattern: an inner `"use cache"` fn that **throws on error** +
`cacheLife("max")` + `cacheTag("wc", "...")`, behind `safeFallback(...)` (see
`lib/queries/safe-cache.ts` for why — cached `null` poisons forever otherwise).
Per the handoff, **fold these into `get_wc_*` RPCs once pages are finalised**
(build the API to fit the UI). Existing reads: `getWcGroupsWithStandings`,
`getWcBracketPreview`.

FK constraints exist on the join paths, but data is tiny (12 groups / 48 teams /
48 standings) so plain parallel selects + JS join is preferred over PostgREST embeds.

## Theme & design language

**Seamless, not a separate canvas.** The WC area uses the SAME warm base bg
(`#1A1819`) as the global header/footer — an earlier cool-blue box created a visible
seam and was removed. The WC "spark" is:
- a subtle FIFA **blue + gold radial glow** behind the hero (in `wc-shell.tsx`),
- a **gold** "2026" accent in the title, gold-accented Final card,
- **nation colours** (`wc_teams.colour_primary`, nullable for ~16 nations) used as
  row accents / hero host names.

Follow the **EPL design craft** (it's where the real effort went — take inspiration
from `components/home/*`, not `components/ucl/*`): ultra-subtle white-alpha cards
(`bg-white/[0.018]`, `border-white/[0.04]`), mono data labels, colour used as
low-opacity gradient washes (`${colour}0c`).

**Hard rules:**
- **No tiny text.** EPL had sub-12px text that's hard to read. Keep data/content
  ≥12px. The one exception is the `text-eyebrow` preset (Geist Mono 10px/14px,
  600, uppercase, 0.12em tracking — `app/globals.css`), for section, competition
  and metric labels: weight, caps and tracking keep it legible at that size, so
  it may carry meaning. Use the preset rather than hand-rolling a 10–11px label.
- **Dark nation colours must be lifted for legibility** on the dark bg. Use
  `lightenIfVisible()` from `lib/utils/match-colors.ts` (preserves hue; e.g. USA
  navy `#1F2742` → legible navy). Czechia/Haiti etc. have null colour → neutral
  fallback (`WC_THEME.neutralAccent`).
- **Graceful degradation:** NULLs are genuine (no photo / colour / exact DOB / form).

## League hub switcher (`/` and `/leagues/[competition]`)

One control picks the league for the whole hub. Don't add per-section league
filters back; there used to be six, and they were the problem. Full design and
history: **`HUB_LEAGUE_SWITCHER_PLAN.md`**.

- **The state lives at the ROOT** (`lib/home/hub-chrome.tsx`, mounted in
  `app/layout.tsx`), not in the page. `cacheComponents` is on, so Next 16
  *hides* pages in `<Activity>` instead of unmounting them, and each league is
  its own route, so state held in the page goes stale per league instance.
- **The route is still the source of truth.** Each hub page registers its league
  with the root via `<HubRoute>` (`lib/home/hub-route.tsx`) from a layout
  effect. `/` can't be read from the URL because it renders the user's
  favourite. Components inside a hub page read `useHubScope()`: `league` is the
  optimistic selection (use it for theme/chrome), `routeLeague` is the league of
  the data on screen (use it for anything that labels numbers, like
  `LeagueBadge`).
- **Every switch goes through `setLeague`**, which owns the race guards. League
  options are real `<Link>`s whose `onNavigate` calls `e.preventDefault()` then
  `setLeague`, so they keep hrefs for new tabs and crawlers. Never let a Link
  navigate between leagues on its own.
- **The surfaces:** desktop has `LeagueSwitcher` under the navbar, which docks
  into `HeaderLeagueChip` via shared Motion `layoutId`s. Phones have
  `MobileLeaguePill` (Safari-style hide/show). Both breakpoints get
  `HeaderLeagueAccent`, a 2px league line under the header, and a
  `LeagueBadge` in every section header. The chip and pill pass
  `{ keepPosition: true }`, which restores the reader to the same
  `data-hub-section` on the new league's page.
- **DOM queries about "the page" go through the registered `rootEl`, never
  `document`.** Hidden Activity instances stay in the DOM with identical markup.
- **League-switch loader** (`components/layout/league-switch-loader.tsx`):
  the Lottie animation `public/league-switch-loader.json`, played with
  `@lottiefiles/dotlottie-react`, on `bg-graphite/80` with a 3px backdrop
  blur. It shows while `isSwitching` on a hub route, for at least 600ms. The
  player's ~1.2MB WASM comes from the jsDelivr CDN, so the player is preloaded
  (paused and invisible) once the hub is idle rather than mounted on demand. It sits
  below the header on desktop and covers everything except the pill on phones
  (`data-hub-loader="on"` on `<html>` lifts the pill). It locks scroll with
  `overflow: hidden` on `<html>`, which still lets the keep-position restore
  scroll programmatically. Don't swap it for a `position: fixed` body lock;
  that breaks the restore. `graphite` (#434343) is a theme token in
  `globals.css`.
- New hub section? Wrap its boundary in `<HubSection id="...">` in
  `home-content.tsx`, with the same id on every league's page.

## Bot protection (there is a firewall in front of this app)

`www.flickstat.com` sits behind Vercel Bot Protection set to **Challenge**, plus a
custom bypass rule for `/api/revalidate`. None of that config lives in this repo,
so nothing you read here will hint at it -- see **`docs/BOT_PROTECTION.md`**.

**The Supabase key is server-only (October 2026).** No `"use client"` file may build a
Supabase client (the build fails if one tries); browsers read through `/api/*` routes and
server actions. The anon role can no longer read the raw and bulk tables, so a page that
goes empty after a migration is usually a missing grant. See `docs/BOT_PROTECTION.md` §9.

The three that will waste your time if you don't know:
- **`curl` against production returns 429 / "Vercel Security Check". That is correct**,
  not an outage -- non-browser clients are challenged, and spoofing a User-Agent
  does not help (the check is on the TLS fingerprint). Test in a real browser.
- **A new API route called by a script will be blocked.** The bypass is scoped to
  `/api/revalidate` + an `Authorization` header. Add a sibling rule for anything new.
- **After any bot-rule change, confirm social preview cards still render.** Social is
  41% of referred traffic and this fails silently.

## Rendering strategy

Mixed SSR/ISR per page, because live match events are coming. **Pre-tournament
everything is static** (`cacheLife("max")` + `cacheTag("wc", ...)`; standings are
all-zero, correct). **Post-kickoff (~Jun 11):** the live ingestor calls a revalidate
webhook → `revalidateTag("wc-...")`; live match views split a cached shell from an
uncached/streamed live region under `<Suspense>`. The per-match maps (shot/pass/heat/
defensive) reuse the EPL viz components once data lands — design empty states now.

On-demand ISR is now wired (PR #64): `/api/revalidate` accepts the coarse `wc` tag + any
`wc-*` granular tag, so the post-kickoff scrape pipeline refreshes WC pages with one
`POST {tags:["wc"]}`. Both player cache fns also share a `wc-player` umbrella tag. Tag
contract + the post-kickoff match-page wiring map: `backend/wc/REVALIDATION_CONTRACT.md`.

## Ownership split

- **Azeem:** hub homepage ✅, full bracket page, group pages.
- **Vedant:** nation/team pages + player pages (incl. the 48 ornate legend profiles
  with trophy cabinets). **Do not start nations/players — that's Vedant's.**

## Status

Azeem's scope is **done** (branch `azeem/wc-frontend-homepage`):
- ✅ Hub homepage (`/`): hero + live countdown, 12 group cards, bracket teaser.
  EPL moved to `/leagues/premier-league`.
- ✅ Group pages (`/worldcup/group/[id]`): full standings + 6 fixtures (local-tz
  kickoff), teams clickable, fixture rows open the match page.
- ✅ Full bracket (`/worldcup/bracket`): two-sided drag-to-pan tree on desktop,
  round-by-round columns on mobile, third-place section.

Nation/team pages (`/worldcup/team/[slug]`, slug = `wc_teams.normalized_name`,
spaces→hyphens; helper `wcTeamHref`) and player pages (`/worldcup/player/[slug]`,
incl. the 48 legend profiles) are **built** (Vedant, PRs #60/#61). The match page
(`/worldcup/match/[match_no]`) is a static "Available after kickoff" scaffold; the
finished-match viz + live match views are post-kickoff work.

Open follow-ups (not blockers): ~~add WC routes to `app/sitemap.ts`~~ ✅ done; fold the
direct anon table reads into `get_wc_*` RPCs now that pages are finalised;
post-kickoff — Matchday Heroes hero + live match views. The `/api/revalidate` endpoint
now accepts `wc` + `wc-*` tags, so the post-kickoff scrape pipeline can refresh WC pages.
PL is now cold storage — see `frontend/RENDERING_STRATEGY_PLAN.md`.

Gotchas: team slug source is `wc_teams.normalized_name` (already exists); group
matches carry team ids, knockouts carry slot labels until groups resolve; legend-
only tables (`wc_player_history`, `wc_player_honours`) have rows for 48 players only.

**Extra-time / penalty win detection (learned July 2026 — see backend/CLAUDE.md for the full
story):** a level `home_score`/`away_score` on a knockout match can mean a genuine draw (group
stage only) OR an ET/penalty-decided knockout that hasn't had its extra data checked yet. Always
check `extra_time_score` first, then `penalty_shootout`, before concluding "no winner" — never
just one or neither. This bit three places independently (`wc-fixtures-strip.tsx`'s W-badge,
`wc-match-header.tsx`'s minute formatting used a match-level flag instead of each event's own
`phase`, and the backend bracket resolver) before being caught. `main` also has branch
protection now (must be up to date + CI passing to merge) — rebase onto latest `main` right
before opening a PR, especially for `wc-match-header.tsx` / `wc-fixtures-strip.tsx`, which have
had multiple people editing them in the same week.
