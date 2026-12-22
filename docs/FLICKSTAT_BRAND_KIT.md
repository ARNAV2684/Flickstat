# FlickStat — Brand & Colour Kit

> Reference for marketing assets, social graphics and logo exploration.
> Every hex code in the colour sections is copied exactly from
> `frontend/app/globals.css`, which is the source of truth. If that file changes, update this one.
>
> Last synced with `globals.css`: 11 Nov 2026.

---

## 1. What FlickStat is

**FlickStat** is a free football analytics site at **[www.flickstat.com](https://www.flickstat.com)**.

**Tagline:** *Stats that hit different.*

FlickStat takes raw match data and turns it into visuals you can feel: shot maps that trace a striker's season, heatmaps that show a midfielder's engine, pass networks that expose a team's DNA. It is built mobile-first, with no paywalls and no clutter. It's for fans who want more than a box score, and the visuals are meant to settle arguments in group chats.

### Why it exists (in the team's own words)
> "Every platform we found gave us tables, numbers, and CSV exports — useful, sure, but soulless.
> Nobody was doing what we wanted: taking raw match data and turning it into something you *feel*.
> The kind of visuals that end debates in group chats and make your mates go 'where did you find that?'"

FlickStat started as a passion project by three university students "who care way too much about both football and clean UI", and it still is one.

### What's on the site
| Area | What it offers |
|---|---|
| **2026 FIFA World Cup hub** (currently the homepage) | Live scores, "did you know" facts, top performers, golden boot race, all 12 groups, the full knockout bracket, every nation's squad and World Cup history, player pages with trophy cabinets for 48 legends, a prediction-game leaderboard, and a player-comparison tool |
| **Premier League 2025/26** (archived) | League table, results, season stat leaders, and full player, team and match analysis |
| **League hubs** | Premier League and LaLiga are live. Serie A, Bundesliga and Ligue 1 are planned |
| **Match analysis** | Shot maps, xG, momentum, formations, pass networks, defensive actions, pressing (PPDA) |
| **Player profiles** | Heatmaps, shot maps, pass maps, radar charts, percentile ranks |
| **Team analytics** | Pass networks, pressing zones, goal timing |

### What makes it different
- **Metrics computed in-house** from raw event data (progressive passes, PPDA, defensive actions), not copied from a single provider.
- **Multiple sources stitched together:** Transfermarkt, WhoScored, Understat, TheSportsDB, plus a live match-event feed during tournaments.
- **Data storytelling over spreadsheets:** visuals come first, tables come second.
- **Free and installable:** works as a phone app (PWA).

### Brand personality
| Is | Isn't |
|---|---|
| Nerdy but fun, a fan talking to fans | Corporate or "enterprise analytics" |
| Confident and punchy ("hit different") | Hype-y or clickbait |
| Premium, calm, crafted | Loud, busy, neon overload |
| Data-honest: real numbers, never invented | Gambling or betting-adjacent |

### The team
- **Mohammed Azeem**, Co-Founder & Product Lead
- **Arnav Gupta**, Co-Founder & Backend Engineer
- **Vedant Narang**, Co-Founder & Frontend Engineer

Contact: flickstat@gmail.com

---

## 2. Current logo

The current mark is a lowercase **"fs" monogram**. The **f** is in Electric Coral, and its crossbar runs into an overlapping **s**. The letterforms are a clean geometric sans with a thin, even stroke.

| File | Use | f colour | s colour | Background |
|---|---|---|---|---|
| `frontend/public/logo.png` | Dark theme header | coral | cream | transparent |
| `frontend/public/logo-light.png` | Light theme header | coral | near-black | transparent |
| `frontend/public/icon.png` | App icon / favicon source | coral | cream | `#202020` |

Colours **sampled from the logo PNGs** (they are raster files, so these were measured, not taken from a token):

| Part | Sampled hex | Closest token |
|---|---|---|
| "f" (coral) | `#FF4D2D` | `--color-accent` `#FF4F38`. Slightly off; new logo work should use `#FF4F38` |
| "s" on dark (cream) | `#F7EBDF` | No token yet, but an official brand colour (see 3.3) |
| "s" on light (ink) | `#17151A` | `--fs-text-primary` (light) `#17151A`, an exact match |
| App icon background | `#202020` | `themeColor` in `app/layout.tsx`. Not in `globals.css` |

The text wordmark on the About page reads **flick** in the accent colour and **stat** in the primary text colour, set in heavy weight (`font-black`) with tight tracking and written in lowercase.

---

## 3. Core brand colours

### 3.1 Brand accent: Electric Coral
The single brand colour. It stays the same in light and dark themes.

| Token | Hex | Notes |
|---|---|---|
| `--color-accent` | **`#FF4F38`** | Electric Coral, the primary brand colour |
| `--color-accent-muted` | **`#FF4F3844`** | Coral at ~27% opacity (8-digit hex, alpha `44`) |

Glow and wash patterns used in the UI:
- About page ambient glow: `linear-gradient(to bottom, #FF4F3812 0%, #FF4F3806 40%, transparent 70%)`
- Border glow fallback: `rgba(255, 79, 56, 0.8)`

### 3.2 Graphite (fixed neutral)
| Token | Hex | Notes |
|---|---|---|
| `--color-graphite` | **`#030303`** | Same in both themes. Used under the league-switch loader overlay at 80% opacity |

> The comment in `globals.css` (and the frontend `CLAUDE.md`) calls graphite `#434343`, but the value in the file is **`#030303`**. Confirmed 11 Nov 2026: **`#030303` is the intended brand graphite**; the `#434343` comments are outdated.

### 3.3 Cream (logo and marketing neutral)
| Name | Hex | Notes |
|---|---|---|
| Cream | **`#F7EBDF`** | Official brand colour as of 11 Nov 2026. The logo's second colour on dark grounds, and the preferred "white" in marketing graphics. Not yet a token in `globals.css` |

Cream is warmer than `#FFFFFF`, which keeps coral + cream visibly apart from LaLiga's red + white. On light grounds its counterpart is ink `#17151A`.

---

## 4. Theme palettes (UI surfaces & text)

FlickStat has two themes. **Dark is the original, signature look**, so lead with it in marketing. Light mode is a warm, paper-like alternative.

### 4.1 Dark theme (`.dark`), the signature look
| Role | Token | Hex |
|---|---|---|
| Page background | `--fs-bg-primary` | **`#1A1819`** |
| Card background | `--fs-bg-card` | **`#242122`** |
| Elevated surface | `--fs-bg-elevated` | **`#2e2b2c`** |
| Primary text | `--fs-text-primary` | **`#FFFFFF`** |
| Secondary text | `--fs-text-secondary` | **`#A0A0B8`** |
| Muted text | `--fs-text-muted` | **`#606078`** |
| Ink (RGB triplet) | `--fs-ink-rgb` | `255, 255, 255` |

The dark backgrounds are a **warm near-black** with a faint red-brown undertone, not a cool blue-black. The text greys lean slightly **cool lavender**. That warm-ground, cool-text contrast is part of the look.

### 4.2 Light theme (`:root`)
| Role | Token | Hex |
|---|---|---|
| Page background | `--fs-bg-primary` | **`#FAF8F5`** (warm off-white) |
| Card background | `--fs-bg-card` | **`#FFFFFF`** |
| Elevated surface | `--fs-bg-elevated` | **`#EDEAE3`** |
| Primary text | `--fs-text-primary` | **`#17151A`** |
| Secondary text | `--fs-text-secondary` | **`#6B6875`** |
| Muted text | `--fs-text-muted` | **`#9B98A3`** |
| Ink (RGB triplet) | `--fs-ink-rgb` | `23, 21, 26` |

### 4.3 Native dropdown colours (literal values)
| Theme | Background | Text |
|---|---|---|
| Light | `#EDEAE3` | `#17151A` |
| Dark | `#2E2B2C` | `#FFFFFF` |

### 4.4 Pitch
| Token | Hex |
|---|---|
| `--color-bg-pitch` | **`#1a472a`** (deep pitch green, same in both themes) |

---

## 5. Data-visualisation colours

These colours carry meaning on the site, so keep the meaning when you reuse them in graphics.

### 5.1 Shot map
| Outcome | Token | Hex |
|---|---|---|
| Goal | `--color-shot-goal` | **`#FF4F38`** (the brand coral) |
| Saved | `--color-shot-saved` | **`#4A90D9`** |
| Missed | `--color-shot-missed` | **`#606078`** |
| Blocked | `--color-shot-blocked` | **`#E8A838`** |
| Hit the post | `--color-shot-post` | **`#D4637A`** |

### 5.2 Match result (form guide W/D/L)
| Result | Token | Hex |
|---|---|---|
| Win | `--color-result-win` | **`#4CAF50`** |
| Draw | `--color-result-draw` | **`#FFC107`** |
| Loss | `--color-result-loss` | **`#F44336`** |

---

## 6. Competition palettes

These belong to the leagues and FIFA, not to FlickStat. Use them only when an asset is about that competition, and **never as part of the FlickStat logo itself**. They are the official values from each league's brand guidelines.

### 6.1 Premier League
| Token | Hex | Name |
|---|---|---|
| `--color-epl-purple` | **`#38003c`** | Valentino purple |
| `--color-epl-purple-deep` | **`#360d3a`** | Deep purple |
| `--color-epl-pink` | **`#e90052`** | Razzmatazz pink |
| `--color-epl-green` | **`#00ff85`** | Neon mint |
| `--color-epl-violet` | **`#963cff`** | Electric violet |

### 6.2 LaLiga
| Token | Hex | Name |
|---|---|---|
| `--color-laliga-coral` | **`#FF4B44`** | LaLiga coral red |
| `--color-laliga-black` | **`#000000`** | Wordmark black |

> Note: LaLiga coral `#FF4B44` is very close to FlickStat coral `#FF4F38`. On LaLiga content, separate the FlickStat brand some other way (logo placement, the cream/ink "s") so the two don't blur together.

### 6.3 Serie A
| Token | Hex | Name |
|---|---|---|
| `--color-seriea-azzurro` | **`#0032A0`** | Azzurro blue |
| `--color-seriea-cyan` | **`#2DE2FF`** | Energy blue |
| `--color-seriea-blue` | **`#0373FF`** | Gradient blue |
| `--color-seriea-navy` | **`#1A1659`** | Navy |
| `--color-seriea-red` | **`#E5002B`** | Italian red |
| `--color-seriea-green` | **`#00B74F`** | Italian green |

### 6.4 Bundesliga
| Token | Hex | Name |
|---|---|---|
| `--color-bundesliga-red` | **`#DF0000`** | Bundesliga red |
| `--color-bundesliga-charcoal` | **`#1F1F1F`** | Charcoal |

### 6.5 Ligue 1
Palette not added yet. Until it is, Ligue 1 falls back to FlickStat coral `#FF4F38`.

### 6.6 League theme roles (how the UI re-skins per league)
Each league maps onto five roles. In dark mode, near-black brand colours are swapped for a lighter colour from the same palette so they stay readable.

| League | Mode | primary | accent | secondary | ink | contrast |
|---|---|---|---|---|---|---|
| Default / fallback | both | `#FF4F38` | `#FF4F38` | theme secondary text | theme primary text | `#FFFFFF` |
| Premier League | light | `#38003c` | `#e90052` | `#00ff85` | `#360d3a` | `#ffffff` |
| Premier League | dark | `#963cff` | `#e90052` | `#00ff85` | `#ffffff` | `#ffffff` |
| LaLiga | light | `#FF4B44` | `#FF4B44` | `#000000` | `#000000` | `#FFFFFF` |
| LaLiga | dark | `#FF4B44` | `#FF4B44` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |
| Serie A | light | `#0032A0` | `#2DE2FF` | `#E5002B` | `#1A1659` | `#FFFFFF` |
| Serie A | dark | `#0373FF` | `#2DE2FF` | `#E5002B` | `#FFFFFF` | `#FFFFFF` |
| Bundesliga | light | `#DF0000` | `#DF0000` | `#1F1F1F` | `#1F1F1F` | `#FFFFFF` |
| Bundesliga | dark | `#FF2A2A` | `#DF0000` | `#FFFFFF` | `#FFFFFF` | `#FFFFFF` |

Derived surfaces are mixed from the league's primary colour: wash at 5%, stronger wash at 10%, hairline borders at 22%, and a hero glow at 14% opacity. There is also a `135deg` gradient from primary to accent.

### 6.7 FIFA World Cup 2026
From `globals.css`:

| Token | Hex |
|---|---|
| `--color-world-cup-neutral-green` | **`#3CAC3B`** |
| `--color-world-cup-hermes` | **`#2A398D`** |
| `--color-world-cup-torch-red` | **`#E61D25`** |
| `--color-world-cup-light-gray` | **`#D1D4D1`** |
| `--color-world-cup-dark-heather` | **`#474A4A`** |
| `--color-world-cup-country-jamaica` | **`#009B3A`** |
| `--color-world-cup-country-england` | **`#DA291C`** |
| `--color-world-cup-country-spain` | **`#F1BF00`** |
| `--color-world-cup-country-france` | **`#002654`** |
| `--color-world-cup-country-argentina` | **`#74ACDF`** |

(`--color-world-cup-neautral-green` is a misspelt duplicate of `#3CAC3B` and can be ignored.)

World Cup hero glow (`--wc-hero-glow`), FIFA blue plus gold radial washes:
- Light: `rgba(11,95,255,0.07)` + `rgba(245,197,24,0.05)`
- Dark: `rgba(11,95,255,0.16)` + `rgba(245,197,24,0.09)`

Those two RGB values are the World Cup accent pair, defined as hex in `frontend/lib/constants/wc/index.ts` (outside `globals.css`): **FIFA blue `#0B5FFF`** and **gold `#F5C518`**, with a neutral fallback of `#5B6478`.

---

## 7. Typography

| Role | Typeface | Notes |
|---|---|---|
| Headings & body | **Geist** (Google Fonts) | Primary sans (`--font-sans`) |
| Data labels, stats, micro-labels | **Geist Mono** | Stack falls back to SF Mono, Fira Code, Cascadia Code |
| Occasional display | **Outfit** | Loaded and used in a few spots |

Typographic style: heavy weights with tight tracking for the wordmark and big numbers, and small uppercase mono labels for data. The site has a rule against tiny text: content stays at **12px or larger**. The one exception is the `text-eyebrow` preset (Geist Mono 10px, semibold, uppercase, 0.12em tracking) for section, competition and metric labels; its weight, caps and tracking keep it legible at that size.

---

## 8. Shape, texture & motion

- **Corner radius:** cards `12px`, badges `8px`, pills fully rounded (`999px`).
- **Cards:** ultra-subtle glass, white at about 2% opacity with hairline borders at about 4–5%, plus a faint diagonal sheen in the top-left corner.
- **Colour as light, not paint:** team, league and nation colours appear as very low-opacity gradient washes (about 5%) and soft radial glows behind heroes, rarely as solid blocks.
- **Motion:** gentle fade-and-rise entrances (8px, 0.4s) staggered 80ms apart, a slow rotating conic "border glow" in coral, and a soft shimmer sweep. Everything respects reduced-motion settings.

---

## 9. Quick-copy palette

```
BRAND
Electric Coral (accent) ........ #FF4F38
Coral muted (27% alpha) ........ #FF4F3844
Graphite ....................... #030303
Cream (logo + marketing) ....... #F7EBDF
Ink (cream's light-mode pair) .. #17151A
App icon background ............ #202020

DARK THEME
Background ..................... #1A1819
Card ........................... #242122
Elevated ....................... #2e2b2c
Text primary ................... #FFFFFF
Text secondary ................. #A0A0B8
Text muted ..................... #606078

LIGHT THEME
Background ..................... #FAF8F5
Card ........................... #FFFFFF
Elevated ....................... #EDEAE3
Text primary ................... #17151A
Text secondary ................. #6B6875
Text muted ..................... #9B98A3

PITCH .......................... #1a472a

SHOT MAP
Goal #FF4F38 · Saved #4A90D9 · Missed #606078 · Blocked #E8A838 · Post #D4637A

RESULTS
Win #4CAF50 · Draw #FFC107 · Loss #F44336
```

---

## 10. Notes for logo ideation

What a new mark should keep or consider:

1. **Coral `#FF4F38` is the brand.** It is the one colour that never changes between themes, and it's also the "goal" colour on shot maps, so coral already means "the moment that matters".
2. **It must work on both grounds:** the warm near-black `#1A1819` and the warm off-white `#FAF8F5`. The current logo handles this by swapping only the "s" (cream on dark, ink `#17151A` on light) while the coral "f" stays fixed.
3. **It must survive small sizes:** favicon (32/48px), a 38px header slot, and the PWA app icon (192px and 512px, maskable, so keep the mark inside the safe zone).
4. **Stay neutral of league colours.** The UI re-skins itself in Premier League purple, LaLiga red, Serie A blue and so on, so the FlickStat mark must hold up next to all of them. LaLiga's `#FF4B44` is the closest clash.
5. **Themes worth exploring:** the "flick" (a quick touch, a flick-on, a flick through stats), data points and shot dots, pitch geometry, the f + s monogram, and "hit different" energy.
6. **Avoid:** gambling or betting cues, official league or FIFA marks, and cool tech-blue as a primary colour (the old cyan `#00E5FF` in `lib/constants/colors.ts` is a legacy value and is no longer the brand).

---

## 11. Marketing brief

Decisions confirmed by the team on 11 Nov 2026. Items marked *proposed* are suggestions that still need sign-off.

### 11.1 Audience
| Segment | What they want from FlickStat | What to show them |
|---|---|---|
| **Group-chat fans** | A visual that wins the argument | One clear graphic, one punchy line, instantly readable on a phone |
| **FPL / fantasy players** | An edge on this week's transfer or captain call | Form, xG, shot maps, player comparisons, timed to the gameweek deadline |
| **Stats nerds / analysts** | Depth and honest method | Pass networks, PPDA, percentile radars, with the metric named and the source credited |

Content creators are not a target segment for now.

### 11.2 Channels
| Channel | Formats | Logo use |
|---|---|---|
| **Website** | Header (38px slot), favicon, PWA icon, OG share images | Symbol in header; symbol on `#202020` tile for icons |
| **X / Twitter** | 16:9 and 1:1 stat graphics, reply graphics | Circular avatar (symbol only, keep it inside the circle); watermark on every graphic |
| **Instagram** | 4:5 posts, carousels, 9:16 stories and reel covers | Symbol avatar; watermark; wordmark on the last carousel slide |
| **Short video** (Reels, Shorts, TikTok) | 9:16, under 30s | Short logo sting at the end; watermark kept clear of the platform UI zones (top 15%, bottom 25%) |

Reddit is not a priority channel for now.

### 11.3 Voice: witty but clean
- Confident one-liners and light banter. The graphic makes the argument; the caption lands it.
- Minimal emoji (none or one). No slang pile-ups, no all-caps hype, no clickbait ("You won't BELIEVE...").
- Name the metric and never invent or round up a number.
- No betting language: no odds, tips, "locks" or "bankers".
- Write to one fan, as a fan. "We" is the three of us, not a company.

| Do | Don't |
|---|---|
| "11 shots. 0.4 xG. That's not bad luck, that's bad shots." | "🚨🚨 HE'S FINISHED 😭😭 #EPL #Football #Stats" |
| "Your midfield isn't tired. It's outnumbered. Here's the pass map." | "Our proprietary analytics platform reveals key insights." |

### 11.4 Name
- **In the logo and wordmark:** `flickstat`, all lowercase.
- **In sentences:** `FlickStat`, one word, capital F and S. Never "Flick Stat", "Flickstat" or "FLICKSTAT".
- **What "flick" means:** both readings, on purpose. A football flick (the quick touch, the flick-on, flair) and flicking through stats (fast, swipeable, mobile-first). Brand work should let both readings live and not explain either.

### 11.5 Positioning against alternatives
| They are | FlickStat is |
|---|---|
| **FBref / Understat:** deep but table-first, built for desktop | Visual-first and phone-first. Same depth, with a picture before the table |
| **Opta / StatsBomb style:** professional, corporate, analyst-facing | Fan-facing and free, with a voice |
| **Football X stat pages:** one-off graphics in one creator's house style | A whole site behind every graphic. Each visual links to a page the fan can explore |

Live-score apps (FotMob, SofaScore) are not the comparison FlickStat is trying to win.

Visually, that means avoiding: spreadsheet greys, corporate navy, dense multi-panel "dashboard" posts, and the pitch-green-plus-white look that most stat pages share.

### 11.6 Imagery
- **Lead with FlickStat's own data visuals.** They are the product and the differentiator.
- **Player photos are in scope.** The team is responsible for rights on every photo used; keep a note of the source and licence per image. Editorial agency photos are generally not licensed for promotional use.
- Treat photos the brand way: cut-out or duotone on the dark ground `#1A1819`, with coral as the only accent. The data visual stays the hero and the photo supports it.
- Club crests, league logos and FIFA marks belong to their owners. Never place them inside or locked up with the FlickStat logo.

### 11.7 Watermark and credit (*proposed*)
There was no rule, so this is a starting spec:
- **What:** symbol + `flickstat.com` in Geist Mono, lowercase.
- **Where:** bottom-right corner, inset 4% of the graphic's shorter side. Move to bottom-left only if data sits there.
- **Size:** symbol height about 4% of the graphic's shorter side, never under 24px.
- **Colour:** cream `#F7EBDF` at 70% opacity on dark grounds, ink `#17151A` at 70% on light grounds. The coral part of the symbol stays coral at full opacity.
- **Video:** keep it on screen throughout, outside the platform UI zones, and end on the full logo.
- Never place the watermark over data points or faces.

### 11.8 Open items
- Social handles for X, Instagram and video channels (not recorded here yet).
- Add cream `#F7EBDF` to `globals.css` as a token, and fix the outdated graphite comment.
- Hashtag policy and posting cadence.
- Logo: the current "fs" mark is felt to be **not distinctive** and to carry **no football or data feel**. Exploration covers three routes: an evolved fs monogram, a fresh symbol, and a wordmark-led option.
