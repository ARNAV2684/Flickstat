# Visualization Build Guide

Lessons, patterns, and rules extracted from building the Touch Heatmap card. Follow these on every future visualization (pass map, defensive actions map, progressive pass map, etc.) to avoid repeating mistakes.

---

## 1. WhoScored Coordinate System (CRITICAL)

**Mistake:** Assumed WhoScored y-axis follows screen convention (0 = top/left, 100 = bottom/right). Salah (right winger) rendered on the left side of the pitch.

**Reality:**
- `x`: 0 = own goal line, 100 = opponent goal line (matches screen left-to-right with "attack →")
- `y`: 0 = RIGHT side of pitch, 100 = LEFT side of pitch (INVERTED from screen convention)

**Rule:** Every place that maps a WS y-coordinate to screen space must flip it:
- Canvas rendering: `row = 19 - (grid_y / 5)` (for a 20-row grid)
- Tap/click → WS conversion: `wsY = 100 - (screenYPercent)`
- Zone classification: `flippedY = 100 - y` before checking left/right

**How to verify:** Check a known winger (Salah = right wing, Rashford = left wing). Their heatmap blob must appear on the correct side. Always verify with a real player after any coordinate work.

---

## 2. Canvas Resolution Must Be Fixed

**Mistake:** Set canvas `width`/`height` from `getBoundingClientRect()` on every paint. When the user pinch-zoomed on mobile, the bounding rect changed, the canvas re-rendered at a different resolution, and the heatmap visually shifted/distorted.

**Fix:** Use a fixed canvas resolution (e.g., 840x544) set once. Let CSS (`width: 100%; height: 100%`) handle display scaling. The canvas pixel buffer never changes regardless of zoom level.

**Rule:** Never derive canvas `.width` / `.height` from runtime layout measurements. Pick a fixed resolution that's 2x the expected CSS size for sharpness, and keep it constant.

```ts
// Good
const CANVAS_W = 840;
const CANVAS_H = 544;
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;

// Bad — changes with zoom
const rect = canvas.getBoundingClientRect();
canvas.width = rect.width * dpr;
canvas.height = rect.height * dpr;
```

---

## 3. Blur Bleeds Outside Boundaries — Always Clip

**Mistake:** Applied CSS-style `ctx.filter = "blur(16px)"` to smooth the heatmap grid, but the blur bled 16px past the pitch outline in every direction, painting colour outside the field.

**Fix:** Before drawing the blurred layer, set a clip region matching the pitch rectangle:

```ts
ctx.save();
ctx.beginPath();
ctx.rect(padX, padY, pitchW, pitchH);
ctx.clip();
ctx.filter = "blur(16px)";
ctx.drawImage(offscreen, 0, 0);
ctx.restore();
```

**Rule:** Any visualization that uses blur, glow, or shadow effects on a canvas MUST clip to the container boundary first. This applies to pass maps (arrow glow), shot maps (impact radius), etc.

---

## 4. Normalisation — Use Percentile Ceiling, Not Raw Max

**Mistake:** Normalised cell intensity as `count / max`. One outlier cell (Bruno's corner spot, 57 touches) set the max so high that central zones (20-26 touches) appeared nearly invisible.

**Fix:** Use 95th percentile as the ceiling, then apply sqrt compression:

```ts
const sorted = counts.sort((a, b) => a - b);
const p95 = sorted[Math.floor(sorted.length * 0.95)];
const ceiling = Math.max(p95, 1);
const capped = Math.min(count / ceiling, 1.0);
const norm = Math.sqrt(capped); // sqrt compresses: 0.25→0.50, 0.5→0.71
```

**Why both steps:**
- Percentile ceiling prevents one outlier from washing out the rest
- Sqrt compression lifts mid-range values so moderate-activity zones are clearly visible

**Rule:** For any density/count-based visualisation, never use raw max. Use percentile ceiling (p95 default) + sqrt compression. Adjust the percentile if the data distribution warrants it.

---

## 5. Zone Labels — Use Abbreviations on Mobile

**Mistake:** Displayed full zone names ("Left half-space") in a compact header stat. Text truncated to "Left hal..." breaking the UI.

**Fix:** Created a `ZoneInfo` interface with both `full` and `abbr` fields. Header uses `abbr` (e.g., "LHS", "RW", "CM"), detail panel uses `full`.

**Rule:** Any text that appears in a compact/summary area must have a short form. Define both at the source (the classification function), not at the display layer. This prevents every consumer from independently truncating.

---

## 6. Mobile-First Architecture Decisions

**Mistake (avoided):** Almost built client-side point rendering with thousands of DOM elements or individual canvas dots, which would have killed mobile performance.

**Correct approach (Option A):** Server pre-computes a 20x20 grid via Supabase RPC. Client receives ~400 cells max, paints them as rectangles, applies blur. Interaction (tap) uses a separate lightweight touch-events array.

**Rule for all visualisations:**
- Heavy aggregation (counting, grouping, percentiles) → do it server-side in SQL/RPC
- Client receives pre-shaped data, renders with Canvas (not SVG/DOM for dense data)
- SVG is fine for overlays (pitch lines, arrows) — use `pointer-events: none`
- Keep DOM element count low: no individual `<div>` per data point
- Filter changes → new server call for pre-aggregated data, not client-side reprocessing of raw events

---

## 7. Pitch Drawing — SVG Overlay, Not Canvas

**Mistake (avoided):** Could have drawn pitch lines on the canvas, making them scale with the heatmap blur and lose crispness.

**Correct approach:** Canvas handles only the heatmap (raster data). A separate SVG with `pointer-events: none` sits on top for pitch markings. This keeps lines vector-crisp at any zoom level.

**Rule:** Separate data layers (Canvas) from annotation layers (SVG). The SVG viewBox should match the logical coordinate space (e.g., `0 0 680 440`), and `preserveAspectRatio="none"` stretches it to fill the container.

---

## 8. Interaction Pattern — Fixed Info Bar, Not Floating Tooltip

**Mistake (avoided):** Floating tooltips on mobile are problematic — they get clipped by viewport edges, fight with scroll, and the user's finger covers them.

**Correct approach:** Tap anywhere on the pitch → find nearest event within threshold (15 WS units) → display details in a fixed info bar below the pitch. Clear on filter change.

**Rule:** For mobile-first interactive visualisations, always use a fixed panel (below or above the viz) for detail-on-demand. Never use floating tooltips or popovers.

---

## 9. Aspect Ratio — Use Real Pitch Proportions

A football pitch is 105m x 68m. The aspect ratio is `105:68` (≈ 1.544).

```css
aspect-ratio: 105 / 68;
```

**Rule:** Always use this ratio for any full-pitch visualisation. For half-pitch (shot maps), use `52.5:68` or the appropriate crop. Never eyeball it.

---

## 10. Glassmorphism Pitch Style (Pass Map)

The pass map introduced a second pitch style — glassmorphism — distinct from the heatmap's green-themed pitch.

### Visual Recipe

```
Container:
  background: rgba(255,255,255,0.018)        — nearly transparent
  border: 1px solid rgba(255,255,255,0.045)  — barely visible edge
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.03), 0 0 30px rgba(0,0,0,0.3)

Glass sheen (top-left highlight):
  absolute div, w-1/2 h-1/2, pointer-events-none
  background: linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)

Glass tint (team colour):
  SVG <linearGradient> x1=0.6 y1=0 x2=0.2 y2=1
  stop 0%: team colour at 0.035 opacity
  stop 100%: team colour at 0.008 opacity
  Applied as a full-size <rect> fill inside the SVG

Pitch lines: ultra-subtle WHITE, not green
  Outline:        rgba(255,255,255,0.045), strokeWidth 1.2
  Centre line:    rgba(255,255,255,0.035), strokeWidth 1
  Centre circle:  rgba(255,255,255,0.03),  strokeWidth 0.8
  Penalty areas:  rgba(255,255,255,0.035), strokeWidth 0.8
  Six-yard boxes: rgba(255,255,255,0.03),  strokeWidth 0.8
  Penalty arcs:   rgba(255,255,255,0.025), strokeWidth 0.8
  Goals:          rgba(255,255,255,0.08),  strokeWidth 1.4
  Goal posts:     rgba(255,255,255,0.12),  strokeWidth 1.5
```

### Card Background

Glassmorphism cards use `#0a0a0a` (near-black), not the heatmap's `#080f09` (greenish dark). This keeps the glass pitch neutral so team-coloured arrows pop.

### Team-Colour Arrows (3-layer system)

Passes are rendered in team `colour_primary` at different intensities:

| Layer | Type | Opacity (All view) | Opacity (filtered) | Stroke | Glow |
|-------|------|-------------------|-------------------|--------|------|
| Bottom | Regular passes | 0.10 | 0.35 | 0.7px | No |
| Middle | Progressive passes | 0.30 | 0.55 | 1.0px | No |
| Top | Key passes | 0.70 | 0.80 | 1.6px | Yes — `feGaussianBlur stdDeviation=2.5` |

Arrow markers (arrowheads) also use team colour at matching intensity.
Origin dots (small circles at pass start) shown for progressive + key passes only (not regular — too many).

### Filter Behaviour

| Filter | Shows | Visual |
|--------|-------|--------|
| All passes | All 3 layers at different intensities | Natural hierarchy — regular faint, progressive medium, key bright |
| Progressive | Only `is_progressive = true` | Medium brightness, no glow |
| Key passes | Only `is_key_pass = true` | Full brightness + glow |

**Key design decision:** "All" view filters to `outcome = 'Successful'` only. Unsuccessful passes are in the data but not rendered as arrows.

### Filter Pills — Neutral Theme

Pass map pills use white-based styling (not green like heatmap):
- Active: `bg-white/[0.07] border-white/20 text-white/70`
- Inactive: `bg-transparent border-white/[0.08] text-white/25`

**Rule:** Match the pill theme to the card's colour scheme. Green cards get green pills. Glass/neutral cards get white pills.

---

## 11. SVG vs Canvas — When to Use Which

**Heatmap → Canvas.** Density grid with blur requires pixel-level control. Canvas handles blur, clip, offscreen compositing natively.

**Pass map → SVG.** Individual arrows with arrowhead markers, glow filters (`feGaussianBlur`), and team-colour styling are far easier in SVG. Arrow counts per player are manageable (500–1500 successful passes), and SVG keeps arrows vector-crisp at any zoom.

**Rule of thumb:**
- Density/grid data with blur → Canvas + SVG overlay for pitch lines
- Individual shapes/arrows/markers with filters → Pure SVG
- If element count exceeds ~2000 and each needs rendering → Canvas

---

## 12. Pass Map Data Flow (differs from Heatmap)

```
Server Component (page.tsx)
  └── getPlayerPasses(id)  → PassEvent[]  (all passes, up to 2500)
      Fields: x, y, end_x, end_y, minute, outcome, is_key_pass, is_progressive

Client Component ("use client")
  ├── passes array → filter client-side (no server re-fetch per filter)
  ├── Separate into: keyPasses / progressivePasses / regularPasses
  ├── Render 3 SVG <g> layers (regular → progressive → key)
  └── Tap → find nearest pass start point → fixed info bar below pitch
```

**Key difference from heatmap:** The heatmap re-fetches a server-aggregated grid per filter change (`get_player_heatmap_filtered`). The pass map does NOT — it loads all passes once and filters client-side, because we're showing individual arrows, not re-aggregating a density grid.

**Rule:** If a filter changes the shape of the data (aggregation), fetch server-side. If a filter just shows/hides items from the same flat list, filter client-side.

---

## 13. Team Colour Usage

Pass arrows, arrow markers, and the glass tint gradient all use `colour_primary` from the player's team record. This is passed as a prop (`teamColour`) to the component. Fallback is `#ffffff` if null.

**Rejected idea:** Using team colour for stat number text (header values like "308 passes"). Tested and reverted — white text is more readable across all team colours.

**Rule:** Team colour is for data visualisation elements (arrows, markers, tints) — NOT for text. Keep stat numbers white/default.

---

## 14. Player Header — Solid Team Colour Background

The player header uses `colour_primary` as a solid background (not a gradient).

**Light colour handling:** A luminance check (ITU-R BT.709) detects if the team colour is light (luminance > 0.6). If light (e.g., Tottenham white, Leeds yellow):
- All text flips to black (`text-black`, `text-black/70`, `text-black/50`)
- Borders become `border-black/10`
- Badge backgrounds become `bg-black/10`

```typescript
function isLightColour(hex: string): boolean {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luminance > 0.6;
}
```

**Rule:** Any component that uses team colour as a background MUST check luminance and flip text accordingly.

---

## 15. Colour Palette Consistency (use this only when mentioned in the prompt)

The heatmap uses a green-themed 5-stop gradient:

| Stop | Hex | RGB |
|------|---------|---------------|
| 0.00 | #071510 | (7, 21, 16) |
| 0.25 | #0d4a3a | (13, 74, 58) |
| 0.55 | #0e8a6a | (14, 138, 106) |
| 0.80 | #10c9a0 | (16, 201, 160) |
| 1.00 | #7fffd4 | (127, 255, 212)|

UI chrome colours: `#080f09` (card bg), `#071510` (info bar bg), `#1e4028` / `#2a5030` (borders/lines), `#4a8050` (muted text), `#e8f5ee` (primary text), `#86efac` / `#10c9a0` (accent text).

**Rule:** The heatmap's green palette is specific to heatmap cards. Pass maps use neutral glass styling (section 10). Match the palette to the card type.

---

## 16. Data Flow Patterns

### Pattern A: Server-aggregated grid (Heatmap)

```
Server Component (page.tsx)
  ├── getPlayerHeatmap(id)        → HeatmapCell[]     (pre-aggregated 20×20 grid)
  ├── getPlayerTouchEvents(id)    → TouchEvent[]       (individual events, max 2500)
  └── passes both as props to client component

Client Component ("use client")
  ├── initialCells → paint on mount (Canvas)
  ├── touchEvents  → used for tap interaction + header stats
  ├── filter change → supabase.rpc("get_player_heatmap_filtered") → new cells → repaint
  └── Canvas + SVG overlay for pitch lines
```

Use when: filters change the shape/aggregation of the data (different grid per filter).

### Pattern B: Flat event list, client-filtered (Pass Map)

```
Server Component (page.tsx)
  └── getPlayerPasses(id)  → PassEvent[]  (flat list, up to 2500)

Client Component ("use client")
  ├── passes → filter client-side by type (all/progressive/key)
  ├── Separate into layers → render SVG arrows
  ├── filter change → setState only, no server call
  └── Pure SVG (pitch lines + arrows in same SVG)
```

Use when: filters just show/hide items from the same list (no re-aggregation needed).

**Rule:** Pick the pattern based on whether a filter changes the data shape. Don't fetch server-side when client-side filtering suffices.

---

## 17. Defensive Actions Map

### Data source
- WhoScored events (`raw_whoscored_events_players`), y-axis flipped
- RPC: `get_player_defensive_actions(p_lens_player_id)` → flat list of `{x, y, event_type, outcome, minute}`
- 5 event types: `Tackle`, `Interception`, `BallRecovery`, `Aerial`, `Clearance`

### Data flow — Pattern B (client-side filtering)
- Loaded once via RPC, filtered client-side per pill selection
- No server re-fetch per filter — same flat list, show/hide by `event_type`

### Position gating
| Position | Condition |
|---|---|
| Defender | Always show |
| Midfielder | `totalDefensive >= 30` |
| Forward | `totalDefensive >= 20` |
| Goalkeeper | Never show |

Where `totalDefensive = tackles + interceptions + recoveries + aerials + clearances` (from `PlayerEventStats`, checked before RPC call).

### Rendering — SVG shapes
Full-pitch horizontal view (not half-pitch). Each action type has a unique shape and muted colour:

| Type | Shape | Colour |
|---|---|---|
| Tackle | × cross | Terracotta `#C2605A` |
| Interception | Diamond | Slate blue `#7A8ABF` |
| Ball Recovery | Circle | Muted sage `#5CA897` |
| Aerial | Chevron ∧ | Warm bronze `#B89E5C` |
| Clearance | Capsule ─ | Steel teal `#6A9EAF` |

Won/successful actions: filled, higher opacity (0.65–0.75).
Lost/unsuccessful actions: hollow outline, lower opacity (0.25–0.30).

### Styling
- Glassmorphism container (same as pass map/shot map)
- Team-colour glass tint via SVG linearGradient
- Filter pills with inline shape icons matching their action type
- Stats row sourced from `PlayerEventStats` (no re-calculation)
- Tiny "Won ●/ Lost ○" outcome hint at bottom

### Interaction — tap info bar
- Tap/click on any marker to select the nearest action within ~6 WS-unit radius
- Info bar shows: event type with shape icon, minute, outcome (Won in green / Lost in red), zone
- Zone classification (full pitch): Own Box (≤17), Defensive Third (≤33), Middle Third (≤67), Attacking Third (≤83), Opponent Box (>83)
- Tap empty space to deselect; switching filters clears selection
- Reverse coordinate mapping: screen → viewBox → WhoScored coords, then nearest-neighbour search

### Coordinate mapping
```
toSvgX(wsX) = PAD + (wsX / 100) * PITCH_W
toSvgY(wsY) = PAD + ((100 - wsY) / 100) * PITCH_H   // y-axis flip

// Reverse (for tap interaction):
wsX = ((svgX - PAD) / PITCH_W) * 100
wsY = 100 - ((svgY - PAD) / PITCH_H) * 100
```

ViewBox: `360 × 234`, padding: 8px. Full-pitch aspect ratio.

---

## 18. Goalkeeper Report (3 Components)

Shown only when `positionCategory === "Goalkeeper"`. Three separate cards, each in its own glassmorphism box.

### Data source
- WhoScored events via `get_goalkeeper_events(p_lens_player_id)` RPC
- Returns: `{x, y, event_type, outcome, minute}`
- Event types: `Save`, `Claim`, `KeeperSweeper`, `Punch`, `KeeperPickup`, `Smother`
- **Note:** `SavedShot` is attributed to the shooter, not the keeper. Keeper saves use `event_type = 'Save'`.
- Single RPC call, filtered client-side per component

### Component 1: Save Locations (`gk-save-map.tsx`)
- **Goal mouth view** — front-on attacker's perspective (not pitch view)
- ViewBox `320 × 140`, goal frame with crossbar, posts, net mesh
- Zone dividers: left/centre/right thirds (dashed lines)
- **Save dots** = team colour with glow (same style as goal dots in shot map)
- **Goals conceded** = not yet implemented (Option B — would need cross-provider data linkage)
- Coordinate mapping: WhoScored `y` (42–58 range) maps to horizontal position across goal, flipped for attacker view
- Height uses seeded scatter: `Math.sin(i * 73.17) * 0.5 + 0.5` (WhoScored x is distance from goal line, not shot height)
- Tap interaction: info bar with minute + zone (Left/Centre/Right)

### Component 2: Action Breakdown (`gk-action-breakdown.tsx`)
- **Horizontal bar chart** — no RPC needed, uses existing `PlayerEventStats`
- Bars: Saves, Claims, Sweeper, Pickups, Punches, Smothers, Recoveries, Clearances
- Longest bar = 100% width, others proportional
- Muted colour palette (same as defensive map)
- Server component (no interactivity needed)

### Component 3: Sweeper Actions (`gk-sweeper-map.tsx`)
- **Full pitch view** with GK zone shading (left 20%)
- Sweeper dots in team colour with radius scaled by distance from average position
- **Average position marker**: concentric rings + "avg pos" label
- Tap interaction: info bar with minute, zone (6-Yard Box / Penalty Area / Defensive Third / Beyond Third), outcome
- WhoScored y-axis flip applied

### Page integration
- GK events fetched only when `positionCategory === "Goalkeeper"` (no wasted query for outfield players)
- Rendered after KeyStatsStrip, before shot map/heatmap/pass map (which are hidden for GKs anyway)

---

## Pre-Flight Checklist for New Visualisations

Before writing any code for the next visualisation card:

**Data & Coordinates**
- [ ] Confirm which data source (WhoScored events, Understat shots, or both)
- [ ] If WhoScored: flip y-axis (`y: 0 = right, 100 = left`) in EVERY coordinate mapping
- [ ] If Understat: coords are 0-1 range, y=0 is top — different from WS
- [ ] Write the Supabase RPC first, test with a known player (e.g., Bruno for passes, Salah for wing positioning)

**Rendering**
- [ ] Choose Canvas (density/blur) or SVG (individual shapes/arrows) — see section 11
- [ ] If Canvas: use fixed resolution (840×544), never layout-derived
- [ ] If Canvas + blur: clip to pitch boundary before drawing (section 3)
- [ ] If density data: use percentile normalisation, not raw max (section 4)
- [ ] Use `aspect-ratio: 105 / 68` for full pitch

**Styling**
- [ ] Choose pitch style: green-themed (heatmap) or glassmorphism (pass map) — don't mix
- [ ] If glassmorphism: use white pitch lines, neutral card bg `#0a0a0a`, glass tint with team colour
- [ ] If using team colour as background: add luminance check for text contrast (section 14)
- [ ] Team colour for viz elements (arrows, markers, tints) — NOT for stat text (section 13)
- [ ] Match filter pill theme to card colour scheme (green pills ↔ green card, white pills ↔ glass card)

**Interaction & Layout**
- [ ] Use fixed info bar for mobile interaction, not floating tooltips (section 8)
- [ ] Decide filter strategy: server re-fetch (aggregation changes) vs client-side (show/hide) — section 16

**Verification**
- [ ] Verify with a real player whose position/wing you know
- [ ] Check light-coloured teams (Tottenham, Leeds) if using team colour backgrounds

---

## 19. Radar Chart (Percentile Ranks)

**What it does:** Displays a player's per-90 stats as percentile ranks with two comparison modes — Full profile compares against all outfield players (for side-by-side comparison), Offense/Defense profiles compare against position peers.

**Data flow:**
- Supabase RPC `get_player_radar(p_lens_player_id UUID)` → returns JSONB with:
  - `position_category` — player's classified position (Forward/Midfielder/Defender/Goalkeeper)
  - `outfield_count` — total outfield players in comparison pool (~352)
  - `peer_count` — players in same position category
  - `full` — 8 percentile keys computed vs ALL outfield players (excludes GK)
  - `percentiles` — 19 percentile keys computed vs position peers only
- The RPC joins `raw_understat_player_profiles` (season totals) + `raw_whoscored_events_players` (event counts) via `player_external_ids`, computes per-90 values, then applies `PERCENT_RANK()` window function
- Two separate ranking windows in SQL: `ranked_full` (all outfield, for Full profile) and `ranked_pos` (position peers, for Offense/Defense)
- Frontend query: `getPlayerRadar(lensPlayerId)` in `lib/queries/player.ts`

**Position classification (CRITICAL — Transfermarkt first):**
- Uses Transfermarkt `position` field as PRIMARY source (cleaner values: "Right Winger", "Centre-Forward", "Attacking Midfield", etc.)
- Falls back to WhoScored `positions_ws` only when `position` is null
- SQL: `COALESCE(p.position, ws.positions_ws, '')` — NOT the other way around
- Frontend: `classifyPosition(positionsWs, position)` in `lib/utils/position.ts` uses `position ?? positionsWs`
- Classification order: Forward (centre-forward/winger/forward) → Goalkeeper → Defender (centre-back/left-back/right-back/defender) → Midfielder (midfield/midfielder)
- This fixed misclassifications: Saka (Right Winger → Forward), Bruno Fernandes (Attacking Midfield → Midfielder)

**Dual comparison model:**
- **Full profile** → universal 8 axes, percentiles vs ALL outfield players (~352). This enables direct side-by-side comparison between any two outfield players regardless of position.
- **Offense profile** → position-specific axes, percentiles vs position peers. Shows attacking ability relative to role.
- **Defense profile** → position-specific axes, percentiles vs position peers. Shows defensive ability relative to role.

**Full profile axes (universal for all outfield):**
Goals, Assists, Key Passes, Prog Passes, Shots, Tackles, Interceptions, Recoveries

**Position-specific Offense axes:**
- Forward: Goals, npxG, Shots, xA, Take-Ons, Key Passes, xG Chain, xG Buildup
- Midfielder: Goals, npxG, Assists, xA, Key Passes, xG Chain, Take-Ons, Shots
- Defender: Goals, Assists, Key Passes, Prog Passes, xG Chain, xG Buildup, Take-Ons, Passes

**Position-specific Defense axes:**
- Forward: Tackles, Interceptions, Recoveries, Aerials, xG Buildup, Prog Passes
- Midfielder: Tackles, Interceptions, Recoveries, Aerials, Clearances, Prog Passes
- Defender: Tackles, Interceptions, Clearances, Aerials, Recoveries, Passes

**Goalkeeper (all profiles are GK-specific, compared vs GK peers):**
- Full: Saves, Claims, Sweeper, Prog Passes, Passes, Recoveries
- Offense: Passes, Prog Passes, xA, Key Passes, xG Chain, xG Buildup
- Defense: Saves, Claims, Sweeper, Aerials, Recoveries, Clearances

**Component: `components/player/radar-chart.tsx`**
- Client component (`"use client"`) for profile switching
- SVG-based polar chart: ViewBox 440×440, R=110 max radius, LABEL_R=140
- Concentric ring grid at 25%/50%/75%/100%, inner rings white (0.12 opacity), outer ring team colour with glow filter
- Team-colour data polygon with radial gradient fill + glow filter
- Labels stacked vertically at each vertex: percentile value (14px bold, coloured) on top, stat name (10px muted) below
- CSS `transition: all 0.5s cubic-bezier(0.4, 0, 0.2, 1)` on polygon + dots for morph animation between profiles
- Percentile values colour-coded: ≥80 green (`#5CA897`), 50–79 neutral white, <50 red-ish (`#C2605A`)
- Subtitle dynamically shows "vs all outfield · 352 players" for Full, "vs Forwards · 97 players" for Offense/Defense
- Profile pills with team-colour active state

**Visibility:** Shown for ALL positions when `radarData.full` and `radarData.percentiles` are non-null. Placed directly below Key Stats Strip.

**Peer counts (approx):** Forwards ~97, Midfielders ~115, Defenders ~140, Goalkeepers ~26, All outfield ~352
