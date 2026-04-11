# Lens Data Platform — Complete Project Brief

> Everything Claude knows about this project as of 2026-04-01.
> Use this as a reference before starting any new feature or discussion.

---

## 1. What Is Lens

A **football data analytics web app** targeting mobile users in Europe (primary), South America and global. Aggregates data from 4 providers — Transfermarkt, WhoScored, Understat, TheSportsDB — into a single canonical database, and presents it as clean visualisations and stats cards.

**Tagline:** "Football, finally explained."
**Domain:** lens.football (not deployed yet — localhost only)
**Current Status:** Phase 1 complete on localhost. Arnav wants to rework the player profile page before moving to Phase 2.

---

## 2. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16.2.1, App Router, TypeScript |
| Styling | Tailwind CSS v4 (CSS-based config, no tailwind.config.ts) |
| Database | Supabase Postgres (Frankfurt, eu-central-1) |
| Storage | Supabase Storage (player photos, team badges) |
| OG Images | @vercel/og (Satori) |
| Backend scripts | Python 3.12, Playwright (async), seleniumbase, supabase-py |
| Hosting | Vercel (not deployed yet — user said localhost only for now) |

**Working directories:**
- Frontend: `C:\Users\arnav\Downloads\lens-data-platform_1\lens-data-platform\frontend`
- Backend: `C:\Users\arnav\Downloads\lens-data-platform_1\lens-data-platform\backend`

**Supabase:**
- Project: `Lens_EU`
- URL: `https://oesmqklbdslpxfhsuwcv.supabase.co`
- Region: Frankfurt (eu-central-1)

---

## 3. Design Tokens

```css
/* Background */
--color-bg-primary:   #202020  /* page background */
--color-bg-card:      #242122  /* card surface */
--color-bg-elevated:  #2e2b2c  /* hover/active states */
--color-bg-pitch:     #1a472a  /* football pitch green */

/* Accent */
--color-accent:       #00E5FF  /* primary accent — electric cyan */

/* Text */
--color-text-primary:   #FFFFFF
--color-text-secondary: #A0A0B8
--color-text-muted:     #606078

/* Shot results */
--color-shot-goal:     #00E5FF  /* cyan (same as accent) */
--color-shot-saved:    #4A90D9  /* blue */
--color-shot-missed:   #606078  /* grey */
--color-shot-blocked:  #E8A838  /* amber */
--color-shot-post:     #D4637A  /* pink */

/* Match results */
--color-win:   #4CAF50
--color-draw:  #FFC107
--color-loss:  #F44336
```

**Border radius:** card = 12px, badge = 8px, pill = 999px
**Font:** system font stack (no web font download)

---

## 4. Database — 17 Tables

### Raw Layer (10 tables — untouched provider data)

| Table | Rows | Contents |
|---|---|---|
| `raw_transfermarkt_players` | 527 | Name, DOB, position, market value, nationality, club_id_tm |
| `raw_transfermarkt_teams` | 20 | TM team names, league, country |
| `raw_whoscored_player_profiles` | 521 | Season stats, rating, positions, DOB, height, nationality, `season_stats_ws` (JSONB array) |
| `raw_whoscored_matches` | 380 | Match metadata from WS |
| `raw_whoscored_events_players` | 471,884 | Per-event data: x, y, end_x, end_y, event_type, minute, player_id_ws, match_id_ws |
| `raw_understat_player_profiles` | 521 | Goals, assists, xG, xA, npxG, xGChain, xGBuildup, key_passes, cards |
| `raw_understat_matches` | 309 | Match scores from Understat |
| `raw_understat_shots_players` | 7,670+ | Per-shot: x, y, xg, result, situation, shot_type, minute, player_id_us, match_id_us |
| `raw_thesportsdb_teams` | 20 | TSDB team data — badge_url, logo_url, colours |
| `raw_thesportsdb_players` | 559 | TSDB player data — photo/cutout URLs, DOB |

### Canonical Layer (7 tables — resolved entities)

| Table | Rows | Contents |
|---|---|---|
| `players` | 590 | Canonical player — lens_player_id (UUID), name, normalized_name, position, date_of_birth, photo_url, **current_team_id** (FK → teams) |
| `player_external_ids` | 2,128 | Maps lens_player_id → provider + external_id (one row per provider per player) |
| `player_aliases` | 87 | Alternative name spellings (e.g. "Gabriel Teodoro Martinelli Silva" → Gabriel Martinelli) |
| `teams` | 20 | Canonical team — name, normalized_name, badge_url, logo_url, colour_primary, colour_secondary |
| `team_external_ids` | 61 | Maps lens_team_id → provider + provider_name |
| `matches` | 380 | Canonical match — home_team, away_team, date, home_score, away_score |
| `match_external_ids` | 686 | Maps lens_match_id → WS and US match IDs |

### Supabase RPC Functions (4)

| Function | Returns |
|---|---|
| `get_top_scorers(lim)` | Top players by goals — joins canonical → understat → whoscored → team via `current_team_id` |
| `get_top_creators(lim)` | Top players by xA — same join, ordered by `xa_us DESC` |
| `get_player_by_slug(slug)` | Full profile from all 3 providers + team — used by player page |
| `search_players(query, lim)` | ILIKE on name/normalized_name, ranked by WS rating |

### Key Architecture Notes

- **`current_team_id`** — UUID FK on `players` to `teams`. Populated by WS `team_name_ws`, then overridden for mid-season transfers (e.g. Semenyo, Eze) using most-recent shot appearance to determine correct team.
- **No client-side Supabase calls** — all queries run in server components at build/ISR time.
- **`season_stats_ws`** — was double-escaped JSON, now fixed to proper JSONB array. Access as `season_stats_ws->0->>'rating'` directly.
- **Star schema** pattern: `canonical table → player_external_ids → raw tables`. Frontend never reads raw tables directly for player identity.
- **Understat `team_name_us`** for transferred players is comma-separated and **alphabetical, not chronological** — do not use "last team in list" logic.

---

## 5. Backend Scripts (All Complete)

| Script | File | What It Does |
|---|---|---|
| Script 1 | `scrapers/transfermarkt.py` | Playwright — scrapes 527 EPL players + 20 teams from TM |
| Script 2a | `scrapers/whoscored_profiles.py` | SeleniumBase UC — scrapes 521 player profiles |
| Script 2b | `scrapers/whoscored_events.py` | soccerdata library — 380 matches, 471K events |
| Script 3 | `scrapers/understat.py` | Async Playwright — profiles + matches + shots (3 tables) |
| Script 4 | `resolver/resolver_players.py` | 3-phase player resolver (TM master → WS match → US match) |
| Script 4b | `resolver/team_resolver.py` | Dynamic team resolver (no hardcoding) |
| Script 4c | `resolver/match_resolver.py` | Match resolver — WS as master, US cross-linked by date + team |
| Script 5 | `enrichment/thesportsdb.py` | TheSportsDB — team badges/colours + 529 player cutout photos |

**Daily update scripts (fast, no full rescrape):**
- `scrapers/whoscored_stats_update.py` — scrapes WS league stats page (~2 min instead of 70 min)
- `scrapers/understat_stats_update.py` — Understat JSON endpoint (~10 sec)
- `scripts/run_pipeline.py --daily` — runs all 5 daily steps with per-source cutoff dates

**Run command:**
```powershell
cd C:\Users\arnav\Downloads\lens-data-platform_1\lens-data-platform\backend
venv\Scripts\Activate.ps1
$env:DEBUG=""; python -m scripts.run_pipeline --daily
```

---

## 6. Frontend Phase 1 — Current State

### Routes

| Route | Rendering | Revalidate |
|---|---|---|
| `/` | ISR | 6 hours |
| `/player/[slug]` | ISR | 1 hour |
| `/search?q=` | Dynamic SSR | Live |
| `/api/og/player/[slug]` | Edge function | Cached |

### File Structure

```
frontend/
├── app/
│   ├── layout.tsx                  # Root layout: dark theme, header, bottom nav
│   ├── page.tsx                    # Landing page — hero + feed
│   ├── not-found.tsx               # Custom 404
│   ├── player/[slug]/
│   │   ├── page.tsx                # Player profile page
│   │   └── loading.tsx             # Skeleton while loading
│   ├── search/
│   │   ├── page.tsx                # Search results
│   │   └── loading.tsx
│   └── api/og/player/[slug]/
│       └── route.tsx               # OG image generation
│
├── components/
│   ├── layout/
│   │   ├── header.tsx              # Thin top bar: Lens logo + search icon
│   │   └── bottom-nav.tsx          # 4 tabs: Home(active), Search(active), Matches, Stats
│   ├── cards/                      # Landing page feed cards
│   │   ├── feed-renderer.tsx       # Maps feed array → card components (staggered animation)
│   │   ├── stat-spark.tsx          # Big number + context (e.g. "22 Goals — Haaland")
│   │   ├── mini-shot-map.tsx       # SVG half-pitch with xG bubbles
│   │   ├── match-result.tsx        # Score + team badges
│   │   ├── head-to-head.tsx        # Two players compared side by side
│   │   └── did-you-know.tsx        # Fact card with cyan left border
│   ├── player/                     # Player profile components
│   │   ├── player-header.tsx       # Photo + gradient + rating + market value + int'l
│   │   ├── season-stats-table.tsx  # Apps/G/A/Rating per competition from season_stats_ws
│   │   ├── key-stats-strip.tsx     # Horizontal scroll: Goals, Assists, npxG, xA, xGChain, xGBuildup, Key Passes
│   │   ├── shot-map-full.tsx       # Full SVG shot map with legend + summary
│   │   └── advanced-stats.tsx      # Derived stats list: G/90, A/90, xG/shot, accuracy, conversion, xG diff, mins/goal
│   └── search/
│       ├── search-input.tsx        # Client component, debounced 300ms, pushes ?q= to URL
│       └── player-search-card.tsx  # Photo + name + team + position + rating
│
├── lib/
│   ├── supabase/client.ts          # Server-side Supabase client
│   ├── queries/
│   │   ├── landing.ts              # getTopScorers, getTopCreators, getShotsForPlayers, getRecentMatches, getAllTeams
│   │   ├── player.ts               # getPlayerBySlug, getPlayerShots
│   │   └── search.ts               # searchPlayers
│   ├── feed/builder.ts             # buildFeed() — interleaving logic + generateFacts()
│   ├── constants/colors.ts         # Design token constants
│   └── utils/
│       ├── stats.ts                # calculateDerivedStats, formatMarketValue, formatStat
│       └── utils.ts                # slugify, deslugify
│
└── types/
    ├── player.ts                   # Player, PlayerWithStats, PlayerProfile, SeasonStatWs, DerivedPlayerStats
    ├── feed.ts                     # FeedCard union type, Shot
    ├── match.ts                    # Match
    └── team.ts                     # Team
```

### Player Profile Page — Current Components

#### PlayerHeader (`player-header.tsx`)
- Gradient background: `linear-gradient(135deg, {colour_primary}40, bg-card)`
- Photo (80×80 circle) + badge overlay (bottom-right of photo)
- Name (xl bold), team + position (sm), nationality + age + height (xs muted)
- Pills strip: WS Rating | Market Value | International team

#### SeasonStatsTable (`season-stats-table.tsx`)
- Reads from `season_stats_ws` (JSONB array)
- Columns: Competition | Apps | G | A | Rating
- Rating coloured: ≥7.5 = cyan accent, ≥7.0 = white, <7.0 = muted

#### KeyStatsStrip (`key-stats-strip.tsx`)
- Horizontal scrollable pill row
- Stats shown: Goals (cyan), Assists, npxG, xA, xG Chain, xG Buildup, Key Passes
- Only shows stats that have data (filters out nulls)

#### ShotMapFull (`shot-map-full.tsx`)
- SVG, viewBox 360×240
- Pitch: outline, 6-yard box, 18-yard box, penalty spot, goal
- Shots: circle sized by xG (min 3, max 12 radius = xg × 25)
- Goals = filled cyan, others = transparent with coloured stroke
- Legend: Goal | Saved | Missed | Blocked
- Summary line: `{n} shots · {n} on target · {xG} xG · {goals} goals`

#### AdvancedStats (`advanced-stats.tsx`)
- List of label/value rows in bg-card container
- Stats: Goals/90, Assists/90, xG/shot, Shot accuracy %, Conversion rate %, xG difference (+/-), Mins/goal
- xG difference highlighted cyan if positive
- Only shows rows with actual data

### Landing Page Feed — Card Types

| Type | Component | Data Source |
|---|---|---|
| `stat-spark` | `stat-spark.tsx` | Top scorer/creator from `get_top_scorers` |
| `shot-map` | `mini-shot-map.tsx` | Shots from `raw_understat_shots_players` |
| `h2h` | `head-to-head.tsx` | Top 2 scorers compared |
| `did-you-know` | `did-you-know.tsx` | Generated facts (xG overperformance, top xA) |
| `match-result` | `match-result.tsx` | Recent matches from `matches` table |

Feed rules: never two same card types in a row. Total 20-30 cards.

---

## 7. What Data Is Available Per Player (for new features)

### From `raw_understat_shots_players`
- `x, y` — shot coordinates (0.0–1.0 normalized)
- `xg` — expected goals value for this shot
- `result` — Goal | SavedShot | MissedShots | BlockedShot | ShotOnPost
- `situation` — OpenPlay | SetPiece | DirectFreekick | Penalty | FromCorner
- `shot_type` — LeftFoot | RightFoot | Head | OtherBodyPart
- `minute` — match minute
- `match_id_us` — links to match

### From `raw_whoscored_events_players`
- `x, y, end_x, end_y` — event start/end coordinates (0–100)
- `event_type` — Pass, BallTouch, BallRecovery, TakeOn, Aerial, Tackle, Shot, etc.
- `minute, second, period`
- `outcome` — Successful | Unsuccessful
- `is_goal, is_key_pass, is_progressive, is_shot_assist`
- `card_type`
- `player_id_ws, team_name_ws, match_id_ws`

### From `raw_understat_player_profiles` (season totals)
- `goals_us, assists_us, games_us, minutes_us`
- `npxg_us` — non-penalty xG
- `xa_us` — expected assists
- `xg_chain_us` — xG from all possessions player was involved in
- `xg_buildup_us` — xG buildup (excluding shots/key passes)
- `key_passes_us`
- `npg_us` — non-penalty goals
- `yellow_cards_us, red_cards_us`

### From `raw_whoscored_player_profiles`
- `overall_rating_ws` — WhoScored rating (float, e.g. 7.54)
- `season_stats_ws` — JSONB array of per-competition stats: tournament, apps, goals, assists, yc, rc, rating
- `positions_ws` — player positions (e.g. "AM(RC), FW")
- `height_ws, age_ws, dob_ws, nationality_ws`
- `strengths_ws, weaknesses_ws, style_of_play_ws` (arrays — often null)

### From `raw_transfermarkt_players`
- `market_value_tm` — e.g. "€200.00m"
- `current_international_tm` — national team
- `citizenship_tm`
- `date_of_birth_tm`

### From `players` (canonical)
- `photo_url` — Supabase Storage URL to cutout PNG (529/590 players have this)
- `current_team_id` — FK to teams (always correct, handles transfers)

### From `teams`
- `badge_url, logo_url` — Supabase Storage URLs
- `colour_primary, colour_secondary` — hex codes for theming

---

## 8. Football Stats Glossary (Key Terms for UI)

Full glossary at: `C:\Users\arnav\Downloads\football_stats_glossary.md`

**What each stat MEANS for UI display:**

| Stat | Display note |
|---|---|
| `xG` | Expected Goals — quality of chances, not luck. Show alongside goals for context. |
| `npxG` | Non-penalty xG — best measure of a striker's finishing quality |
| `xA` | Expected Assists — quality of chances created. Show alongside assists. |
| `xG difference` | goals − npxG. Positive = clinical finisher, negative = wasteful |
| `xG Chain` | Player's xG involvement across all team possessions. High = central to attack. |
| `xG Buildup` | Like xG Chain but excludes shots and key passes — shows off-ball contribution |
| `Key Passes` | Passes directly leading to a shot |
| `Conversion rate` | goals / total shots. Elite = 20%+. |
| `Shot accuracy` | shots on target / total shots. Context: 50%+ is solid. |
| `Goals/90` | Goals per 90 minutes — accounts for playing time |
| `xG/shot` | Average xG per attempt — shows if player takes high-quality shots |
| `Mins/goal` | Lower = more clinical. Haaland ~111, elite strikers <120 |

---

## 9. Phase Map (What's Planned)

| Phase | Status | Scope |
|---|---|---|
| **Phase 1** | ✅ Built, needs redesign | Landing page feed + Player profile + Search + OG images |
| **Phase 2** | Not started | Pass maps, radar charts, heatmaps, xG over time (D3 visualisations) |
| **Phase 3** | Not started | Match pages, team pages, league table with xG columns |
| **Phase 4** | Not started | Share cards, viral mechanics, PWA install prompt |
| **Phase 5** | Not started | Player comparison, GK-specific pages, similar players, pass network |
| **Phase 6** | Not started | User accounts, community feed, watchlist |

**Vercel deployment:** deferred — not until Arnav explicitly asks.

---

## 10. How Arnav Wants to Work

- **Confirm before coding** — lay out the plan, wait for explicit "go"
- **Step by step, verify each task** — one logical chunk at a time, summarise what was built, ask before moving on
- **DB changes need explanation first** — never run DDL without explaining what and why
- **FRONTEND_PLAN.md and PHASE1_SYSTEM_DESIGN.md are master documents** — refer to them for all frontend decisions
- **Skills** — use proactively when relevant; Arnav has confirmed this
- **Suppress Playwright debug noise** — always use `$env:DEBUG="";` prefix in PowerShell commands
- **No Vercel deployment until explicitly asked**

---

## 11. Known Issues / Edge Cases Solved

| Issue | Solution |
|---|---|
| Mid-season transfers (Semenyo, Eze) | `current_team_id` populated via most recent shot → match → side (h/a) detection |
| Understat `team_name_us` is alphabetical not chronological | Never use "last team" logic — use shot-based detection |
| WS team names "Man City", "Man Utd" don't match canonical | Added aliases to `team_external_ids` |
| TSDB returns wrong DOB for some players (Ryan Christie pattern) | 7-pass matching pipeline: exact DOB → fuzzy DOB (±45 days) → day/month swap |
| TSDB `_Retired-Soccer` entries have correct DOB but no cutout | Cross-reference active twin and take metadata from active entry |
| TSDB search can't handle `O'` prefix (O'Reilly, O'Brien) | Strip particle and search without it as fallback |
| `season_stats_ws` was double-escaped JSON string | Fixed in DB with SQL UPDATE — now proper JSONB array |
| WS full_name_ws vs name_ws mismatch in resolver | Resolver uses `name_ws` first, stores `full_name_ws` as alias |
| Duplicate canonical players after WS resolver | `cleanup_ws_dupes.py` merged 21 WS-only duplicates using DOB + token subset |

---

## 12. Data Counts Summary

| Entity | Count |
|---|---|
| Canonical players | 590 |
| External ID mappings | 2,128 |
| Player aliases | 87 |
| Players with photos | 529 (89%) |
| Players matched to TSDB | 559 (95%) |
| Canonical teams | 20 |
| Team external ID maps | 61 |
| Canonical matches | 380 |
| Match external ID maps | 686 |
| WS events | 471,884 |
| Understat shots | 7,670+ |
| DB size | ~103 MB |
