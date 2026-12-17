# FlickStat: Brand, Product & Design Brief

> **What this file is for.** It is the single reference for any agent or skill
> producing something visual or outward-facing for FlickStat: loaders, icons,
> social graphics, OG images, ads, emails, landing copy, short video, or a
> marketing plan. Read it before you generate anything.
>
> **How it was built.** Every value comes from the code as of **2026-10-10**
> (branch `vedant/player-profile-changes`, commit `f72ae04`). Most come from
> `frontend/app/globals.css`; the rest are traced to source in §22. If this file
> and the code disagree, the code wins. Update this file in the same PR.
>
> **How to read it.**
> - Plain statements are **facts taken from the code**.
> - Lines starting with **▸ Guidance** are recommendations derived from the
>   system, for cases the code doesn't cover yet (e.g. a brand loader or an
>   Instagram post). Follow them unless the team says otherwise.

---

## Contents

0. [The non-negotiables](#0-the-non-negotiables)
1. [Fact sheet](#1-fact-sheet)
2. [What FlickStat is](#2-what-flickstat-is)
3. [Product state (October 2026)](#3-product-state-october-2026)
4. [Product tour](#4-product-tour)
5. [Signature visualisations](#5-signature-visualisations)
6. [Data, metrics and credibility](#6-data-metrics-and-credibility)
7. [Audience](#7-audience)
8. [Positioning](#8-positioning)
9. [Voice and tone](#9-voice-and-tone)
10. [Logo and wordmark](#10-logo-and-wordmark)
11. [Colour system](#11-colour-system)
12. [Typography](#12-typography)
13. [Shape, layout and surfaces](#13-shape-layout-and-surfaces)
14. [Iconography and imagery](#14-iconography-and-imagery)
15. [Motion](#15-motion)
16. [Loaders and loading states](#16-loaders-and-loading-states)
17. [Data-viz conventions](#17-data-viz-conventions)
18. [Social and share assets](#18-social-and-share-assets)
19. [Marketing context](#19-marketing-context)
20. [Recipes and pre-flight checklist](#20-recipes-and-pre-flight-checklist)
21. [Known inconsistencies: do not copy these](#21-known-inconsistencies-do-not-copy-these)
22. [Source map](#22-source-map)

---

## 0. The non-negotiables

If you remember nothing else:

1. **One brand colour: Electric Coral `#FF4F38`.** It is the same in light and dark. Don't turn it into an orange-to-red gradient, and don't pair it with a second "brand" colour.
2. **Coral is an accent, not a background.** In the product it marks active states, the "flick" in the wordmark, key passes, goals and single CTAs.
   - ▸ Guidance: keep coral to about 10% or less of any asset's area.
3. **Backgrounds are warm, not cold.**
   - Dark ground: warm charcoal `#1A1819`.
   - Light ground: warm paper `#FAF8F5`.
   - Never a blue-black, never pure `#000000` as a page.
   - Near-black `#0A0A0A` is used **only** for chart cards and preview/OG canvases.
4. **Dark is home.** Default to dark for social and marketing. Anything shipped *inside* the app must work in both themes.
5. **League colours belong to leagues.** Premier League purple, LaLiga coral and so on theme *league content only*.
   - They are "chrome, not content": never on numbers, player names or (with one exception) CTAs.
   - They never replace FlickStat coral as the brand colour.
6. **Never invent data.** No fake stats, made-up user counts, fabricated quotes or testimonials, or "sample data".
   - The codebase deleted a generator that invented sample data for Serie A, Bundesliga and Ligue 1. The comment explains why: *"A caption is not a safeguard."*
   - Use real numbers, or an obviously placeholder value that will never ship.
7. **No implied affiliation.** FlickStat is *"Not affiliated with the Premier League"* (footer). It is not affiliated with LaLiga, FPL or FIFA either. Club and league crests appear only to identify data, never as endorsement.
8. **Fonts are Geist and Geist Mono.**
   - Numbers go in Geist Mono with tabular figures.
   - Not Bebas Neue or Nunito. Their files are in `public/fonts/` but are referenced nowhere.
9. **Every animation needs a reduced-motion fallback.** The codebase does this everywhere.
10. **Write "football", not "soccer", in British English:** colour, favourite, analyse, kick-off, fixtures.
11. **Name and wordmark are different things.**
    - In prose the product is **FlickStat**.
    - The wordmark is lowercase **`flick`** (coral) + **`stat`** (ink), set as one word.

---

## 1. Fact sheet

| | |
|---|---|
| **Name** | FlickStat |
| **Tagline** | **Stats that hit different.** (sentence case, ends with a full stop) |
| **Domain** | `www.flickstat.com` |
| **Public contact** | flickstat@gmail.com |
| **What it is** | A football analytics site: interactive, shareable visual analysis of matches, players and teams, plus Fantasy Premier League tools |
| **Live competitions** | Premier League 2026/27 and LaLiga 2026/27. The previous Premier League season, 2025/26, can be browsed via a season switcher |
| **Archives** | 2026 FIFA World Cup (Spain won) under `/worldcup`; UCL 2025/26 knockout rounds under `/ucl/2025-26` |
| **Coming, not promised** | Serie A, Bundesliga, Ligue 1. They are in the registry but hidden until real data exists |
| **Platforms** | Web, mobile-first, and an installable PWA ("Get the FlickStat app"). No native app |
| **Price** | Free. No paywall. Google AdSense is installed |
| **Language** | English only (`<html lang="en">`) |
| **Team** | Three co-founders and university students, as credited on `/about`: **Mohammed Azeem** (Co-Founder & Product Lead), **Arnav Gupta** (Co-Founder & Backend Engineer), **Vedant Narang** (Co-Founder & Frontend Engineer) |
| **Previous name** | "Lens" (`lens.football`, tagline "Football, finally explained.", cyan accent). **Retired.** Never use it |

---

## 2. What FlickStat is

### Pitches you can reuse

- **6 words:** Football data you can actually feel.
- **One line:** FlickStat turns raw match data into beautiful, shareable football analysis: shot maps, heatmaps, pass networks, xG and its own player grades, for the Premier League and LaLiga.
- **About 50 words:** FlickStat is free football analytics built for your phone. Every match, player and team in the Premier League and LaLiga becomes a set of clear, interactive visuals: shot maps sized by xG, heatmaps, pass maps, radars and Flickstat Grades. Fantasy managers can connect their FPL team and read their squad the same way.

### The origin, in the team's words (`/about`)

> "We're a small team of football obsessives who got tired of staring at
> spreadsheets when all we wanted was to *feel* the data."

> "…visuals that end debates in group chats and make your mates go 'where did
> you find that?'"

> "…designed for mobile-first consumption. No paywalls, no clutter — just
> beautiful football data storytelling."

### What FlickStat is not

Do not market it as any of these:

- **A live-scores app.** League data lands after matches, through a pipeline that runs on matchdays. Only the World Cup ran a live match feed.
- **A betting or tipster product.** There are no odds-driven tips. The WC match pages showed odds as context only.
- **A fantasy game.** It analyses your Fantasy Premier League team. The product rule is *"Suggestions, never predictions."*
- **A news site.**
- **AI-powered.** Nothing in the product justifies that claim. Don't make it.

---

## 3. Product state (October 2026)

| Competition | State | Notes |
|---|---|---|
| Premier League | **Live**, 2026/27 | The default league. Its 2025/26 season is still browsable. FPL tools are Premier League only |
| LaLiga | **Live**, 2026/27 | Has its own theme (`.league-la-liga`) and crest |
| Serie A, Bundesliga | Hidden | Palettes and crests exist. They switch on automatically when real data lands |
| Ligue 1 | Hidden | Crest exists, palette is still pending |
| UCL | Archive only | 2025/26 semi-finals and final, not linked from navigation |
| World Cup 2026 | Archive | Was the homepage during the tournament. Spain are champions |

**What `/` shows.** `/` is a **league hub**, not a menu and not the World Cup. It shows:
- the signed-in user's favourite league, chosen at onboarding, or
- otherwise the first live league, which today is the Premier League.

**Navigation.**
- Mobile bottom bar: **Home · Search · Matches · Fantasy**.
- Desktop header: **Home · Matches · Fantasy**, plus a search pill (⌘K / Ctrl+K) and **Sign in** or the user's avatar.
- A 40 px fixtures ticker sits above the header.

**Theme.** The site follows the visitor's operating-system light/dark setting. A toggle component exists but is not currently rendered.

---

## 4. Product tour

Each feature is described in three parts: what it is, why fans care, and the hook to use in marketing.

### League hub (`/`, `/leagues/[competition]`)

Sections in page order:

1. **Hero:** the `flickstat` wordmark, "Stats that hit different.", and rotating live facts (league leader, top scorer, biggest xG overperformer, goals so far).
2. **League filter:** Premier League / LaLiga.
3. **"This Week's Top Performers":** five weekly awards, each with its own small chart: **Attacking King, Creative King, Dribble King, Save King, Defensive King**.
4. **"Results and what's next":** recent results with xG, plus upcoming fixtures.
5. **Table:** standings merged with "Form Guide · Last 5".
6. **Flickstat Grades:** the "Top Performers · By Position" leaderboard and "Season Tiers".
7. **"Golden Boot Race"**.
8. **"xG Performance":** a sortable 10-column table.
9. **Season Player Comparison:** a scatter of about 350 players. Users pick the axes, toggle per-90, and set a minimum-minutes slider.
10. **"Featured Match · In Depth"**.
11. **"Trending This Week":** YouTube highlights.

**Hook:** *everything worth knowing about your league this week, on one screen.*

### Player pages (`/player/[slug]`)

What the page holds:
- A season switcher.
- A key-stats strip with percentile lines.
- A **Flickstat Grade** card.
- An FPL panel (Premier League players only).
- A percentile radar, plus position and contract cards.
- Goalkeeper save, sweeper and action maps.
- Shot map, zone heatmap (pinch-zoom), pass map and defensive-actions map.
- Advanced per-90 stats with percentile bars.
- A **Compare** button.

Every chart is shareable.

**Hook:** *a player's whole season, drawn on the pitch.*

### Team pages (`/team/[slug]`)

Tabs: **Squad** (formation pitch and squad list), **Fixtures**, **Standings**, **Analytics**, **Media**.

The Analytics tab holds:
- Season Trajectory
- Pass Network
- Pressing Zones
- Goal Timing
- Chance Creation
- Press Height
- **Foul DNA**

**Hook:** *how your club actually plays, not just where it sits.*

### Match pages (`/match/[slug]`)

- **Before the match:** a preview.
- **After the match:** two tabs.
  - **Summary:** key-events timeline, formations, stat bars, shot map, **Momentum Tide**, xG bar.
  - **Stats:** final-third and flank attack, zone-dominance heatmap, pass network, player-comparison scatter.

**Hook:** *the match you watched, explained.*

### Compare (`/compare/[slugA]/[slugB]`)

Any two players side by side: profile, radar, heatmap, stat table and shot map. When both are FPL players there is also an FPL head-to-head. It works across leagues.

**Hook:** *settle it.*

### Fantasy (`/fantasy`, FPL)

**Signed-out landing page.**
- Headline: **"Fantasy, decided by data"**.
- Subhead: *"Your squad, the players you are weighing up and the fixtures ahead, read through the same xG, shot maps and Flickstat Grades behind the rest of the site. Suggestions, never predictions."*
- A showcase carousel with three slides: "Your squad, on the pitch", "Two players, one decision", "Everything on one player".
- CTA: **"Connect your team"**, with the note "Takes a sign-in and your team ID."
- **Rule from the code:** this page carries *no game brand name*. Don't add "FPL" to it.

**Connecting.** The user pastes their FPL team ID or team URL.

**`/fantasy/team`** shows:
- **Manager bar:** points, gameweek rank, overall rank, team value, money in the bank.
- **Chips** and a **gameweek switcher**.
- **The pitch:** starting XI, bench and formation, with each player's next three fixtures.
- **Side panels:** gameweek performance (your score, the average, the highest) and transfers.
- **Player dossier**, opened by tapping a player: availability, returns, price and ownership trends, fixtures, scoring, risk.
- **"See transfer replacements":** a replacements table that adjusts in ±£0.5 budget steps.

**Hook:** *read your squad like an analyst.*

### Search

Search covers players, clubs and matches. On desktop it opens as a ⌘K / Ctrl+K window with **Suggested** and **Recent** lists. Recent searches sync across devices when signed in.

### Accounts

- **Sign-in:** Google, or an email magic link.
- **Onboarding** asks *"Which league do you follow?"* (required) and *"And your club?"* (optional), under the heading "Make it yours: We'll open FlickStat on your league every time."
- **Privacy page:** "you can use almost all of FlickStat without signing in."

### Sharing (product-wide)

Every major chart has a share button with two options:
- **"Send link":** a deep link with `?v=<card>`. When someone opens it, the page scrolls to that card and flashes a coral ring around it.
- **"Save image":** a 3× PNG with a context line and a `flickstat.com` watermark.

Sharing is built into the product's DNA (see §18).

### Archives

- **World Cup 2026.**
  - Hub, 12 groups, full bracket, 48 nation pages, and player pages (48 legends have a trophy cabinet).
  - Match pages and a scatter tool comparing every player.
  - A tactical **prediction game** with a leaderboard and a personal "Tactical CV". Its specialist titles are Clinical Eye, Tempo Reader, Flank Hawk, Shot Reader, Link Reader and Shape Caller, plus a "Called It ×n" badge.
- **UCL 2025/26 knockouts.**

Market these only as past coverage. They are not live features.

---

## 5. Signature visualisations

Use these names exactly. They are what users see.

| Name | What it shows | Where |
|---|---|---|
| **Shot map** | Every shot as a dot **sized by xG**; goals on top | Player, match |
| **Heatmap** (zone grid / touch) | Where a player touches the ball, green→yellow→red | Player, compare, match |
| **Pass map** | Passes as lines: regular faint, progressive stronger, **key passes in coral** | Player |
| **Defensive actions map** | Tackles, interceptions, recoveries, aerials, clearances; won = filled, lost = hollow | Player |
| **Save map / sweeper map** | Goalkeeper shot-stopping and actions off the line | Goalkeepers |
| **Percentile radar** | Player vs peers, with a dashed coral **league median** | Player, compare |
| **Flickstat Grade** | 0–100 percentile within role and competition; tiers below | Player, hub |
| **Momentum Tide** | The flow of a match over time, with goal flashes | Match |
| **xG bar / xG curve** | Chance quality per side | Match |
| **Pass network** | Average positions and passing links | Match, team |
| **Pressing Zones / Press Height** | Where and how high a team presses | Team |
| **Foul DNA** | A matrix of who fouls whom, and where | Team |
| **Goal Timing / Season Trajectory** | When goals come; how a season has unfolded | Team |
| **Season Player Comparison (scatter)** | About 350 players on axes you pick | Hub |
| **Weekly Kings** | Five weekly awards, each with a thumbnail chart | Hub |
| **Golden Boot Race** | Top-scorer race | Hub |

---

## 6. Data, metrics and credibility

### Sources

**Credited publicly:** Transfermarkt, WhoScored, Understat, TheSportsDB. The footer reads *"Data sourced from Transfermarkt, WhoScored, Understat & TheSportsDB."*

**Also used:**
- The official Fantasy Premier League API, for prices, ownership, availability and manager squads.
- YouTube, for highlight rails.
- A live match-event feed and a further shot/xG provider for the World Cup and UCL.

### Computed in-house

Metrics such as progressive passes, PPDA and defensive actions are **computed from raw event data**, not copied from one provider. Per `public/llms.txt`, FlickStat's pages are a primary source for those derived numbers. This is a real point of difference.

### Flickstat Grade

A percentile **within the player's role and competition**.

| Tier | Score | Letter | Colour |
|---|---|---|---|
| Elite | ≥ 90 | S | `#F5C518` (gold) |
| Excellent | ≥ 78 | A | `#5CD08F` |
| Strong | ≥ 62 | B | `#56B6E8` |
| Solid | ≥ 45 | C | `#9AA7B2` |
| Contributor | < 45 | D | `#7C8696` |

### Honesty rules built into the product

Reflect these in any copy:

- **Too few peers, no grade.** *"Grading someone against the wrong peers, or against four of them, would be worse than not grading them at all."*
- **Low-minute players are excluded from per-90 percentiles**, *"so per-90 percentiles stay honest for low-sample players."*
- **Missing values show as an em dash (—), never as 0.**
- **Accuracy is invited:** *"Spotted a mistake? We take data accuracy seriously."* and a **"Report a data issue"** button.

### Glossary

Use these terms correctly, and spell them out once for general audiences:

| Term | Meaning |
|---|---|
| **xG** | Expected goals, the quality of a chance (0–1) |
| **npxG** | Non-penalty xG |
| **per 90** | Per 90 minutes played |
| **PPDA** | Passes allowed per defensive action, a measure of pressing intensity |
| **Progressive pass** | A pass that moves the ball meaningfully toward goal |
| **FDR** | Fixture difficulty rating, 1–5 |
| **GW** | Gameweek |
| **DefCon** | FPL's defensive-contribution points |
| **Chips** | FPL chips, e.g. Wildcard, Bench Boost |

---

## 7. Audience

### What the project states

- *"Built for football nerds who want deeper insight than a box score."* (README)
- *"Visuals that end debates in group chats and make your mates go 'where did you find that?'"* (About)
- *"Designed for mobile-first consumption."* (About)
- *"Mobile users in Europe (primary), South America and global."* This is from the legacy Lens brief. It is still consistent with the product: English-language coverage of the Premier League and LaLiga.

No demographic data exists in the repo: no age, gender or income figures. **Don't invent any.**

### Personas

These are inferred from what the product does and how it is used.

1. **The group-chat analyst** (the core persona).
   - Watches every weekend and argues about it all week.
   - Wants a visual that wins the argument, and wants to share it.
   - Lives on their phone.
   - Served by: shot maps, Compare, radars, the "Save image" export and deep links.
2. **The FPL manager.**
   - Thinks in gameweeks, deadlines and £0.1m.
   - Wants to know who to bring in, whether a player's form is real, and what the fixtures look like.
   - Served by: `/fantasy/team`, the dossier, replacements, the FDR strips and the FPL panel on player pages.
3. **The data-curious fan.**
   - Knows what xG is, or wants to.
   - Enjoys exploring scatters, per-90 toggles and percentile bars.
   - Served by: the season scatter, advanced stats and Flickstat Grades.
4. **The football content creator.**
   - Posts graphics on X, Instagram or Reddit.
   - Served by: 3× PNG exports with a clean watermark, and stable deep links.
5. **The arrival from a shared link** (secondary).
   - Lands on one card from someone else's share.
   - Needs to *get it in five seconds*. This is why the arrival ring and the clear card titles exist.

### Jobs to be done

Phrase marketing around these:
- *Understand the match I just watched.*
- *Win the argument.*
- *Make my transfer.*
- *Find something nobody else has noticed.*
- *Share something that makes me look smart.*

### Not the audience

- Bettors.
- Professional scouts or clubs needing pro tooling.
- People who want minute-by-minute live scores.
- Readers looking for transfer gossip or news.

---

## 8. Positioning

**Statement (▸ Guidance, built from the team's own words):**
For football fans who want more than the box score, FlickStat is the free, mobile-first analytics site that turns every match into visuals you can *feel* and share, with numbers computed from the raw events and an honest approach to what they mean.

### The five pillars

Every campaign should lean on at least one:

1. **Beautiful.** Data storytelling, glassy dark cards, and "feel the data".
2. **Deep.** Beyond the box score: xG, per-90, PPDA, pass networks, computed in-house.
3. **Honest.** "Suggestions, never predictions", no grade without enough peers, and errors invited.
4. **Shareable.** Built to end debates in group chats; every chart exports.
5. **Free and mobile-first.** No paywall, no clutter, installable.

### Claims and competitors

- No competitor is named anywhere in the codebase.
- **Don't make comparative claims about named products** ("better than X").
- **Don't claim "first", "only" or "most accurate"** without evidence the team supplies.

---

## 9. Voice and tone

**Personality.** The knowledgeable mate at the pub, not the TV pundit. Confident, a little wry, precise with numbers, and honest about uncertainty. Never shouty.

### Principles

| Do | Don't |
|---|---|
| Short, punchy, sentence-case headlines: "Two players, one decision" | Title Case Everything or ALL-CAPS headlines (caps are for mono micro-labels only) |
| Football language: fixtures, kick-off, clean sheet, mates, gameweek | "Soccer", American spellings, "game" for "match" in UK contexts |
| Wit that respects the reader: "Full-time whistle... but no match here" | Memes, "insane", "🔥🔥🔥", clickbait |
| Plain explanation of the failure: "Your team is fine — we just couldn't read it." | Blaming the user, vague "Something went wrong" |
| Say exactly what to do: "the ID is the number in your team's URL" | Jargon without help |
| "Suggestions" and "what the data says" | "Guaranteed", "lock", "can't-miss", or any betting language |
| Specific numbers, with units | Rounded hype ("thousands of stats") without a source |

### Mechanics

- **Language:** British English throughout: colour, favourite, analyse, visualisation, programme, centre.
- **The tagline:** *Stats that hit different.* Keep the full stop.
- **Headlines:** sentence case. They usually have no full stop, unless it is the tagline or a deliberate statement.
- **Missing numbers:** an em dash (—). Positive deltas carry an explicit **+**. Negative deltas use a true minus sign, **−** (U+2212), not a hyphen.
- **FPL prices:** **£6.5m**. Changes: **+0.3** / **−0.2**.
- **Separators:** a middle dot · in compact metadata, e.g. "Form Guide · Last 5", "player · team · position".
- **Section labels:** uppercase mono micro-labels (see §12), e.g. `FIXTURES`, `TOP PERFORMERS · BY POSITION`.

### Naming

| Write | Not |
|---|---|
| **FlickStat** (brand, in prose) | Flickstat, Flick Stat, FLICKSTAT (in prose), Lens |
| `flickstat` (only as the wordmark lockup) | — |
| **Flickstat Grade(s)**, the feature, exactly as the UI renders it (28 uses, consistent) | FlickStat Grade (it would not match screenshots) |
| **Fantasy Premier League** / **FPL** | "fantasy football" when you mean FPL specifically |
| Premier League, LaLiga | EPL in public copy (fine in code), "La Liga" in new copy |

On LaLiga: the league styles itself **LaLiga**. The site currently says "La Liga" in places; prefer **LaLiga** in new marketing.

### Real UI copy that shows the voice

Reuse its rhythm:

- "Stats that hit different."
- "Fantasy, decided by data" / "Suggestions, never predictions."
- "Two players, one decision"
- "Your Mini-League Won't See This Coming."
- "Fantasy Premier League didn't answer" / "Your team is fine — we just couldn't read it."
- "FPL doesn't recognise that team ID" / "It is almost always a digit out — the ID is the number in your team's URL."
- "Full-time whistle... but no match here"
- "Not enough minutes yet"
- "No standout performers this week yet."
- "Make it yours" / "We'll open FlickStat on your league every time."
- "Get the FlickStat app" / "Add to your home screen for the best experience" / "Install App"
- "Send link" / "Save image" / "Link copied"
- "Spotted a mistake? We take data accuracy seriously."
- "Clinical finishers, line-breakers, duel winners & more — tap to open the scatter plot"

---

## 10. Logo and wordmark

### The monogram (primary mark)

- **Form:** a lowercase geometric-sans **"f"** overlapped by a lowercase **"s"**. The "s" sits across the f's crossbar and stem. The strokes are monoline, with flat terminals.
- **Colours,** sampled from the files:

  | Part | Colour |
  |---|---|
  | "f" | coral **`#FF4D2D`** |
  | "s", dark-ground version | cream **`#F0EADC`** |
  | "s", light-ground version | ink **`#17151A`** (renders about `#141418`) |
  | App-icon tile | **`#202020`** |

- **App-icon detail:** the icon adds a soft drop shadow or glow behind the letters.
- **Files** (all 1000×1000 PNG; there is no SVG master yet):

  | File | Use |
  |---|---|
  | `public/logo.png` | Transparent; cream "s", for dark grounds |
  | `public/logo-light.png` | Transparent; ink "s", for light grounds |
  | `public/icon.png` | Mark on a `#202020` square tile: PWA, Apple, social avatar |
  | `public/icon-192.png` | 192 px tile |
  | `app/favicon.ico` | 32 px and 48 px |
  | `public/icon.jpeg`, `public/apple-icon.jpeg` | JPEG copies of the tile; not referenced |

- **Padding:** the glyphs fill only about 33% of the canvas. The bounding box is about x 332–660, y 328–672 (roughly 328 × 344 px).
  - In the header the PNG is drawn at 38 × 38 px, so the *visible* mark is about 13 px.
  - When placing the mark in an asset, **crop to the glyph box first**, then size it.
- **How the header swaps it:** pure CSS, with no JS. `logo.png` is `dark:block hidden` and `logo-light.png` is `dark:hidden block`.
- **About the two corals.**
  - The logo's coral `#FF4D2D` and the UI accent `#FF4F38` are the same brand colour rendered twice.
  - Use **`#FF4F38`** for everything you draw.
  - **Don't recolour the logo files**, and don't sample the PNG for the brand hex.
- **Rules for the mark:**
  - **Clear space** (▸ Guidance): at least the height of the "s" on all sides.
  - **Minimum size** (▸ Guidance): 16 px visible glyph height on screen; 24 px for anything printed or compressed (social avatars).
  - **Allowed grounds:** `#1A1819`, `#202020`, `#0A0A0A` and `#242122` with the cream version; `#FAF8F5` and `#FFFFFF` with the ink version.
  - **On photos:** place it on a dark scrim of at least 60% opacity.
  - **Never:**
    - recolour the "f" in a league or team colour;
    - put the mark on coral;
    - outline, stretch, rotate or add 3D;
    - separate the letters;
    - add a gradient;
    - set the cream version on a light ground.

▸ **Guidance:** commission a vector (SVG) master of the monogram before producing print or large-format work. The PNGs are not enough above about 600 px.

### The text wordmark

- **Lockup:** `flick` + `stat` set solid, all lowercase.
  - `flick` is coral `#FF4F38`.
  - `stat` is ink: `#FFFFFF` on dark (sometimes `rgba(255,255,255,0.85)`), `#17151A` on light.
- **Type:** Geist, weight **900 (Black)**, `tracking-tight` (−0.025em).
- **Sizes in use:**

  | Place | Size |
  |---|---|
  | Hub hero | 22 px mobile, 28 px desktop |
  | Footer | 14 px |
  | Loading screen | 22 / 28 px, followed by the tagline at 12–13 px, ink at 30% |
  | Export watermark | 13 px, reading `flickstat.com` (`.com` in the ink colour) |
  | OG footer | 16 px, weight 800 |

- **Stadium-hoarding variant** (on the FPL pitch only): `FLICK` in ink at 50% plus `STAT` in coral, Geist Mono 10.5 px, weight 700, letter-spacing 2.2 px, uppercase.
- **Never:** title case ("FlickStat") in the wordmark lockup; a space between the halves; reversing which half is coral.

---

## 11. Colour system

Source of truth: `frontend/app/globals.css`.

When writing code, consume colours through their Tailwind classes (`bg-accent`, `text-league-primary`, `border-league-hairline`), never hardcoded hex. Hex literals are only acceptable where CSS variables can't reach: `<canvas>`, Satori OG images, exported images. Even there, keep them in sync with the values below.

### 11.1 Core brand

| Role | Hex | Token / class | Notes |
|---|---|---|---|
| **Electric Coral** (brand accent) | **`#FF4F38`** | `--color-accent` → `bg-accent`, `text-accent` | Same in both themes |
| Coral, muted | `#FF4F3844` (about 27% alpha) | `--color-accent-muted` | Soft fills |
| Coral, hover/pressed | `#E0432F` | (literal) | Darker step, e.g. carousel arrows on hover |
| Coral, light tint | `#FF7B5C` | (literal) | Disabled custom cursor; a usable lighter tint |
| Coral, pale | `#FFD5CE` | (literal) | Stroke round a goal dot |
| Coral glow | `rgba(255,79,56,0.8)` → `0.16` | (literal) | Conic border-glow; chip glow `0 0 20px rgba(255,79,56,.16)` |
| Logo "f" (artwork only) | `#FF4D2D` | — | Never use for new drawing |
| Logo cream "s" (artwork only) | `#F0EADC` | — | Belongs to the mark |
| Icon tile / browser chrome | `#202020` | `viewport.themeColor`, manifest `theme_color` | |

**Coral in practice:**
- The `flick` half of the wordmark.
- Active navigation: `text-accent bg-accent/[0.08]`.
- The "404".
- Primary and soft CTAs.
- Key passes.
- Goals on shot maps without team colour.
- The dashed league-median line on radars.
- Section headers on World Cup player pages.
- The PWA banner's top bar.
- The footer hairline (`via-accent/20`).
- The ring around a card opened from a share link.
- The FPL captain's armband (`bg-accent` with `#1A1819` text).

**Coral hue neighbours.** LaLiga coral `#FF4B44`, Premier League pink `#E90052` and Bundesliga red `#DF0000` sit right beside FlickStat coral.
- On LaLiga-themed assets, the league primary is visually almost identical to the brand accent. That's fine: identity comes from LaLiga's black and white secondaries and its crest.
- ▸ Guidance: in FlickStat-level assets (not league assets), don't put Premier League pink or Bundesliga red next to coral.

### 11.2 Surfaces and text (themed)

| Role | Dark | Light | Token / class |
|---|---|---|---|
| Page background | **`#1A1819`** warm charcoal | **`#FAF8F5`** warm paper | `--fs-bg-primary` → `bg-bg-primary` |
| Card | `#242122` | `#FFFFFF` | `--fs-bg-card` → `bg-bg-card` |
| Elevated (inputs, menus, chips) | `#2E2B2C` | `#EDEAE3` | `--fs-bg-elevated` → `bg-bg-elevated` |
| Text, primary | `#FFFFFF` | `#17151A` | `--fs-text-primary` → `text-text-primary` |
| Text, secondary | `#A0A0B8` | `#6B6875` | `--fs-text-secondary` |
| Text, muted | `#606078` | `#9B98A3` | `--fs-text-muted` |
| Ink as an RGB triplet | `255, 255, 255` | `23, 21, 26` | `--fs-ink-rgb` |

**Temperature.**
- Backgrounds are *warm* neutrals (slightly red-brown).
- The dark-theme secondary and muted text are *cool lavender-greys*.
- That warm-ground, cool-text mix is part of the look. Keep it.

**The ink-alpha system.** This is the single most important pattern after coral.
- Most UI "greys" are *not* fixed colours. They are **primary ink at an opacity**: `text-text-primary/35`, `bg-text-primary/[0.018]`, `rgba(var(--fs-ink-rgb), 0.08)`. There are 491 inline uses of the `rgba` form alone.
- That is how one component inverts cleanly between themes.
- Common opacities:

  | Opacity | Use |
  |---|---|
  | 0.012–0.025 | Card fills, sheens |
  | 0.03–0.06 | Borders, dividers, skeleton blocks |
  | 0.08–0.16 | Chips, active fills, pitch lines |
  | 0.25–0.35 | Micro-labels |
  | 0.45–0.55 | Body-secondary |
  | 0.70–0.90 | Values and headings |

- ▸ Guidance: when generating assets, build greys the same way, as white or ink at an alpha over the ground, not as new grey hexes.

**Other fixed values:**
- `#0A0A0A`: background of player chart cards and OG canvases.
- `#0A0A0F`: background of team chart cards; also the manifest `background_color`.
- `#E8E8E8`: main text on those `#0A0A0A` chart cards.
- `#141418`: PWA banner (`/95`) and native `<option>` background.
- These stay dark in **both** themes.

**Native `<select>`:** light `#EDEAE3` background with `#17151A` text; dark `#2E2B2C` with `#FFFFFF`.

**shadcn neutrals** (`--background`, `--primary`, the oklch greys, `--chart-1..5` and so on) are **scaffolding** for the shadcn primitives. They are not brand colours. Ignore them for assets.

### 11.3 Semantic colours

| Meaning | Hex | Token / class |
|---|---|---|
| Win / positive / good | `#4CAF50` | `--color-result-win` → `bg-result-win` |
| Draw / caution / doubtful | `#FFC107` | `--color-result-draw` |
| Loss / negative / injured | `#F44336` | `--color-result-loss` |
| Good text (xG splits) | `#15803D` light / `#4ADE80` dark | literal |
| Bad text (xG splits) | `#B91C1C` light / `#F87171` dark | literal |
| Live indicator | Tailwind `emerald-400` / `green-400`, pulsing | — |

**Form chips (W/D/L).**
- Shape: 18 px squares (15 px compact), `rounded-[4px]`, letter in `rgba(0,0,0,0.6)` at weight 700, ordered oldest → newest.
- Colours:

  | Result | Hub version | Team pages version |
  |---|---|---|
  | W | `rgba(74,222,128,0.85)` | `#4ADE80` |
  | D | `rgba(160,160,170,0.5)` | `#FBBF24` |
  | L | `rgba(248,113,113,0.7)` | `#F87171` |

**Key-stat percentile tiles:** ≥80 `#4CAF50` · ≥60 `#8CC152` · ≥40 `#FFC107` · otherwise `#F4675C`.

**Radar percentile labels:** ≥80 `#5CA897` · ≥50 white at 55% · <50 `#C2605A`.

### 11.4 Data-viz palette

These are fixed. Reuse them so charts in marketing match the product.

**Shot outcomes** (`--color-shot-*`):

| Outcome | Colour | Notes |
|---|---|---|
| Goal | `#FF4F38` | Team colour where known; stroke `#FFD5CE` |
| Saved | `#4A90D9` | |
| Missed | `#606078` | Rendered `rgba(96,96,120,.55)` |
| Blocked | `#E8A838` | |
| Post | `#D4637A` | |
| Own goal | `#F4516C` | With a white × |

**Touch categories** (heatmap model):

| Category | Colour |
|---|---|
| Pass | `#4A90D9` |
| Carry | `#E8A838` |
| Shot | `#FF4F38` |
| Dribble | `#D4637A` |
| Defensive | `#4CAF50` |
| Other | `#A0A0B8` |

**Defensive actions:**

| Action | Colour | Shape |
|---|---|---|
| Tackle | `#D4637A` | Rotated plus (×) |
| Interception | `#4A90D9` | Diamond |
| Recovery | `#4CAF50` | Circle |
| Aerial | `#E8A838` | Triangle |
| Clearance | `#A0A0B8` | Arrow |

Won actions are filled at 0.65–0.75 opacity. Lost actions are hollow at 0.25–0.3.

**Pass map:**
- Completed passes in team colour (default `#5B9BE6`); key passes `#FF4F38`; failed passes `#8A8AA3`.
- Weights by layer:

  | Layer | Opacity | Width | Extra |
  |---|---|---|---|
  | Regular | 0.10 | 0.7 px | — |
  | Progressive | 0.30 | 1.0 px | — |
  | Key | 0.70 | 1.6 px | Glow, stdDev 2.5 |

**Heatmap ramp (zone grid):** `#2E8B3A → #8CC63F → #E6E236 → #F39C1E → #E0201B`, at stops 0 / .28 / .52 / .76 / 1.

**Heatmap ramp (touch, RGBA):**
- Stops: transparent → `30,60,20` → `80,140,30` → `170,200,40` → `235,220,55` → `245,170,45` → `235,90,35` → `195,25,25`.
- Positions: 0 / .08 / .22 / .40 / .55 / .72 / .86 / 1.
- Alpha rises from 0 to 255.

**Radar:**
- Polygon in team colour, radial fill from 0.25 to 0.06, with a soft blur glow.
- Rings white at 0.12, spokes 0.10.
- League median: a dashed `#FF4F38` line, dash `3 3.5`.

**Neutral for "no team colour":** `#9CA3AF` (World Cup); `#888888` in scatters.

### 11.5 FPL colours

| Element | Treatment |
|---|---|
| Fixture difficulty 1–2 | `bg-result-win/20` (green wash), text ink 80% |
| FDR 3 | `bg-result-draw/20` (amber wash), text ink 75% |
| FDR 4–5 | `bg-result-loss/20` (red wash), text ink 80% |
| Blank gameweek | ink 4% background, ink 30% text, shows "—" |
| FDR cell text | Geist Mono 10 px bold; HOME opponents UPPERCASE, away lowercase; finished fixtures at 45% opacity |
| Price change | `text-result-win` "+0.3" / `text-result-loss` "−0.2" |
| Points band | `bg-epl-green` `#00FF85` with `text-epl-purple` `#38003C`, mono black, tabular |
| Captain armband | 20 px coral circle, `#1A1819` mono 12 px black "C" |
| Status dots | Doubtful = draw amber; injured/suspended = loss red; unavailable = ink 40% |
| Form bars | `bg-league-primary`; negative = loss red at 60%; did-not-play = dashed outline |

FDR is deliberately collapsed to **three** washes, not five.

### 11.6 League palettes

**Fixed brand values.** These are the leagues' own marks and are identical in both themes.

| League | Colours |
|---|---|
| Premier League | Purple `#38003C` · Deep purple `#360D3A` · Pink `#E90052` · Neon mint `#00FF85` · Electric violet `#963CFF` |
| LaLiga | Coral `#FF4B44` · Black `#000000` |
| Serie A | Azzurro `#0032A0` · Energy cyan `#2DE2FF` · Blue `#0373FF` · Navy `#1A1659` · Red `#E5002B` · Green `#00B74F` |
| Bundesliga | Red `#DF0000` · Charcoal `#1F1F1F` |
| Ligue 1 | **Pending.** Falls back to FlickStat coral |

Tailwind classes follow the pattern `bg-epl-pink`, `text-laliga-coral`, `bg-seriea-azzurro`, `bg-bundesliga-red`.

**Theme scopes.** Put `.league-<slug>` on a wrapper and five tokens resolve for that league, including the dark-mode lifts.

| Slug | `primary` | `accent` | `secondary` | `ink` | `contrast` |
|---|---|---|---|---|---|
| `premier-league` light | `#38003C` | `#E90052` | `#00FF85` | `#360D3A` | `#FFFFFF` |
| `premier-league` **dark** | **`#963CFF`** | `#E90052` | `#00FF85` | **`#FFFFFF`** | `#FFFFFF` |
| `la-liga` light | `#FF4B44` | `#FF4B44` | `#000000` | `#000000` | `#FFFFFF` |
| `la-liga` **dark** | `#FF4B44` | `#FF4B44` | **`#FFFFFF`** | **`#FFFFFF`** | `#FFFFFF` |
| `serie-a` light | `#0032A0` | `#2DE2FF` | `#E5002B` | `#1A1659` | `#FFFFFF` |
| `serie-a` **dark** | **`#0373FF`** | `#2DE2FF` | `#E5002B` | **`#FFFFFF`** | `#FFFFFF` |
| `bundesliga` light | `#DF0000` | `#DF0000` | `#1F1F1F` | `#1F1F1F` | `#FFFFFF` |
| `bundesliga` **dark** | **`#FF2A2A`** | `#DF0000` | **`#FFFFFF`** | **`#FFFFFF`** | `#FFFFFF` |
| (unscoped fallback) | coral | coral | text-secondary | text-primary | `#FFFFFF` |

**What each token is for:**
- `primary`: fills and rules.
- `accent`: badges, active states, emphasis.
- `secondary`: a second chart series.
- `ink`: hairlines and wordmark-weight text.
- `contrast`: text sitting **on** `primary`.

**Why the dark lifts exist.** Several league marks are near-black and vanish on `#1A1819`. Each dark override swaps in **the palette's own lighter member**, never an invented hue. Do the same in generated assets.

**Derived surfaces.** Every scope gets these from its `primary`:

| Token | Value | Use |
|---|---|---|
| `--league-wash` | primary at 5% | Card or row wash |
| `--league-wash-lg` | primary at 10% | Hover and active |
| `--league-hairline` | primary at 22% | Borders |
| `--league-gradient` | `linear-gradient(135deg, primary, accent)` | |
| `--league-glow` | `radial-gradient(ellipse 75% 55% at 50% -12%, primary 14%, transparent 60%)` | Hero glow |

**How league colour appears in the product:**
- A 2 × 15 px `LeagueTick` before section labels.
- A `LeagueRule` hairline.
- The hub hero glow.
- The league **crest as a watermark**: 140 × 160 px at **4.5% opacity**, fading downward.
- The FPL panel's 2 px gradient rule and position pill.
- FPL form bars and the FPL pitch wash.

**Crests.** League crests live in `public/leagues/*.svg`; Ligue 1 has a `_white` dark-mode variant. In UI they render about 24–26 px tall.

### 11.7 World Cup 2026 palette (archive only)

Use only for World Cup archive content.

- `WC_THEME`: FIFA blue **`#0B5FFF`**, gold **`#F5C518`**, neutral `#5B6478`.
- **The hero "spark":** blue and gold radial glows, `rgba(11,95,255,0.16)` and `rgba(245,197,24,0.09)` in dark mode, lower in light mode. Gold is used for "2026", the champions line, the Final card and the Elite grade tier.
- **United 2026 bid palette:** green `#3CAC3B`, Hermes blue `#2A398D`, torch red `#E61D25`, light grey `#D1D4D1`, dark heather `#474A4A`. It drives the WC ticker gradient `linear-gradient(90deg, #E61D2524, #3CAC3B1f 38%, #2A398D26 72%, #E61D2524)`.
- **Host colours:** Canada `#C5281C`, USA `#1F2742` (must be lifted), Mexico `#00933B`.

### 11.8 Other fixed gradients

| Gradient | Values | Where |
|---|---|---|
| Leagues fixtures ticker | `#2B2A6B → #4A3A7A → #6D3A6B` (indigo → plum) under `bg-black/45` | Fixtures ticker |
| UCL archive navy | `#0A1F4D → #091641 → #050B22` | UCL archive |
| Turf pitch (heatmaps) | `linear-gradient(180deg, #16372A, #123024 50%, #16372A)` | Heatmaps; zone grid uses `#173A26`; token `--color-bg-pitch: #1A472A` |
| Beams background (default) | Light `#1D73C9 #1D2BC9 #391DC9 #561DC9`; dark `#5AD8F2 #5A99F2 #5A5AF2 #8C5AF2` | Decorative |
| Beams on `/fpl` | Light `#38003C #E90052 #963CFF #360D3A`; dark `#963CFF #E90052 #00FF85` | `/fpl` |

### 11.9 Team colours

Club and nation colours come from the database and are used as **chart marks and washes, never as stat text**.

**`lightenIfVisible(hex)`** (`lib/utils/match-colors.ts`) keeps them legible:
- It computes WCAG luminance. Anything between **0.12 and 0.30** is kept as it is.
- A colour that is too dark is lightened in HSL steps of 0.03, up to L 0.75, until it reaches 0.12.
- A colour that is too light is darkened, down to L 0.3, until it reaches 0.30 or less, which is about 3:1 against white.
- Hue and saturation are preserved.

**Home/away clashes.** If the two primaries are closer than an RGB distance of 100, the away side switches to its secondary. If that also clashes, away becomes `#FFD700`.

**Typical team washes:**

| Wash | Value |
|---|---|
| Row | `linear-gradient(90deg, ${colour}0c, transparent 50%)` |
| Card corner | `linear-gradient(135deg, ${colour}18, transparent 55%)` |
| Bottom rule | 2 px `linear-gradient(90deg, transparent, ${colour}33, transparent)` |

Hex alpha suffixes used most often: `0c` (5%), `18` (9%), `22` / `33` (13% / 20%), `55` (33%), `80` (50%).

**Text on a solid team colour.** Flip to black when BT.709 luminance is above 0.6.

### 11.10 Contrast

WCAG ratios, computed:

| Pair | Ratio | Verdict |
|---|---|---|
| Coral `#FF4F38` on `#1A1819` | **5.41** | ✅ Normal text (AA) |
| Coral on card `#242122` | 4.89 | ✅ Normal text (AA) |
| Coral on `#FAF8F5` | **3.08** | ⚠️ Large or bold text and UI marks only |
| White on coral | **3.27** | ⚠️ Large text only (≥ 19 px bold / 24 px) |
| `#1A1819` on coral | **5.41** | ✅ Use for small text on coral fills |
| White on `#1A1819` | 17.67 | ✅ |
| `#A0A0B8` on `#1A1819` | 6.91 | ✅ |
| `#606078` on `#1A1819` | 2.90 | ❌ Decorative or disabled only |
| `#17151A` on `#FAF8F5` | 17.10 | ✅ |
| `#6B6875` on `#FAF8F5` | 5.13 | ✅ |
| `#9B98A3` on `#FAF8F5` | 2.67 | ❌ Decorative only |
| Cream `#F0EADC` on `#202020` | 13.58 | ✅ |
| Premier League violet `#963CFF` on `#1A1819` | 3.69 | ⚠️ Large text and UI only |
| Premier League pink `#E90052` on `#1A1819` / `#FAF8F5` | 3.86 / 4.32 | ⚠️ |
| Mint `#00FF85` on purple `#38003C` | 12.68 | ✅ |
| Gold `#F5C518` on `#1A1819` | 10.84 | ✅ |
| Gold `#F5C518` on `#FAF8F5` | **1.54** | ❌ Never as text on light |
| Win green `#4CAF50` on `#FAF8F5` | 2.62 | ❌ As text on light, use `#15803D` |

▸ **Guidance:**
- Small text on a coral button should be `#1A1819`.
- The product's existing solid CTA uses white text at 14 px semibold, which only passes as large text. Don't copy that into small-type assets.
- In light mode, use coral for fills, icons, rules and large display type, not for body text.

### 11.11 Deprecated: never use

| Colour or file | Why |
|---|---|
| Cyan `#00E5FF` and the green heatmap palette in `lib/constants/colors.ts` | Dead file from the Lens era, imported nowhere |
| Lens gold `#D4AF37`, Lens cyan | Old brand (`docs/LENS_PROJECT_BRIEF.md`, `docs/FRONTEND_PLAN.md`) |
| `frontend/color.js` | A duplicate of the World Cup tokens. Use `globals.css` |
| The typo token `--color-world-cup-neautral-green` | Use `--color-world-cup-neutral-green` |

---

## 12. Typography

> **A new type system is defined but not yet adopted (December 2026).** The
> sixteen presets in [the typography system](#the-typography-system) below are
> the target. Everything after that subsection describes what the product
> ships *today*, which is still Geist and Geist Mono.

### The typography system

Three faces, sixteen presets, all in `app/globals.css` under
"FLICKSTAT TYPOGRAPHY SYSTEM". One class is the whole recipe: family, size,
line height, weight and tracking. Colour, spacing and layout stay with the
caller.

| Face | Role | Loaded as |
|---|---|---|
| **Space Grotesk** | Display: names, titles, headings | `--font-space-grotesk`, variable 300–700 |
| **DM Sans** | Body and interface: copy, labels, buttons, tabs | `--font-dm-sans`, variable 100–1000 |
| **Geist Mono** | Data: figures, scores, grades, eyebrows | `--font-geist-mono`, variable 100–900 (the existing config) |

| Preset | Mobile | Desktop (`md`, 768 px) | Weight | Tracking | Use for |
|---|---|---|---|---|---|
| `text-h1` | 24/30 | 32/36 | 700 | −0.035em | Player/team profile names, page titles |
| `text-title-large` | 20/26 | 24/30 | 700 | −0.03em | Large card titles, match-header team names |
| `text-title-medium` | 18/24 | 20/26 | 700 | −0.025em | Major section headings (shot map, fixtures, match stats) |
| `text-title-small` | 16/22 | 18/24 | 700 | −0.02em | Top-performer names, secondary card titles |
| `text-title-xs` | 16/22 | — | 600 | −0.015em | Compact card titles, comparison headings |
| `text-body-large` | 16/24 | — | 400 | 0 | Bios, long-form explanations |
| `text-body-medium` | 14/20 | — | 400 | 0 | General body; nationality, position, age |
| `text-body-small` | 12/18 | — | 400 | 0 | Club under a name, metadata, tooltips, captions |
| `text-label-medium` | 14/20 | — | 600 | −0.01em | Nav, primary buttons, names in lists and tables, main tabs |
| `text-label-small` | 12/16 | — | 600 | 0 | Filters, compact tabs, legends, secondary buttons |
| `text-stat-hero` | 40/40 | 56/56 | 700 | −0.05em | Match score, hero grade |
| `text-stat-large` | 26/30 | 32/36 | 700 | −0.04em | League position, headline goals / xG |
| `text-stat-medium` | 22/26 | 24/28 | 700 | −0.03em | Key-number and stat cards |
| `text-stat-small` | 16/20 | — | 600 | −0.015em | Grades, match-stat values, percentiles, possession |
| `text-stat-xs` | 12/16 | — | 500 | 0 | Standings numbers, minutes, chart axes |
| `text-eyebrow` | 10/14 | — | 600 | 0.12em | Section, competition and metric labels; **uppercase** |

Display presets are Space Grotesk, body and label presets DM Sans, and stat
presets plus the eyebrow Geist Mono. Every `text-stat-*` sets `tabular-nums`.
Sizes are px, written in the CSS as rem.

**Using them**

- **Overriding one property is safe in any order.** `font-bold`,
  `tracking-*`, `leading-*`, `font-mono`/`font-sans`, `normal-case` are
  emitted after the presets, so `font-bold text-stat-xs` is bold.
- **`cn()` knows the presets** (`lib/utils.ts`). A colour next to a preset
  keeps both, and a later preset replaces an earlier one. A new preset must be
  added to that list as well as to `globals.css`, or `cn()` treats it as a
  colour and drops it next to one.
- **Don't stack a preset with a stock size** (`text-sm`, `text-[24px]`). `cn()`
  keeps only the later one, and a stock size carries no family, weight or
  tracking.
- **Put `leading-*` after the preset inside `cn()`.** tailwind-merge treats a
  later font size, preset included, as replacing an earlier `leading-*`, the
  same as it does for `text-sm`.
- **Tailwind's numeric utilities replace the whole `font-variant-numeric`.**
  Add `slashed-zero` or `lining-nums` to a stat preset and `tabular-nums` is
  lost unless you add it too.
- **Leave spatially constrained viz text alone:** SVG and canvas labels,
  pitch markers, shirt numbers, heatmap and pass-network labels, W/D/L chips,
  and the wordmark keep their own sizing.

**Phase 1 state.** No production component uses the presets yet. Space
Grotesk and DM Sans load with `preload: false`, so nobody downloads them until
text uses them. Turn the preload on when the first production component
adopts them. Generic families are on interim names: `font-grotesk` (Space
Grotesk) and `font-body` (DM Sans). `font-display` and a DM Sans `font-sans`
would restyle live text today: `font-display` already sits, as a no-op, on
the "Standout Players" heading in `components/wc/wc-standout-grades-client.tsx`,
and `font-sans` is the site default. The specimen page is `/dev/typography`,
which runs in dev only and returns 404 in production.

### What ships today

| Role | Typeface | Notes |
|---|---|---|
| **Everything: headings, body, wordmark** | **Geist** (`--font-sans`, `--font-heading`) | Loaded via `next/font/google`. Available free on Google Fonts |
| **Data: numbers, labels, eyebrows** | **Geist Mono** (`font-mono`, 884 uses) | Pair with `tabular-nums` (186 uses) |
| Outfit | Loaded, but used only in 3 spots | Form-chip letters and pass-map chip labels. **Don't use it for new work.** The code comment calling Outfit the heading font is stale |
| Bebas Neue, Nunito | **Unused** | Files exist in `public/fonts/`, referenced nowhere |
| OG images (server) | `system-ui` | The Satori renderer can't load the brand fonts yet |

### Scale in the product

| Style | Recipe |
|---|---|
| Page title (h1) | Geist 26 px → 32 px desktop, **900 Black**, `tracking-tight`, ink 90% |
| Large display (OG) | 96 px, weight 900, letter-spacing −2 px |
| Section heading | 12 px, uppercase, `tracking-widest`, semibold, `text-text-muted` |
| **Mono eyebrow** | Geist Mono 11 px, uppercase, letter-spacing 2.5 px, ink 25% |
| **Mono micro-label** (the signature label) | Geist Mono **10 px bold, uppercase, letter-spacing 2 px, ink 35%** |
| Stat-row label | Mono 11 px bold uppercase, letter-spacing 1.5 px, ink 35% |
| Stat-row value | Mono 14 px semibold, tabular, ink 85% |
| Big stat | Mono 20 px Black, ink 85% |
| Body | Geist 13–14 px, ink 45–70% for secondary copy |
| Footer source credit | Mono 8 px uppercase, letter-spacing 1.5 px, ink 8% (decorative) |

**House rule:** no tiny text. Content is at least 12 px. The one exception is the `text-eyebrow` preset (Geist Mono 10 px/14 px, 600, uppercase, 0.12em tracking) for section, competition and metric labels; its weight, caps and tracking keep it legible, so it may carry meaning. Use the preset rather than hand-rolling a 10–11 px label. The code breaks this rule in places, so don't treat those places as precedent.

### Character of the type

- Heavy Black-weight Geist headlines with tight tracking.
- Small, airy, widely tracked uppercase mono labels at low opacity.
- Big mono numerals.

That contrast, *heavy sans headline versus whispered mono label*, is the typographic signature.

▸ **Guidance: scaling for 1080 px-wide marketing canvases.**

| Element | Recipe |
|---|---|
| Headline | Geist Black 72–96 px, tracking −2% to −3% |
| Hero numeral | Geist Mono Black 140–220 px, tabular |
| Eyebrow | Geist Mono Bold 22–26 px, uppercase, tracking 0.18–0.22em, ink 35–45% |
| Body | Geist Regular/Medium 28–32 px, ink 60–70% |

---

## 13. Shape, layout and surfaces

### Tokens

| Token | Value |
|---|---|
| `--radius-card` | **12 px**, the standard card radius |
| `--radius-badge` | 8 px |
| `--radius-pill` | 999 px |
| Other radii seen | 10 px (shadcn base), 11 px (tooltips), 14 px (FPL pitch frame), 24 px (OG inner panel), 4 px (form chips) |
| `--spacing-card-padding` | 16 px |
| `--spacing-card-gap` | 12 px |
| `--spacing-section-gap` | 32 px |
| Header height | 48 px mobile / 56 px desktop |
| Bottom nav height | 64 px |
| Ticker height | 40 px |

### The standard card

The "glass card" recipe:

```
rounded-[12px] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative
+ sheen: absolute top-0 left-0 right-1/2 bottom-1/2
         bg-gradient-to-br from-text-primary/[0.012] to-transparent
```

In plain terms: an almost invisible fill (about 2% ink), an almost invisible border (4% ink), and a faint diagonal sheen in the top-left quarter. **Restraint is the style.**

### Player chart card (on `#0A0A0A`)

- Fill: white at 1.8%.
- Border: white at 4.5%.
- Shadow: `inset 0 1px 0 rgba(255,255,255,0.03), 0 0 30px rgba(0,0,0,0.3)`.
- Sheen: 135° at 2.5%.

### Team-colour hero

Five layers:
1. Solid team colour.
2. A charcoal gradient over it, `rgba(10,10,15)` from 40% to 93% left → right.
3. A frost highlight, a radial white at 10% top-left.
4. Fractal-noise grain at 4% with `mix-blend-overlay`.
5. A 1 px bottom line in the team colour at 50%.

The border is the team colour at 16%, and the glow shadow `0 4px 32px ${c}20`.

### Glass chrome

| Surface | Recipe |
|---|---|
| Header | `bg-bg-primary/80 backdrop-blur-md`, bottom border `bg-elevated` |
| Bottom nav | `bg-bg-primary/90` |
| Share menu | `bg-black/85 backdrop-blur-sm`, `rounded-xl` |
| PWA banner | `#141418` at 95%, `backdrop-blur-xl`, `shadow-2xl shadow-black/40`, 2 px coral top bar (`from-accent/40 via-accent/60`) |

### Shadows and dividers

- Shadows are **rare**. The depth cues are inset 1 px top highlights, alpha borders and glows, not drop shadows.
- Dividers are ink at 3%, or a 1 px gradient hairline (`from-transparent via-accent/20 to-transparent`).

### Pills, chips and buttons

| Component | Recipe |
|---|---|
| Nav item, active | `rounded-full px-3.5 py-1.5 text-[13px] font-medium text-accent bg-accent/[0.08]` |
| Nav item, inactive | `text-text-secondary`, hover `bg-text-primary/[0.04]` |
| Filter chip | Inactive: ink 2% background, 5% border. Active: 8% background, 16% border |
| Mono pill | `h-9 rounded-full border-text-primary/10 bg-text-primary/[0.03] px-3.5 font-mono text-[10px] font-bold uppercase tracking-[1.5px]` |
| **Primary button** | `rounded-lg bg-accent px-4 py-2.5 text-[14px] font-semibold text-white` |
| Soft button | `rounded-full bg-accent/10 text-accent hover:bg-accent/20` (the 404 page) |
| Ghost button | `rounded-full bg-text-primary/[0.04] border-text-primary/[0.08] text-text-primary/50 text-[11px] font-bold` |
| Inverted button | `bg-text-primary text-bg-primary rounded-lg` (empty-state CTAs) |
| League CTA (the one exception to "league colour isn't for CTAs") | `RippleButton bg-league-primary px-8 py-3.5 font-semibold shadow-lg shadow-league-primary/25`, ripple `#00FF85` |

### Scroll strips

Horizontal filter rows fade at the edges with a **mask**, not an overlay: 24 px, easing over 220 ms, and only on the side where more content is hidden.

---

## 14. Iconography and imagery

### Icons

- **Mostly hand-drawn inline SVG:**
  - 24 × 24 viewBox (sometimes 16)
  - `stroke="currentColor"`, stroke width 1.5–2
  - round caps and joins
  - no fills
  - rendered at 12–20 px
- **Bottom nav:** 20 px, stroke 2; the active item is coral.
- **lucide-react**, sparingly, for about ten icons (Sun, Moon, Share2, Link2, Download, RotateCw, Lock, ChevronLeft, ChevronDown, Check), at 15–16 px with stroke 2.
- **Home and away venue icons** (`public/icons/home.svg`, `away.svg`): Material Symbols, a house and a plane taking off. Use them instead of "(H)" and "(A)".
- **Goal icon:** a 24-unit football at stroke 1.5.

▸ **Guidance for new icons:**
- Outline style, 1.5–2 px stroke at 24 px, round joins, a single colour inheriting `currentColor`.
- Use coral only for the active or selected state.
- No duotone, no filled glyph sets, no emoji-style icons.

### Emoji

Rare in the product: 🏆 on trophy cabinets, ⚽ on event rows, ★ for a "Banker" prediction, and ✓.

▸ Guidance: in marketing, use at most one emoji per post, and only ⚽, 📊 or ✓-type marks. Never use them as decoration chains.

### Imagery the product uses

- Player cutout photos.
- Club and league crests.
- Pitch diagrams.

The visuals *are* the data. There is no stock photography, no illustration style and no mascots.

▸ **Guidance:**
- The strongest marketing image is **a real FlickStat chart** (shot map, heatmap, radar) on its dark card. Use one before reaching for a photo.
- Player photos and club or league crests belong to third parties. They are used in the product to identify data. **Don't put them in paid ads or brand-level promos without the team confirming the rights.**
- Never add a crest to imply endorsement.

---

## 15. Motion

**Principle:** calm, quick and purposeful. Things *rise and settle*; nothing bounces for its own sake. Decorative motion is always switched off under `prefers-reduced-motion`.

### Motion in use

| Pattern | Values |
|---|---|
| Entrance (`.animate-fade-in`) | 0.4 s `ease-out`; from `opacity 0, translateY(8px)` |
| Stagger (`.stagger-children`) | 80 ms between items (0–400 ms) |
| UI transitions | Mostly 150–300 ms `ease-out` (`duration-300` is the most common), sometimes 500 ms |
| Data morph (radar) | 0.5 s `cubic-bezier(0.4, 0, 0.2, 1)` |
| Hover | `scale(1.02–1.03)`, `-translate-y-0.5`, chevron `translate-x-1`, `brightness-125` |
| Press | `scale(0.99)` for large CTAs, `0.95` / `0.90` for icons |
| Springs | Stiffness 300, damping 26 (cards); planned header-chip morph 520 / 42 |
| Ripple | 600 ms `ease-out`, scale to 2, fade, ripple at 30% opacity |
| Text loop | 0.3 s, y 20 → 0 → −20 |
| Split-flap board (`/fpl`) | 22 × 6 grid, about 1.2 s. Top flap `cubic-bezier(.55,.055,.675,.19)`, bottom flap `cubic-bezier(.33,1.55,.64,1)` (overshoots) |
| Ticker marquee | Linear, speed 32 (slows to 10 on hover), edge-masked |
| Border glow | Conic gradient, coral at 80%, rotates in 2.5 s linear (8 s on WC headers) |
| Shimmer (buttons) | 3 s linear sweep, white 0 → 5% → 0 |
| Share-arrival ring | 2 px coral outline, offset 4 px, fades over 1.6 s |
| Beams background | 30 blurred diagonal beams (−35° to −25°) drifting up; opacity 0.12–0.28, pulsing |
| Live dot | Tailwind `animate-ping`, green |

### Reduced motion

- Ripple, cursor and scroll-fade transitions are removed.
- The share ring appears without pulsing.
- The beams render one static frame.
- The maintenance dialog appears without travelling.

▸ **Guidance:**
- New motion should use `ease-out` (or `cubic-bezier(0.4, 0, 0.2, 1)`) at 150–400 ms for UI and up to about 1.6 s for loops.
- Entrances should travel no more than 8–12 px.
- Avoid elastic bounces, except where the metaphor is physical (the split-flap).

---

## 16. Loaders and loading states

### What exists

- **Skeletons** (`components/ui/skeleton.tsx`) are the primary loading pattern.
  - Blocks: `animate-pulse rounded bg-text-primary/[0.06]`. That is Tailwind's pulse: 2 s, `cubic-bezier(.4,0,.6,1)`, opacity 1 → 0.5 → 1.
  - `SkeletonCard` uses the **real card frame**, so nothing shifts when content arrives.
  - Section skeletons show the **real section title** and fake filter pills (`h-6 w-11 rounded-full`).
  - **There is no shimmer skeleton.** Don't add one.
- **Inline spinner:** a 20 px ring, `border-2 border-text-primary/10 border-t-text-primary/40 animate-spin` (1 s linear).
  - Neutral ink, **not coral**.
  - Search uses a 16 px variant; the share button uses a 14 px dashed SVG circle at 60%.
- **League-hub loading screen:** the `flickstat` wordmark (22 / 28 px Black), the tagline "Stats that hit different." at ink 30%, then skeleton sections.
- **Error and empty states:**
  - 404: a coral "404" with a soft coral pill CTA.
  - Match not found: a glass card with a mini pitch icon in a 64 px circle, a mono label, and "Full-time whistle... but no match here".
  - "Coming soon" placeholders: dashed borders, `border-dashed border-text-primary/[0.1] bg-text-primary/[0.012]`.

### ▸ Guidance: specification for a new brand loader

Any loader an agent generates must meet all of these:

| Spec | Requirement |
|---|---|
| **Sizes** | 16, 20, 24 (inline) · 32, 48 (section) · 96–128 (full-page or splash) |
| **Colour** | Ink parts use `currentColor` (or ink at 10–40% alpha). **Exactly one** coral `#FF4F38` element, the thing your eye follows |
| **Ground** | Transparent. Must read on `#1A1819`, `#FAF8F5` and `#0A0A0A` |
| **Loop** | 1.2–1.6 s, seamless, `ease-in-out` (or linear for pure rotation) |
| **Reduced motion** | A meaningful **static** frame, e.g. the complete monogram at full opacity. No pulse |
| **Format** | Inline SVG + CSS keyframes first (≤ 5 KB). Lottie only if the team asks. No GIF |
| **Text** | None by default. On splash screens, the wordmark plus the tagline at ink 30%, like the existing league loading screen |
| **Accessibility** | `role="status"` and an `aria-label` such as "Loading" |

**Concepts that fit the system**, in rough order of fit:

1. **xG dots.** Three circles of increasing size, as on a shot map, fade in one after another.
   - The first two are ink at 25–40%; the last and largest is **coral**, the goal.
   - This echoes the WC hub's mini-scatter pulse (2200 ms cycle, delays of 0 / 500 / 1000 ms).
2. **Monogram trace.**
   - The coral "f" draws on as a stroke, then the "s" draws in ink.
   - Hold for 300 ms, then fade and loop.
   - Static fallback: the finished mark.
3. **Pass line.**
   - A faint pitch outline (ink at 12–16%) with a single coral pass line tracing between two dots.
   - A nod to the pass map's coral key passes.
4. **Ring spinner, brand variant.**
   - The existing 20 px ring, with the moving arc in coral instead of ink at 40%.
   - Use only where a spinner is genuinely needed, e.g. on a button.

**Never:**
- multi-colour or rainbow loaders;
- league colours in a site-wide loader;
- a bouncing football clip-art;
- shimmer sweeps over skeletons;
- percentage counters that aren't backed by real progress.

### Skeleton rules for new screens

- Mirror the final layout exactly: same card frames, same titles.
- Blocks are ink at 6%, with the 2 s pulse.
- Rows are separated by ink at 3%.

---

## 17. Data-viz conventions

### Pitch styles

There are three. Don't mix them within one asset.

1. **Glass** (player charts): `#0A0A0A` background, white lines at 6–16%.
2. **Turf** (heatmaps): the dark green gradient `#16372A → #123024`, an inset shadow, lines at 18–25%, and a dashed halfway line (`6 4`).
3. **Ink-on-surface** (FPL pitch and match maps): ink lines at 4–14%, with an optional league-colour wash at 1.5–5.5% and faint mow stripes.

### Orientation

- **Full pitch:** horizontal, attacking **left → right**, aspect **105 : 68**.
- **Shot maps:** half pitch, labelled "Attack →".
- **FPL pitch:** goal at the top.
- **Formation pitch:** goal at the bottom.

### Shot markers

- Radius is `5 + √xG × 20` px (match map: `6 + …`).
- A "big chance" is xG ≥ 0.2.
- Draw the smallest first, so goals land on top.
- The selected shot is scaled × 1.22.

### Tooltips

- **Desktop:** dark glass, `rgba(8,8,12,0.94)` with `blur(14px)`, `rounded-[11px]`, border ink at 7%, shadow `0 8px 28px rgba(0,0,0,.6)`.
- **Mobile:** **a fixed info bar under the chart instead of a floating tooltip.**

### Axes (scatter)

| Element | Style |
|---|---|
| Ticks | Mono 9 px, weight 600, ink 45% |
| Titles | 9.5 px, weight 700, ink 55%, tracking 1.2 |
| Gridlines | Ink 4% |
| Average lines | Dashed `3 3`, ink 8% |

### Rules

- **Team colour** is for marks only.
- **Coral** is for the *one* thing that matters (key pass, goal, league median).
- **Missing data:** show an empty state, never a zero.

Full build guide: `frontend/visualization.md`.

---

## 18. Social and share assets

### Image export from a chart ("Save image")

- Rendered off-screen at **3× pixel ratio**, minimum width 420 px.
- Background is `#0A0A0A` for player charts, `#0A0A0F` for team charts, and `#1A1819` by default.
- **Header:** one context line, e.g. `player · team · position`, at 10 px uppercase, `tracking-widest`, semibold, muted.
- **Watermark** at bottom-left (`bottom-5 left-5`): `flickstat.com` at 13 px Black, `tracking-tight`, `flick` in coral and the rest in white.
- On phones it opens the native share sheet; on desktop it downloads a PNG.

### Link preview / OG images (1200 × 630)

Generated by Satori in `lib/og/frame.tsx` and `app/api/og/*`. Layout:

1. A `#0A0A0A` canvas with a 135° team-colour glow from the top-left (`${accent}30`).
2. An inset panel: 24 px inset, radius 24, border white at 6%, fill white at 1.8%.
3. **Footer:**
   - left: `flick` (coral) + `stat` (white 85%), 16 px weight 800, plus a mono eyebrow (11 px, tracking 2 px, white 28%);
   - right: `flickstat.com` (13 px, white 20%);
   - a **3 px bottom rule** in the team colour at 31%.
4. Content by type:

   | Card | Content |
   |---|---|
   | Player | Cutout photo; first name small; **surname 56 px / 900**; position · team; GOALS / NPXG / ASSISTS in mono |
   | Match | Two crests; score at 108 px |
   | Team | Crest and name |
   | Compare | Two photos and "vs", eyebrow "Head to head" |

### ▸ Guidance: social formats

Built on the OG system:

| Format | Size | Safe margin |
|---|---|---|
| Instagram / Threads feed | 1080 × 1350 (4:5) | 64 px |
| Stories / Reels / TikTok | 1080 × 1920 | 64 px sides, 220 px top and bottom (UI overlays) |
| X / LinkedIn | 1600 × 900 or 1200 × 675 | 48 px |
| Square | 1080 × 1080 | 64 px |
| OG / link preview | 1200 × 630 | 24 px inset panel (as built) |
| Profile avatar | 400 × 400+ | Use `icon.png`: the mark on `#202020` |

**Every social asset should have:**
- a dark ground (`#1A1819` or `#0A0A0A`);
- **one** real chart or one hero number as the focal point;
- an uppercase mono eyebrow (e.g. `ATTACKING KING · MATCHWEEK 7`);
- a Geist Black headline;
- the wordmark or `flickstat.com` bottom-left, as in the watermark (or bottom-right, as in OG; pick one per series);
- coral used once.

League-specific posts may add that league's `--league-glow` and its crest watermark at about 4.5%, the way the hub hero does.

---

## 19. Marketing context

### Facts

From `docs/BOT_PROTECTION.md`, live since 2026-08-28. They describe the pre-launch baseline, not a forecast.

**Traffic:**

| Measure | Value |
|---|---|
| Visitors per day (before bot filtering) | About 140 |
| Share of traffic that was automated | About **91%** |
| Visits with no referrer | About **97%** |
| Referred visitors over 12 months | **1,387** |
| Of which from social | **564 (41%)**, second only to search |
| From chatgpt.com, over 12 months | 19 |
| Pages per visitor | **1.29**, against a target above 2.5 |
| Bounce rate | **87%**, against a target of 50–60% |

**Channels and discovery:**
- Social shares come from X, Instagram, Reddit, Facebook and Slack, which fetch preview cards. **Preview cards matter.**
- AI crawlers are deliberately allowed: *"discovery matters more than data protection at this size."*
- `public/llms.txt` exists for AI assistants.
- Player, team and match pages carry JSON-LD structured data.
- The sitemap covers league hubs and player, team and match pages.

**Other:**
- **No marketing has been run so far.** In the doc's words, it is "a site running no marketing".
- Monetisation is Google AdSense, with no manual ad slots yet. No paywall.

### Calendar hooks

The product refreshes on these rhythms:
- **Matchdays:** Premier League and LaLiga weekends and midweeks. That means new match pages, shot maps, Momentum Tide.
- **Weekly:** "This Week's Top Performers", the five Kings. A natural weekly series.
- **FPL gameweek deadlines:** squad checks, replacements, FDR. FPL data refreshes nightly at 02:00 UTC.
- **Season arcs:** Golden Boot Race, xG over- and underperformers, Season Tiers, the January transfer window.
- **Season start:** 2026/27 began in August 2026.

### Content pillars

▸ Guidance, each mapped to a real feature:

1. **"The match, explained":** a shot map, xG bar or Momentum Tide from the weekend's big game.
2. **"Kings of the week":** the five weekly awards as a carousel.
3. **"Settle it":** Compare cards of two players everyone is arguing about.
4. **"FPL, decided by data":** fixture difficulty runs, replacement picks, price movers. Always "suggestions".
5. **"Hidden in the numbers":** xG overperformers, Foul DNA, pressing maps.
6. **"Behind the build":** the team's own story, as three university students. Authentic, never inflated.

### Guardrails

- **Every number in an asset must come from FlickStat data.** Cite the page. If you don't have the number, leave a clearly marked placeholder for the team to fill.
- **Affiliation:** keep "Not affiliated with the Premier League" in mind. Don't use league or FPL logos as the hero of an ad. Name FPL accurately; the `/fantasy` landing page deliberately carries no game brand name.
- **Only market what's live:** Premier League, LaLiga, FPL tools, search, compare, sharing, PWA.
  - **Don't promise** Serie A, Bundesliga, Ligue 1, live UCL, the league switcher, or predictions for league matches.
  - The World Cup and UCL are archives.
- **No betting angles. No "AI" claims.**
- **The privacy page doesn't yet cover everything sign-in stores.** It doesn't mention the FPL team ID, favourite league or club, or recent searches. Flag this to the team before running sign-up campaigns.

---

## 20. Recipes and pre-flight checklist

### Prompt block for image or design models

Paste this, then add the specific brief:

> Dark, minimal football-analytics aesthetic. Background warm charcoal #1A1819
> (or near-black #0A0A0A for chart panels). One accent colour only: electric
> coral #FF4F38, used sparingly on the single most important element. Text
> white, with secondary text in cool lavender-grey #A0A0B8. Ultra-subtle glass
> cards: 12px radius, ~2% white fill, ~4% white hairline border, faint top-left
> sheen, no heavy drop shadows. Headlines in Geist, Black weight, tight
> tracking; numbers and small uppercase labels in Geist Mono with wide letter
> spacing at low opacity. Real data visualisation as the hero: a football pitch
> drawn in thin white lines at 6–16% opacity, shot dots sized by xG, a single
> coral highlight. Lowercase "flickstat" wordmark with "flick" in coral and
> "stat" in white. No stock photos, no 3D, no neon gradients, no mascots, no
> emoji clutter, no league or club logos as decoration.

For light-theme variants, swap in a `#FAF8F5` ground, `#17151A` text, `#6B6875` secondary text, and an ink-alpha card fill. Use coral for fills and large type only.

### Recipe: weekly "King" social card (1080 × 1350)

1. Ground `#0A0A0A`, with a league glow (e.g. the Premier League in dark mode, `#963CFF` at 14%) behind the top third.
2. Eyebrow: `ATTACKING KING · MATCHWEEK 7` in Geist Mono Bold 24 px, tracking 0.2em, white 40%.
3. Player name: Geist Black 88 px. The surname is the large line; the first name is smaller above it, as on the OG card.
4. The real thumbnail chart from the hub, on a glass card.
5. Two or three stats in Geist Mono, tabular: value in white 85%, label in a 35% micro-label.
6. Footer: `flickstat.com` bottom-left; a 3 px bottom rule in the league primary.
7. Coral only on the key mark in the chart.

### Recipe: app icon or avatar

Use `public/icon.png` (the `#202020` tile) as it is. For new sizes, crop to the glyph box and centre it at about 55–60% of the tile, with the same soft glow. Don't redraw it.

### Recipe: email header

- 600 px wide, `#1A1819` ground.
- Wordmark at 28 px left-aligned, with 32 px padding.
- A 1 px `via-accent/20` hairline below it.
- Body on `#242122` cards. CTA: a coral button with `#1A1819` text, 16 px semibold, radius 10 px (`rounded-lg` in this project's config).

### Recipe: short video (Reel / TikTok)

- 1080 × 1920, dark ground. Open on the chart within 1 second.
- Entrances: 8–12 px rise, 0.4 s `ease-out`, staggered 80 ms.
- Shot dots pop in smallest-first, with the goal last in coral.
- End card: the monogram, then `flickstat.com`, then "Stats that hit different." at 30% ink.
- No stock music claims, no crests as hero.

### Pre-flight checklist

Run through this before handing anything over:

- [ ] Coral is `#FF4F38`, used once or twice, never as a large field
- [ ] Ground is `#1A1819`, `#0A0A0A` or `#FAF8F5`, not blue-black, not `#000`
- [ ] Fonts are Geist and Geist Mono only; numbers are tabular mono
- [ ] Wordmark is lowercase `flick`/`stat` with the coral on "flick"; prose says "FlickStat"
- [ ] Logo is unaltered, cropped to its glyph box, with clear space respected
- [ ] League colours appear only on league-specific content, with dark-mode lifts applied
- [ ] Contrast checked against §11.10: no small coral text on light, no small white text on coral, no gold on light
- [ ] Every number is real and traceable to a FlickStat page, or is a marked placeholder
- [ ] Nothing implies affiliation with a league, club or FPL; no betting or "AI" language
- [ ] Only live features are promoted (§19)
- [ ] British English, "football", sentence-case headlines; the tagline keeps its full stop
- [ ] Any motion has a reduced-motion static frame
- [ ] Works in both themes if it ships inside the app

---

## 21. Known inconsistencies: do not copy these

The code has stale spots. Don't treat them as brand guidance.

- **Scope claims that are out of date.** All of these still describe a *Premier League-only* or *World Cup* product:
  - `README.md` and `frontend/README.md`
  - the `public/manifest.json` description
  - the footer line "Advanced Premier League data visualisations"
  - the `/search` description
  - `public/llms.txt` (says the World Cup is the "current focus")
  - the root `layout.tsx` metadata ("Spain's title run")
  - the site-wide **`app/opengraph-image.tsx`**: every page without its own preview image unfurls as "World Cup 2026 — Spain Champions"

  The truth is in §3.
- **`frontend/CLAUDE.md`** says `/` is the World Cup hub and the Premier League is in cold storage. Both are no longer true.
- **The player OG card is hardcoded "EPL 2025/26".**
- **`globals.css` comments** say "Outfit (headings/body)". The real face is Geist.
- **FlickStat vs Flickstat:** the brand is written "FlickStat". The feature name "Flickstat Grade" is the only sanctioned lower-case-s form.
- **LaLiga vs La Liga:** the site mixes them. Prefer LaLiga in new work.
- **Fantasy branding:** `/fantasy` avoids naming the game, but `/fantasy/connect`, `/fantasy/team` and `/fpl` say "FPL" throughout.
- **Login subtitle** still pitches World Cup predictions ("Make your pre-match predictions and climb the leaderboard"), while onboarding is now about picking a league.
- **Share export in light mode:** the watermark's `stat` uses the theme's ink, so it may be dark-on-dark when exported from light mode. Exports should always use white ink on their dark ground.
- **`/fpl`** is an unlinked teaser whose "Analyse My Team" button does nothing yet.
- **The theme toggle** component exists but isn't rendered, so the site simply follows the operating system.
- **Team roles differ** between `/about` (canonical, used in §1) and `README.md`.
- **Dead or unused assets:** `lib/constants/colors.ts`, `frontend/color.js`, `public/fonts/` (Bebas Neue, Nunito), `public/icon.jpeg`, `public/apple-icon.jpeg`.

---

## 22. Source map

| Topic | File |
|---|---|
| All colour, spacing, radius tokens; league scopes; keyframes | `frontend/app/globals.css` |
| Fonts, metadata, theme provider, viewport `themeColor` | `frontend/app/layout.tsx` |
| League rules for code (use Tailwind classes, not hex) | `frontend/AGENTS.md` |
| Live leagues, crests, default league | `frontend/lib/constants/leagues.ts` |
| World Cup theme (`WC_THEME`) | `frontend/lib/constants/wc/index.ts` |
| Grade tiers and colours | `frontend/lib/utils/wc/grades.ts` |
| Team-colour lifting and clash logic | `frontend/lib/utils/match-colors.ts`, `lib/utils/compare-colours.ts` |
| Logo rendering | `frontend/components/layout/header.tsx`, `footer.tsx` |
| Logo and icon files | `frontend/public/logo.png`, `logo-light.png`, `icon.png`, `icon-192.png`, `app/favicon.ico` |
| League crests | `frontend/public/leagues/*.svg` |
| Skeletons and loaders | `frontend/components/ui/skeleton.tsx`, `app/**/loading.tsx` |
| Share export and watermark | `frontend/components/ui/shareable.tsx`, `components/ui/shared-card-arrival.tsx` |
| OG images | `frontend/lib/og/frame.tsx`, `app/api/og/*`, `app/opengraph-image.tsx` |
| Viz rules | `frontend/visualization.md`, `lib/utils/shot-map-view.ts`, `components/player/*` |
| FPL UI colours | `frontend/components/fantasy/fpl-fixture-pill.tsx`, `components/fantasy/cells.tsx` |
| Hub sections and copy | `frontend/app/leagues/[competition]/home-content.tsx`, `app/page.tsx` |
| Fantasy copy | `frontend/app/fantasy/page.tsx`, `components/fantasy/showcase/` |
| About and team | `frontend/app/about/page.tsx` |
| Traffic facts | `docs/BOT_PROTECTION.md` |
| Planned league switcher | `frontend/HUB_LEAGUE_SWITCHER_PLAN.md` (not started) |
| PWA | `frontend/public/manifest.json`, `public/sw.js`, `components/layout/pwa-install-banner.tsx` |
