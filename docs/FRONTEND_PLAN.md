# Lens Frontend — Master Plan

## Tech Stack
- **Framework:** Next.js 15 (App Router, SSR)
- **Styling:** Tailwind CSS + shadcn/ui
- **Visualizations:** D3.js (pitch vizzes), Recharts (standard charts), Canvas (heatmaps)
- **Hosting:** Vercel (Frankfurt edge, matches Supabase region)
- **Data:** Supabase-js direct from server components (Phase 1), FastAPI later
- **Theme:** Dark-first, gold accents (#D4AF37), green pitch (#1a472a)
- **PWA:** next-pwa for installability + offline shell

---

## Phase Map

### Phase 1 — Landing Page + Player Page (Week 1-2)
The minimum to go live. Someone opens Lens, sees data, taps a player, sees their full profile.

**What gets built:**
- Landing page with real data feed
- Player profile page (stats + 1-2 vizzes)
- Search (basic)
- Bottom nav (mobile)
- OG image generation for sharing

**Result:** A usable product someone can browse and share.

---

### Phase 2 — Core Visualizations (Week 3-4)
The differentiators. What makes Lens not just another stats app.

**What gets built:**
- Shot map (xG bubbles on half-pitch)
- Heatmap (touch density on full pitch)
- Pass map (arrows with progressive highlighting)
- Radar/spider chart (percentile comparison)
- xG over time chart

**Result:** Every player page now has 5 unique visualizations no other mobile app has.

---

### Phase 3 — Match Pages + Team Pages (Week 5-6)
Context around the data. Matches and squads.

**What gets built:**
- Match page (header + shot maps for both teams + event timeline + xG flow)
- Team page (squad grid + team badge/colours + aggregated stats)
- League table (with xG columns)
- Fixtures/results list
- Match feed cards on landing page

**Result:** Full browsing experience — players, teams, matches, standings.

---

### Phase 4 — Sharing + Viral Mechanics (Week 7)
Turn browsers into distributors.

**What gets built:**
- Share button on every viz and card
- Shareable card generation (designed PNG with Lens watermark + backlink URL)
- OG images for every page type (player, match, team)
- "Share this stat" CTA on landing page
- PWA install prompt (subtle, after 3rd visit)

**Result:** Every shared card drives new users back to the app.

---

### Phase 5 — Comparison + Advanced (Week 8-9)
Power user features.

**What gets built:**
- Player comparison page (side-by-side radar, stats table, head-to-head)
- Defensive action maps (tackles, interceptions)
- GK-specific page (save map, distribution, sweeper actions)
- Percentile rank bars
- Similar players ("Players like Saka")
- Pass network (match level)

**Result:** Deep analytics that rewards exploration.

---

### Phase 6 — Community + Accounts (Week 10+)
Social layer. Only built after the product proves people want it.

**What gets built:**
- Optional sign-up (email/Google)
- Community feed (discussions, reactions)
- Saved players / watchlist
- Notification preferences
- User-generated comparison cards
- Chat feature (future)

**Result:** Retention loop — people come back to discuss, not just browse.

---

## Phase 1 Deep Dive — Landing Page

### Page Structure (Mobile, top to bottom)

```
+---------------------------------------+
|  [Lens logo]              [Search]    |  <- Thin header, transparent
+---------------------------------------+
|                                        |
|    +--------------------------+        |
|    |                          |        |
|    |   STAT OF THE MOMENT    |        |  <- Section 1: The Hook
|    |   Rotating hero card     |        |     60% of viewport
|    |   (shot map / stat /     |        |     Auto-rotates every 6s
|    |    heatmap / comparison) |        |
|    |                          |        |
|    +--------------------------+        |
|                                        |
|    "Football, finally explained."      |  <- One line, subtle
|                                        |
|    ↓ scroll indicator                  |
+---------------------------------------+  <- 100vh ends here

+---------------------------------------+
|  [EPL] [La Liga*] [Bundesliga*] ...   |  <- Section 2: League pills
|  * = "Coming Soon" greyed out          |     Sticky on scroll
+---------------------------------------+

+---------------------------------------+
|                                        |
|  +----------------------------------+ |
|  |  14                               | |  <- Card Type A: Stat Spark
|  |  Goals this season                | |
|  |  Salah - Liverpool - #1 in EPL    | |
|  +----------------------------------+ |
|                                        |
|  +----------------------------------+ |
|  |  [Half pitch]                     | |  <- Card Type B: Mini Shot Map
|  |   o  O    o                       | |     Gold bubbles sized by xG
|  |     O   o    O                    | |
|  |  21 shots - 10.1 xG - 14 goals   | |
|  +----------------------------------+ |
|                                        |
|  +----------------------------------+ |
|  |  Goals this season                | |  <- Card Type C: Head to Head
|  |  [Salah]   vs   [Haaland]        | |
|  |    14       vs     12             | |
|  +----------------------------------+ |
|                                        |
|  +----------------------------------+ |
|  |  | Did you know?                  | |  <- Card Type D: Fact Card
|  |  | Saka has attempted 118         | |     Gold left border
|  |  | dribbles - more than anyone    | |
|  +----------------------------------+ |
|                                        |
|  +----------------------------------+ |
|  |  [LIV] 3-1 [ARS]                 | |  <- Card Type E: Match Result
|  |  xG: 2.8    xG: 0.9              | |
|  +----------------------------------+ |
|                                        |
|  +----------------------------------+ |
|  |  Where does Saka play?           | |  <- Card Type F: Mini Heatmap
|  |  [Full pitch heatmap]             | |
|  +----------------------------------+ |
|                                        |
|  +----------------------------------+ |
|  |  Liverpool  W W W D W             | |  <- Card Type G: Form Strip
|  |  Last 5: 13 pts / 15             | |
|  +----------------------------------+ |
|                                        |
|  ... more cards (20-30 total) ...      |
|                                        |
+---------------------------------------+

+---------------------------------------+
|  +----------------------------------+ |
|  |  [Pre-designed share card]        | |  <- Section 3: Share CTA
|  |                                   | |
|  |  "Share this stat ->"             | |
|  +----------------------------------+ |
+---------------------------------------+

+---------------------------------------+
|  Top Players This Week ->             |  <- Section 4: Horizontal scroll
|  [Card][Card][Card][Card] ->          |     Player cutouts + rating
+---------------------------------------+

+---------------------------------------+
|  Lens                                  |  <- Footer
|  Football, finally explained.          |
|  EPL 2025/26 season data.             |
|  Built with real match data.           |
+---------------------------------------+

+---------------------------------------+
| Home | Search | Matches | Stats       |  <- Sticky bottom nav
+---------------------------------------+
```

### Section 1 — The Hook (100vh)

**Content:** A single full-width card that rotates every 6 seconds.

**Rotation pool (5-8 cards, curated weekly):**
1. Top scorer's shot map — gold bubbles on dark green pitch
2. Bold stat: "Salah: 14 goals from 10.1 xG. +3.9 overperformance."
3. Best midfielder's pass map — web of arrows
4. xG robbery: "Arsenal won 1-0 with 0.4 xG vs Fulham's 2.1"
5. Winger's heatmap — hot zone glowing in the final third
6. Head-to-head: two strikers compared

**Transition:** Crossfade (opacity), not slide. 600ms duration.

**Data source:** Pre-computed on build (ISR) or from a small `featured_cards` config. Not live-queried on every visit.

**Bottom of section:** "Football, finally explained." in 14px, muted grey. Scroll indicator: thin line, 24px, pulses opacity 0.4 → 1.0.

---

### Section 2 — League Filter (Sticky)

Horizontal scroll of pills. Only EPL is active. Others show "Coming Soon" tooltip on tap.

Becomes sticky after scrolling past Section 1. Background blurs to match dark theme.

---

### Section 3 — The Feed

Mixed card types. Never two of the same type in a row. Each card:
- Full width (mobile), max-width 640px (desktop)
- Rounded corners (12px)
- Dark card background (#1a1a2e) on darker page background (#0a0a14)
- Gold accent for highlights (#D4AF37)
- Tappable — entire card is a link to the relevant player/match page
- Share icon (top right, small, appears on hover/long-press)

**Card rendering:** Each card type is a React component. The feed is an array of `{ type, data }` objects rendered in order.

**Data:** Server-side rendered. Cards are pre-built during ISR (Incremental Static Regeneration) every 6 hours. No client-side data fetching for the feed.

**Animation on scroll:**
- Fade in + 8px upward translate
- Staggered: each card delays 80ms after the previous
- Use Intersection Observer, not scroll listener
- Numbers count up on first render (600ms, ease-out)

---

### Section 4 — Share CTA

One pre-designed card (the week's best viz) with a single CTA: "Share this stat". Tapping opens native Web Share API (mobile) or copy-link fallback (desktop).

---

### Section 5 — Top Players This Week

Horizontal scrollable row. Each card:
- Player cutout photo (from `cutout_url`)
- Name + club crest (small)
- One stat: "Rating: 8.4" or "3 goals this week"
- Gold border if rating > 7.5

---

### Sticky Bottom Nav

4 tabs. No sign-in button in nav (it lives in a settings/menu page later).

```
Home (feed icon) | Search (magnifier) | Matches (calendar) | Stats (bar chart)
```

Only Home works in Phase 1. Others show "Coming in Phase 2/3" placeholder.

---

### Data Queries for Landing Page

All queries run server-side during build/ISR. No client-side Supabase calls.

**For Stat Spark cards:**
```sql
-- Top scorer
SELECT p.name, p.cutout_url, t.name as team, t.badge_url,
       us.goals_us, us.xg_us, us.npxg_us
FROM players p
JOIN player_external_ids pei ON pei.lens_player_id = p.lens_player_id
JOIN raw_understat_player_profiles us ON us.player_id_us = pei.external_id
JOIN player_external_ids tei ON tei.lens_player_id = p.lens_player_id AND tei.provider = 'whoscored'
JOIN raw_whoscored_player_profiles ws ON ws.player_id_ws = tei.external_id
LEFT JOIN teams t ON t.name = ws.team_name_ws
WHERE pei.provider = 'understat'
ORDER BY us.goals_us DESC
LIMIT 10;
```

**For Mini Shot Map cards:**
```sql
-- Top scorer's shots
SELECT s.x, s.y, s.xg, s.result, s.situation, s.shot_type
FROM raw_understat_shots_players s
WHERE s.player_id_us = '{player_id}'
ORDER BY s.xg DESC;
```

**For Match Result cards:**
```sql
-- Recent matches with biggest xG gap
SELECT m.match_date, m.home_team, m.away_team, m.home_score, m.away_score,
       um.home_goals_us, um.away_goals_us
FROM matches m
JOIN match_external_ids mei ON mei.lens_match_id = m.lens_match_id AND mei.provider = 'understat'
JOIN raw_understat_matches um ON um.match_id_us = mei.external_id
WHERE m.home_score IS NOT NULL
ORDER BY m.match_date DESC
LIMIT 20;
```

**For Heatmap cards:**
```sql
-- Player touch events for heatmap
SELECT e.x, e.y, e.event_type
FROM raw_whoscored_events_players e
WHERE e.player_id_ws = '{player_id}'
  AND e.event_type IN ('Pass', 'BallTouch', 'BallRecovery', 'TakeOn', 'Aerial', 'Tackle')
```

---

### Performance Targets

| Metric | Target |
|---|---|
| First Contentful Paint | < 1.2s |
| Largest Contentful Paint | < 2.5s |
| Time to Interactive | < 3.5s |
| Cumulative Layout Shift | < 0.1 |
| Landing page JS bundle | < 150KB gzipped |
| Feed card render | < 16ms per card |
| Heatmap canvas render | < 100ms |

### How We Hit These:
- Server-side render the feed (no client JS for initial view)
- Static generation with ISR (rebuild every 6 hours)
- Lazy load below-fold cards with Intersection Observer
- Pitch visualizations: SVG for shot maps (< 50 shots), Canvas for heatmaps (thousands of events)
- Image optimization via next/image (WebP, lazy loading)
- Font: system font stack (no web font download)

---

### File Structure (Phase 1)

```
lens-data-platform/
  frontend/
    package.json
    next.config.js
    tailwind.config.ts
    tsconfig.json

    public/
      pitch.svg              <- reusable pitch background
      pitch-half.svg         <- half pitch for shot maps
      icons/                 <- PWA icons

    src/
      app/
        layout.tsx           <- root layout, dark theme, bottom nav
        page.tsx             <- landing page (the feed)
        player/
          [id]/
            page.tsx         <- player profile (Phase 1: basic)
        globals.css          <- Tailwind base + custom vars

      components/
        layout/
          BottomNav.tsx
          Header.tsx
          Footer.tsx

        landing/
          HeroRotator.tsx      <- Section 1: rotating stat card
          LeagueFilter.tsx     <- Section 2: sticky pills
          FeedCard.tsx         <- generic feed card wrapper
          StatSparkCard.tsx    <- Type A
          MiniShotMap.tsx      <- Type B
          HeadToHeadCard.tsx   <- Type C
          DidYouKnowCard.tsx   <- Type D
          MatchResultCard.tsx  <- Type E
          MiniHeatmap.tsx      <- Type F
          FormStripCard.tsx    <- Type G
          ShareCTA.tsx         <- Section 4
          TopPlayersStrip.tsx  <- Section 5: horizontal scroll

        viz/
          Pitch.tsx            <- full pitch SVG component
          HalfPitch.tsx        <- half pitch SVG component
          ShotDot.tsx          <- single shot bubble
          HeatmapCanvas.tsx    <- canvas-based heatmap renderer

        ui/
          (shadcn components)

      lib/
        supabase.ts          <- server-side Supabase client
        queries.ts           <- all data queries for landing page
        feed-builder.ts      <- curates and orders feed cards
        utils.ts             <- formatters, normalizers

      types/
        index.ts             <- TypeScript types for all data
```
