# Phase 1 — System Design Document

> **Scope:** Landing page + Player page + Search + Bottom nav
> **Goal:** A browsable product someone can open, explore, and share — in 2 weeks.

---

## 1. Page Map

```
URL                          Page              Data Source              Rendering
/                            Landing (Feed)    Supabase (ISR, 6h)      Static + revalidate
/player/[slug]               Player Profile    Supabase (ISR, 1h)      Static + revalidate
/search?q=salah              Search Results    Supabase (live)          Server component
```

**Only 3 routes in Phase 1.** Everything else shows a "Coming Soon" state.

### URL Strategy

Player URLs use normalized name as slug for SEO:
```
/player/erling-haaland        (not /player/658d5154-42b2-4a75-ae90...)
/player/joao-pedro
/player/bukayo-saka
```

The slug is derived from `players.normalized_name` with spaces replaced by hyphens.
We store a `slug` → `lens_player_id` mapping at build time.

---

## 2. Architecture (Phase 1 Only)

```
                    User (mobile browser)
                           |
                           v
                 ┌─────────────────────┐
                 │    Cloudflare CDN   │
                 │  (static assets,    │
                 │   images, fonts)    │
                 └──────────┬──────────┘
                            |
                            v
                 ┌─────────────────────┐
                 │   Vercel Edge CDN   │
                 │   (Frankfurt region) │
                 │                     │
                 │  Next.js App Router │
                 │  - ISR pages        │
                 │  - Server Components│
                 │  - OG Image API     │
                 └──────────┬──────────┘
                            |
                            | (only during ISR rebuild,
                            |  NOT on every user visit)
                            v
                 ┌─────────────────────┐
                 │  Supabase Postgres  │
                 │  Frankfurt          │
                 │  (eu-central-1)     │
                 └─────────────────────┘
```

**No FastAPI. No Redis. No backend service.**

Phase 1 is just Next.js talking directly to Supabase during static page generation. Users never hit Supabase — they get pre-built HTML from Vercel's CDN.

### Why This Is Enough

| Concern | Answer |
|---|---|
| "But what about 500 users at once?" | They all get the same static HTML. Supabase sees 0 queries. |
| "What about fresh data?" | ISR rebuilds pages every 1-6 hours. You run the pipeline once/day. |
| "What about search?" | One live Supabase query per search. 30 free connections is plenty. |
| "When do we add FastAPI?" | Phase 3, when we need computed stats, aggregations, and Redis caching. |

---

## 3. Data Flow Per Page

### 3.1 Landing Page ( `/` )

The landing page feed is built from **5 queries** that run once during ISR (not per visitor).

#### Query 1: Top Scorers (for Stat Spark + Head to Head cards)
```sql
SELECT
  p.lens_player_id,
  p.name,
  p.normalized_name,
  p.position,
  p.cutout_url,
  p.photo_url,
  ws.overall_rating_ws,
  ws.team_name_ws,
  us.goals_us,
  us.assists_us,
  us.games_us,
  us.minutes_us,
  us.npxg_us,
  us.xa_us,
  us.npg_us,
  us.xg_chain_us,
  tm.market_value_tm,
  t.badge_url,
  t.colour_primary
FROM players p
  JOIN player_external_ids pei_us ON pei_us.lens_player_id = p.lens_player_id
    AND pei_us.provider = 'understat'
  JOIN raw_understat_player_profiles us ON us.player_id_us = pei_us.external_id
  LEFT JOIN player_external_ids pei_ws ON pei_ws.lens_player_id = p.lens_player_id
    AND pei_ws.provider = 'whoscored'
  LEFT JOIN raw_whoscored_player_profiles ws ON ws.player_id_ws = pei_ws.external_id
  LEFT JOIN player_external_ids pei_tm ON pei_tm.lens_player_id = p.lens_player_id
    AND pei_tm.provider = 'transfermarkt'
  LEFT JOIN raw_transfermarkt_players tm ON tm.player_id_tm = pei_tm.external_id
  LEFT JOIN teams t ON LOWER(t.name) LIKE '%' || LOWER(SPLIT_PART(ws.team_name_ws, ' ', 1)) || '%'
WHERE us.goals_us IS NOT NULL AND us.goals_us > 0
ORDER BY us.goals_us DESC
LIMIT 20;
```

Returns: Top 20 scorers with full context. Used for:
- Stat Spark cards (top scorer, top assister, top rated)
- Head to Head cards (compare #1 vs #2 scorer)
- Top Players horizontal strip
- "Did You Know" stat generation

#### Query 2: Shot Map Data (for Mini Shot Map cards)
```sql
SELECT
  s.x, s.y, s.xg, s.result, s.situation, s.shot_type, s.minute,
  s.player_id_us
FROM raw_understat_shots_players s
WHERE s.player_id_us = ANY($1)  -- pass top 5 player IDs
ORDER BY s.player_id_us, s.xg DESC;
```

**Data shape:** x and y are 0.0 - 1.0 (Understat normalized coordinates).
- x=0.0 is own goal line, x=1.0 is opponent goal line
- y=0.0 is bottom touchline, y=1.0 is top touchline
- For shot maps, we only show the attacking half (x > 0.5)

Returns: All shots for top 5 scorers. Used for Mini Shot Map cards.

#### Query 3: Recent Matches (for Match Result cards)
```sql
SELECT
  m.lens_match_id,
  m.match_date,
  m.home_team,
  m.away_team,
  m.home_score,
  m.away_score
FROM matches m
WHERE m.home_score IS NOT NULL
ORDER BY m.match_date DESC
LIMIT 20;
```

Returns: Last 20 played matches with scores.

#### Query 4: Heatmap Events (for Mini Heatmap cards)
```sql
SELECT e.x, e.y
FROM raw_whoscored_events_players e
WHERE e.player_id_ws = $1
  AND e.event_type IN ('Pass','BallTouch','BallRecovery','TakeOn','Aerial','Tackle');
```

**Data shape:** x is 0-100 (percentage across pitch length), y is 0-100 (percentage across pitch width).

Run for 2-3 featured players only (heatmap data is large).

#### Query 5: Team Info (for badge + colours on all cards)
```sql
SELECT name, normalized_name, badge_url, colour_primary, colour_secondary
FROM teams;
```

Returns: All 20 teams. Cached and used across all card types.

**Actual team colours from our DB:**
| Team | Primary | Secondary |
|---|---|---|
| Arsenal | #EF0107 | #fbffff |
| Liverpool FC | #C8102E | #FFFFFF |
| Chelsea FC | #034694 | #FFFFFF |
| Manchester City | #6CABDD | #FFFFFF |
| Tottenham Hotspur | #FFFFFF | #132257 |
| Aston Villa | #670E36 | #95BFE5 |
| Newcastle United | #FFFFFF | #241F20 |
| West Ham United | #7A263A | #1BB1E7 |

---

### 3.2 Player Page ( `/player/[slug]` )

Built from **4 queries** during ISR.

#### Query A: Player Identity
```sql
SELECT
  p.*,
  ws.overall_rating_ws, ws.team_name_ws, ws.dob_ws, ws.age_ws,
  ws.height_ws, ws.nationality_ws, ws.positions_ws, ws.season_stats_ws,
  us.goals_us, us.assists_us, us.games_us, us.minutes_us,
  us.npxg_us, us.xa_us, us.npg_us, us.xg_chain_us, us.xg_buildup_us,
  us.key_passes_us, us.yellow_cards_us, us.red_cards_us,
  tm.market_value_tm, tm.current_international_tm, tm.citizenship_tm
FROM players p
  LEFT JOIN player_external_ids pei_ws ON ...
  LEFT JOIN raw_whoscored_player_profiles ws ON ...
  LEFT JOIN player_external_ids pei_us ON ...
  LEFT JOIN raw_understat_player_profiles us ON ...
  LEFT JOIN player_external_ids pei_tm ON ...
  LEFT JOIN raw_transfermarkt_players tm ON ...
WHERE p.normalized_name = $1;  -- slug with hyphens → spaces
```

#### Query B: Player Shots (for shot map)
```sql
SELECT s.x, s.y, s.xg, s.result, s.situation, s.shot_type, s.minute, s.match_id_us
FROM raw_understat_shots_players s
WHERE s.player_id_us = $1
ORDER BY s.minute;
```

#### Query C: Player Events (for heatmap — Phase 1 basic only)
```sql
SELECT e.x, e.y, e.event_type
FROM raw_whoscored_events_players e
WHERE e.player_id_ws = $1
  AND e.event_type IN ('Pass','BallTouch','BallRecovery','TakeOn','Aerial','Tackle');
```

#### Query D: Player's Team Info
```sql
SELECT t.name, t.badge_url, t.colour_primary, t.colour_secondary
FROM teams t
WHERE LOWER(t.name) LIKE '%' || $1 || '%';
```

---

### 3.3 Search ( `/search?q=` )

**This is the only live query in Phase 1.** It runs server-side on every search request (not ISR).

```sql
SELECT
  p.lens_player_id, p.name, p.normalized_name, p.position, p.photo_url,
  ws.team_name_ws, ws.overall_rating_ws
FROM players p
  LEFT JOIN player_external_ids pei ON pei.lens_player_id = p.lens_player_id
    AND pei.provider = 'whoscored'
  LEFT JOIN raw_whoscored_player_profiles ws ON ws.player_id_ws = pei.external_id
WHERE p.normalized_name ILIKE '%' || $1 || '%'
   OR p.name ILIKE '%' || $1 || '%'
ORDER BY ws.overall_rating_ws DESC NULLS LAST
LIMIT 20;
```

Debounced on client (300ms). Results appear as user types.

---

## 4. User Flow

```
User opens lens.football on phone
         |
         v
┌──────────────────────────┐
│     LANDING PAGE         │
│                          │
│  Sees rotating hero card │
│  (shot map / stat / viz) │
│                          │
│  Scrolls ↓               │
│                          │
│  Sees feed cards:        │
│  - Stat sparks           │
│  - Mini shot maps        │
│  - Match results         │
│  - Did you know facts    │
│  - Mini heatmaps         │
│                          │
│  Taps a player card      │
│         |                │
└─────────┼────────────────┘
          v
┌──────────────────────────┐
│     PLAYER PAGE          │
│                          │
│  Header:                 │
│  [Photo] Name            │
│  Team · Position · Age   │
│  Rating badge · €Value   │
│  [Team colour gradient]  │
│                          │
│  Season Stats table      │
│  Apps Goals Assists xG   │
│                          │
│  Shot Map (Phase 1 viz)  │
│  [Half pitch with dots]  │
│                          │
│  Key Stats strip:        │
│  npxG · xA · xGChain    │
│                          │
│  [Share button]          │
│         |                │
└─────────┼────────────────┘
          v
   Taps share → native share sheet
   Card PNG with Lens watermark
   Shared link → friend opens it
   → Back to player page (viral loop)
```

### Navigation

```
Bottom nav (always visible):
┌────────┬────────┬────────┬────────┐
│  Home  │ Search │Matches │ Stats  │
│   ●    │   ○    │   ○    │   ○    │
└────────┴────────┴────────┴────────┘

Phase 1: Home + Search active
Phase 3: Matches active
Phase 5: Stats active
```

Back navigation: Browser back button / swipe back (no custom back logic needed).

---

## 5. Component Architecture

```
src/
  app/
    layout.tsx                    ← Root: dark theme, fonts, bottom nav
    page.tsx                      ← Landing page
    player/
      [slug]/
        page.tsx                  ← Player profile
    search/
      page.tsx                    ← Search results
    api/
      og/[...path]/
        route.tsx                 ← OG image generation endpoint

  components/
    layout/
      BottomNav.tsx               ← Sticky bottom, 4 tabs
      Header.tsx                  ← Thin top bar: logo + search icon
      PageShell.tsx               ← Wrapper: header + content + nav

    feed/                         ← Landing page card components
      HeroRotator.tsx             ← Auto-rotating hero card (6s interval)
      FeedRenderer.tsx            ← Maps feed data array → card components
      StatSparkCard.tsx           ← Big number + context line
      MiniShotMap.tsx             ← Half pitch with xG bubbles
      HeadToHeadCard.tsx          ← Two players compared
      DidYouKnowCard.tsx          ← Gold-bordered fact card
      MatchResultCard.tsx         ← Score + team crests
      MiniHeatmap.tsx             ← Full pitch canvas heatmap
      FormStripCard.tsx           ← W/D/L dots
      TopPlayersStrip.tsx         ← Horizontal scroll row
      ShareCTA.tsx                ← Featured card + share button

    player/                       ← Player page components
      PlayerHeader.tsx            ← Photo, name, team, position, rating
      SeasonStatsTable.tsx        ← Apps/Goals/Assists/xG table
      KeyStatsStrip.tsx           ← Horizontal scroll: npxG, xA, xGChain, etc
      ShotMap.tsx                 ← SVG half-pitch with shot bubbles
      ShareButton.tsx             ← Floating share FAB

    viz/                          ← Reusable visualization primitives
      Pitch.tsx                   ← Full pitch SVG (105x68 viewBox)
      HalfPitch.tsx               ← Half pitch SVG (52.5x68 viewBox)
      ShotDot.tsx                 ← Single shot: circle sized by xG, colored by result
      HeatmapCanvas.tsx           ← Canvas renderer for touch density
      TeamCrest.tsx               ← next/image wrapper for badge_url
      RatingBadge.tsx             ← Colored pill: gold >7.5, silver >7.0, grey <7.0
      StatNumber.tsx              ← Animated count-up number

    search/
      SearchInput.tsx             ← Debounced input with icon
      SearchResults.tsx           ← Player result list
      PlayerSearchCard.tsx        ← Compact: photo + name + team + rating

    ui/                           ← shadcn/ui components
      card.tsx
      badge.tsx
      skeleton.tsx
      separator.tsx

  lib/
    supabase/
      client.ts                   ← Server-side Supabase client (service key)
      queries/
        landing.ts                ← All 5 landing page queries
        player.ts                 ← All 4 player page queries
        search.ts                 ← Search query
    feed/
      builder.ts                  ← Takes query results → ordered feed card array
      types.ts                    ← FeedCard type definitions
    utils/
      format.ts                   ← formatMarketValue("€200.00m" → "€200M")
      slug.ts                     ← toSlug("erling haaland" → "erling-haaland")
      pitch.ts                    ← coordinate transforms (Understat 0-1 → SVG px)
      stats.ts                    ← derived stat calculations (xG diff, per 90, etc)
    constants/
      colors.ts                   ← Design tokens
      teams.ts                    ← Team name normalization mapping

  types/
    player.ts                     ← Player, PlayerWithStats, etc
    feed.ts                       ← FeedCard union type
    match.ts                      ← Match types
    team.ts                       ← Team types
```

---

## 6. Design Tokens

```ts
// colors.ts

export const colors = {
  // Backgrounds (darkest → lightest)
  bg: {
    primary:   '#0a0a14',    // page background
    card:      '#1a1a2e',    // card surface
    elevated:  '#252540',    // hover / active states
    pitch:     '#1a472a',    // football pitch green
  },

  // Accent
  gold:        '#D4AF37',    // primary accent — ratings, goals, highlights
  goldMuted:   '#D4AF3766',  // gold at 40% opacity

  // Text
  text: {
    primary:   '#FFFFFF',     // headings, numbers
    secondary: '#A0A0B8',    // labels, context
    muted:     '#606078',    // timestamps, footnotes
  },

  // Shot map result colors
  shot: {
    goal:      '#D4AF37',    // filled gold
    saved:     '#4A90D9',    // outlined blue
    missed:    '#606078',    // outlined grey
    blocked:   '#E8A838',    // outlined amber
    post:      '#D4637A',    // outlined pink
  },

  // Match result
  result: {
    win:       '#4CAF50',    // green
    draw:      '#FFC107',    // yellow
    loss:      '#F44336',    // red
  },

  // Heatmap gradient (cool → hot)
  heatmap: ['#1a472a', '#2d6b3f', '#4CAF50', '#FFC107', '#FF9800', '#F44336'],
}

export const spacing = {
  cardPadding:   '16px',
  cardGap:       '12px',
  sectionGap:    '32px',
  bottomNavH:    '64px',
  headerH:       '48px',
}

export const radius = {
  card:   '12px',
  badge:  '8px',
  pill:   '999px',
}

export const font = {
  // System font stack — no download needed
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  mono: '"SF Mono", "Fira Code", monospace',  // for stat numbers
}
```

---

## 7. Feed Builder Logic

The landing page feed is not random. It follows rules:

```ts
// feed/builder.ts

type CardType = 'stat-spark' | 'shot-map' | 'h2h' | 'did-you-know'
              | 'match-result' | 'heatmap' | 'form-strip';

interface FeedCard {
  type: CardType;
  data: any;         // typed per card type
  priority: number;  // for sorting
}

function buildFeed(queryResults): FeedCard[] {
  const cards: FeedCard[] = [];

  // Rule 1: Top scorer always gets a stat spark card (position 1 in feed)
  // Rule 2: Top scorer's shot map is card 2
  // Rule 3: Never two of the same card type in a row
  // Rule 4: Match results spread every 4-5 cards
  // Rule 5: "Did You Know" facts every 3-4 cards
  // Rule 6: Heatmap cards max 2 in the feed (they're heavy)
  // Rule 7: Total feed length: 20-30 cards

  // ... interleave and sort by rules
  return cards;
}
```

### "Did You Know" Fact Generation

Derived at build time from query results:

```ts
function generateFacts(players: PlayerWithStats[]): string[] {
  const facts = [];

  // xG overperformance
  const topOverperformer = players.sort((a, b) =>
    (b.goals_us - b.npxg_us) - (a.goals_us - a.npxg_us)
  )[0];
  facts.push(
    `${topOverperformer.name} has ${topOverperformer.goals_us} goals from ` +
    `${topOverperformer.npxg_us.toFixed(1)} npxG — ` +
    `+${(topOverperformer.goals_us - topOverperformer.npxg_us).toFixed(1)} overperformance`
  );

  // Most creative
  const topCreator = players.sort((a, b) => b.xa_us - a.xa_us)[0];
  facts.push(
    `${topCreator.name} has ${topCreator.xa_us.toFixed(1)} xA this season — ` +
    `the highest creative output in the league`
  );

  // ... more fact templates

  return facts;
}
```

**Real examples from our data:**
- "Haaland has 22 goals from 20.1 npxG — +1.9 overperformance"
- "Semenyo has 15 goals from 9.7 npxG — +5.3 overperformance. The EPL's most clinical finisher."
- "Welbeck: €4M market value, 12 goals. Best value striker in the league?"
- "Igor Thiago: 19 goals in his first EPL season at Brentford"

---

## 8. Player Page Layout (Mobile)

```
┌─────────────────────────────────────┐
│  < Back                    [Share]  │  ← Thin header
├─────────────────────────────────────┤
│                                     │
│  ┌─────────────────────────────┐    │
│  │   GRADIENT BACKGROUND       │    │  ← Team colour gradient
│  │   (colour_primary → black)  │    │     e.g. Man City: #6CABDD → #0a0a14
│  │                             │    │
│  │   [Player Photo]            │    │  ← photo_url or cutout_url
│  │                             │    │
│  │   Erling Haaland            │    │  ← name (24px, bold, white)
│  │   Man City · Centre-Forward │    │  ← team + position (14px, muted)
│  │   [Badge]                   │    │  ← team badge (24x24)
│  │                             │    │
│  │   ┌──────┐  €200M   23 yrs │    │
│  │   │ 7.50 │  Norway   187cm │    │  ← Rating badge + bio strip
│  │   └──────┘                  │    │
│  └─────────────────────────────┘    │
│                                     │
│  ── Season Stats ──────────────── ▼ │  ← Section header
│                                     │
│  ┌─────────────────────────────┐    │
│  │ Competition │ Apps │ G │ A  │    │
│  │─────────────│──────│───│────│    │
│  │ Premier Lg  │29(1) │22 │ 7 │    │  ← From season_stats_ws
│  └─────────────────────────────┘    │
│                                     │
│  ── Key Numbers ───────────────── ▼ │
│                                     │
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐       │  ← Horizontal scroll strip
│  │20.1│ │4.8 │ │26.2│ │4.1 │       │
│  │npxG│ │ xA │ │xGCh│ │xGBu│       │
│  └────┘ └────┘ └────┘ └────┘       │
│                                     │
│  ── Shot Map ──────────────────── ▼ │
│                                     │
│  ┌─────────────────────────────┐    │
│  │          ┌───┐              │    │
│  │     o    │   │              │    │  ← Half pitch, goal on right
│  │   O  o   │   │              │    │     Bubbles: sized by xG
│  │     O    │   │              │    │     Gold=goal, Blue=saved,
│  │  o    o  │   │              │    │     Grey=missed, Amber=blocked
│  │          └───┘              │    │
│  │                             │    │
│  │  72 shots · 38 on target    │    │  ← Summary strip below pitch
│  │  22.4 xG · 22 goals        │    │
│  └─────────────────────────────┘    │
│                                     │
│  ── Advanced Stats ────────────── ▼ │
│                                     │
│  Goals per 90:    0.81              │
│  xG per shot:     0.31              │
│  Shot accuracy:   52.8%             │
│  xG difference:   +1.9              │
│  Minutes/goal:    110.9             │
│  Conversion rate: 30.6%             │
│                                     │
│  ┌─────────────────────────────┐    │
│  │  [Share Player Card]        │    │  ← Share CTA at bottom
│  └─────────────────────────────┘    │
│                                     │
└─────────────────────────────────────┘
┌────────┬────────┬────────┬────────┐
│  Home  │ Search │Matches │ Stats  │   ← Bottom nav
└────────┴────────┴────────┴────────┘
```

---

## 9. Derived Stats (Calculated in `lib/utils/stats.ts`)

These are computed from raw data, not stored in the DB:

```ts
interface DerivedPlayerStats {
  goalsPerNinety:     number;  // goals_us / (minutes_us / 90)
  assistsPerNinety:   number;  // assists_us / (minutes_us / 90)
  xgPerShot:          number;  // total xG / total shots (from shots table)
  shotAccuracy:       number;  // shots on target / total shots
  conversionRate:     number;  // goals / total shots
  xgDifference:       number;  // goals_us - npxg_us
  minutesPerGoal:     number;  // minutes_us / goals_us
  minutesPerGC:       number;  // minutes_us / (goals_us + assists_us)
  aerialWinRate:      number;  // from season_stats_ws if available
  passAccuracy:       number;  // from season_stats_ws if available
  involvementIndex:   number;  // xg_chain_us / games_us
  creatorScore:       number;  // xg_buildup_us / games_us
}
```

**Real examples from our data:**

| Stat | Haaland | Igor Thiago | Semenyo |
|---|---|---|---|
| Goals | 22 | 19 | 15 |
| npxG | 20.1 | 15.8 | 9.7 |
| xG Diff | +1.9 | +3.2 | +5.3 |
| Goals/90 | 0.81 | 0.64 | 0.52 |
| Mins/Goal | 111 | 140 | 173 |
| xA | 4.8 | 3.2 | 3.1 |
| xGChain/game | 0.91 | 0.63 | 0.56 |
| Market Value | €200M | €50M | €75M |

---

## 10. OG Image Generation

Every page has a dynamic OG image for social sharing.

**Endpoint:** `/api/og/[...path]`

```
/api/og/player/erling-haaland
  → Generates: 1200x630 PNG
  → Content: Player photo, name, team badge, key stat, Lens watermark
  → Cached at edge (same ISR cycle)

/api/og/home
  → Generates: 1200x630 PNG
  → Content: "Lens — Football, finally explained." + top stat of the week
```

Uses `@vercel/og` (Satori) — renders React JSX to PNG at the edge in <50ms.

**Meta tags on every page:**
```html
<meta property="og:image" content="https://lens.football/api/og/player/erling-haaland" />
<meta property="og:title" content="Erling Haaland — 22 Goals, 7.50 Rating | Lens" />
<meta property="og:description" content="Shot map, xG analysis, season stats for Haaland" />
<meta name="twitter:card" content="summary_large_image" />
```

---

## 11. Performance Budget

| Metric | Target | How |
|---|---|---|
| First Contentful Paint | < 1.0s | Static HTML from CDN edge |
| Largest Contentful Paint | < 2.0s | Hero card pre-rendered, images lazy |
| Time to Interactive | < 3.0s | Minimal JS — server components |
| Total JS (landing page) | < 100KB gzip | No chart library on landing, only CSS animations |
| Total JS (player page) | < 150KB gzip | D3 for shot map only |
| Image budget per card | < 50KB | next/image with WebP, quality 75 |
| Heatmap render | < 50ms | Canvas, not SVG |
| Supabase queries (ISR) | < 500ms total | 5 parallel queries during rebuild |
| Search response | < 200ms | Single ILIKE query, indexed |

---

## 12. Deployment Plan

### Environment Variables (Vercel)
```
NEXT_PUBLIC_SUPABASE_URL=https://oesmqklbdslpxfhsuwcv.supabase.co
SUPABASE_SERVICE_KEY=eyJ...  (server-only, never exposed to client)
NEXT_PUBLIC_SITE_URL=https://lens.football
REVALIDATE_SECRET=<random string for on-demand ISR trigger>
```

### Vercel Config
- **Region:** Frankfurt (fra1) — matches Supabase
- **Framework:** Next.js (auto-detected)
- **Build command:** `next build`
- **ISR:** Enabled (revalidate: 21600 for landing, 3600 for player pages)

### On-Demand Revalidation
After running the daily pipeline, hit:
```
POST https://lens.football/api/revalidate?secret=<REVALIDATE_SECRET>&path=/
POST https://lens.football/api/revalidate?secret=<REVALIDATE_SECRET>&path=/player/erling-haaland
```

This forces Vercel to rebuild pages with fresh data immediately, instead of waiting for the ISR timer.

Can be automated: add a final step to `run_pipeline.py --daily` that calls this endpoint.

---

## 13. What Phase 1 Does NOT Include

| Feature | Phase | Why Not Now |
|---|---|---|
| Pass maps | Phase 2 | Complex D3 visualization |
| Radar charts | Phase 2 | Needs percentile calculation |
| Match pages | Phase 3 | Separate page type with event timeline |
| Team pages | Phase 3 | Needs team-level aggregation |
| League table | Phase 3 | Needs W/D/L calculation from matches |
| FastAPI backend | Phase 3 | Overkill for static pages |
| Redis caching | Phase 3 | ISR handles caching for now |
| User accounts | Phase 6 | No auth needed to browse |
| Community | Phase 6 | Separate product |
| Multi-language | Phase 3+ | English only at launch |
| GDPR banner | Launch | Quick add before going public |

---

## 14. Day-by-Day Build Plan

```
Day 1:  Project setup
        - npx create-next-app with App Router + Tailwind + TypeScript
        - Install: @supabase/supabase-js, shadcn/ui init
        - Set up Vercel project, connect repo, env vars
        - Deploy empty shell — confirm it's live

Day 2:  Data layer
        - lib/supabase/client.ts (server-side client)
        - lib/supabase/queries/landing.ts (all 5 queries)
        - lib/supabase/queries/player.ts (all 4 queries)
        - types/ for all data shapes
        - Test queries locally — confirm data flows

Day 3:  Layout shell
        - Root layout: dark theme, system fonts, viewport meta
        - BottomNav component (4 tabs, Home active)
        - Header component (logo + search icon)
        - globals.css: Tailwind config, color tokens, dark defaults

Day 4:  Landing page — Hero section
        - HeroRotator component (6s crossfade timer)
        - StatSparkCard (the simplest card type)
        - First real data on screen — deploy and test on phone

Day 5:  Landing page — Feed cards
        - MiniShotMap (SVG half-pitch + shot bubbles)
        - MatchResultCard (crests + score)
        - HeadToHeadCard (two players)
        - DidYouKnowCard (gold border fact)
        - FeedRenderer (interleaving logic)

Day 6:  Landing page — Remaining sections
        - MiniHeatmap (canvas renderer)
        - FormStripCard (W/D/L dots)
        - TopPlayersStrip (horizontal scroll)
        - ShareCTA section
        - League filter pills (EPL active, rest greyed)

Day 7:  Player page — Header + Stats
        - PlayerHeader (photo, gradient, bio strip, rating badge)
        - SeasonStatsTable (from season_stats_ws)
        - KeyStatsStrip (npxG, xA, xGChain, xGBuildup)
        - Derived stats section

Day 8:  Player page — Shot Map
        - HalfPitch SVG component
        - ShotDot component (sized by xG, colored by result)
        - Shot summary strip below pitch
        - Full shot map working with real Haaland data

Day 9:  Search
        - SearchInput with debounce
        - Search results page (server component)
        - PlayerSearchCard (compact result row)
        - Wire search icon in header → search page

Day 10: Polish + Animations
        - Scroll animations (fade-in + translate, Intersection Observer)
        - Number count-up animation on StatSparkCard
        - HeroRotator crossfade tuning
        - Mobile testing on real device

Day 11: OG Images + SEO
        - /api/og/player/[slug] endpoint
        - /api/og/home endpoint
        - Meta tags on all pages
        - Sitemap generation
        - robots.txt

Day 12: Final testing
        - Test all pages on iPhone Safari, Android Chrome
        - Lighthouse audit — hit performance targets
        - Fix any layout issues
        - Test share flow (WhatsApp, Twitter)

Day 13: Ship
        - Final deploy to Vercel
        - Verify Frankfurt edge serving
        - Share with friends for feedback
```

---

## 15. Data Issues to Fix Before Building

Found during analysis:

1. **`season_stats_ws` is double-escaped JSON** — stored as a string containing escaped JSON, not actual JSONB. The frontend will need to `JSON.parse(JSON.parse(value))` or we fix it in the DB.

2. **Some WS stats have null goals** — the daily stats updater only writes `season_stats_ws`, `overall_rating_ws`, `team_name_ws`. The `goals` field inside `season_stats_ws` is null for many players. Goals come from Understat instead.

3. **Team name mismatch** — WS uses "Man City", teams table has "Manchester City". Need a normalization mapping in `lib/constants/teams.ts`.

4. **`cutout_url` is null** for most players — TheSportsDB didn't have cutouts for many. Fall back to `photo_url`, then to a generic silhouette.

5. **Nationality has newlines** — e.g. "Brazil\n  Bulgaria" for dual nationals. Need to split and clean.
