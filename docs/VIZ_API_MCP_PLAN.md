# Flickstat Viz API + MCP: plan

Status: proposal, 2026-12-22. Nothing built yet. Open decisions are in section 9.

## 1. The idea

Anyone (a content creator, a journalist, an AI assistant, us) asks for a
Flickstat visual by name and filters, for example "Elliot Anderson's heatmap,
passes only", and gets back that exact card in the exact Flickstat design,
with a link back to flickstat.com. Every delivery carries the brand, so each
use is distribution for us.

**Two rules this plan follows:**

1. **No new filters.** The parameters of a request are the filters that card
   already has on the site, with the same values. If a filter is not on the
   site, the API does not offer it. A request is "open this card with these
   controls already set".
2. **Serve each visual the way it works on the site.** An interactive card is
   delivered interactive (the live component, which the viewer can keep
   using); a still image is the fallback for places that cannot run it (X,
   Instagram, chat clients without UI support).

## 2. Feasibility: yes, and most of it already exists

| Need | What exists today |
|---|---|
| Data per player / team / match | RPCs keyed on `lens_player_id` + competition + season (`get_player_touch_events`, `get_player_passes`, `get_player_shots`, `get_player_defensive_actions`, ...), team RPCs (`get_team_pressing_zones`, `get_league_pressing_board`, ...) and match RPCs (`get_match_pass_network`, `get_match_attack_routes`, `get_match_zone_control`, ...). |
| The visuals | The components themselves, with all the design work done. |
| The filters | Each card's filters live in its model hook or component state (section 4 lists every one). |
| A branded export | `Shareable` turns a card into a branded PNG (html-to-image, canvas-safe) and builds share links. |
| Name to entity | `/api/search`, `get_player_by_slug`, `get_team_by_slug`, `get_match_by_slug` (which since 0170 also finds rescheduled matches). |
| Caching | Data changes only when the pipeline runs, and it already revalidates cache tags. |

What has to be built:

1. **Filters can't be set from outside.** Every card starts at `useState("all")`
   (or its equivalent). Each needs an optional `initial` input with the same
   keys and values as its controls. Site defaults stay unchanged.
2. **Some filter options depend on the data.** The pass network's thresholds
   are "All" plus two steps scaled to that team's busiest pair in that match
   (about 25% and 50%), so a "25+" step exists in some matches and not in
   others. The match chips are that player's matches. The API must offer the
   options that exist for the requested entity, never accept arbitrary values.
3. **Framing.** `next.config.ts` allows only our portfolio origins to frame
   the site. Embeds need their own policy.
4. **Firewall.** Vercel Bot Protection challenges any non-browser client
   (`docs/BOT_PROTECTION.md`). The API and MCP endpoints need a bypass rule
   plus our own auth, like `/api/revalidate`.
5. **Server-side images.** `next/og` (satori) cannot run our Tailwind
   components or the canvas heatmap, so same-design PNGs need a headless browser.

## 3. Architecture: one registry, four surfaces

```
                       ┌─────────────────────────────┐
                       │  VIZ REGISTRY (one file)     │
                       │  per card: entity, filters   │
                       │  (mirroring the site),       │
                       │  options resolver, loader,   │
                       │  component, size, summary    │
                       └──────────────┬──────────────┘
          ┌───────────────┬───────────┴──────┬──────────────────┐
          ▼               ▼                  ▼                  ▼
   /embed/...       /api/v1/render      /api/v1/...         MCP server
   live card        PNG (headless       JSON: summary,      tools generated
   (same React      browser shoots      options, embed +    from the registry
   component)       the embed)          image URLs
```

One registry entry per card. The filters in it are typed from the card's own
types (`HeatmapFilter`, `PassFilter`, `ShotFilter`, ...), so the API cannot
drift from the site: change a chip on the site and the API changes with it.

```ts
// lib/viz/registry.ts (sketch)
"player.heatmap": {
  entity: "player",
  scope: ["competition", "season"],                   // the player page's scope
  filters: {
    filter: z.enum(["all", "pass", "carry", "shot", "dribble", "defensive"]),  // = HeatmapFilter
    match: matchOf("player"),                         // "all" or one of HIS matches
    zone: z.number().int().min(0).max(17).optional(), // opens a zone, as a click does
  },
  options: (player, scope) => ({ match: playerMatches(player, scope) }),  // data-driven values
  load: (player, scope) => getPlayerTouchEvents(player.lens_player_id, scope),
  Component: HeatmapZones,
  summarize: (data, f) => ({ touches, mainZone, attHalfPct }),  // the card's own stat strip
}
```

`options` is what makes data-dependent filters safe: for a match pass
network it returns that match's actual threshold steps; for a player it
returns the matches he played. An invalid value gets a 400 listing the valid
ones, which is also how an AI assistant corrects itself.

### 3.1 Embeds: `/embed/{viz}/{slug}?filters`

`flickstat.com/embed/player-heatmap/elliot-anderson?filter=pass&zone=9`

- Renders the real component, interactive exactly as on the site, opened with
  the requested filters set. The viewer can keep using every control.
- No site chrome; a slim footer with the logo and "View on Flickstat" (UTM-tagged).
- `frame-ancestors *` for `/embed/*` only; the rest of the site keeps its
  clickjacking protection.
- **oEmbed** (`/api/oembed`): paste a flickstat.com link into WordPress, Ghost,
  Notion or Discord and the card appears.
- An **"Embed"** item in the existing `Shareable` menu copies the iframe code
  for the card *as currently filtered*, so the site itself is the request
  builder: set the chips, click Embed.

### 3.2 Images: `/api/v1/render/{viz}/{slug}.png?filters`

- Same URL shape. Headless Chromium opens the embed in a static mode and
  screenshots it, so the PNG is identical to the site. It reuses the
  `Shareable` export layout (brand strip, context line).
- Runs as a Vercel function with `@sparticuz/chromium` to start; can move to
  the VM we already run for the WC relay if volume makes that cheaper.
- Cached in Supabase Storage, keyed by `viz + filters + data version` (the
  last pipeline run). Repeats are a file read; the nightly run refreshes them.
- Sizes: 1200x800 (blog), 1080x1350 (X/Instagram, our X graphics shell), 1080x1080.

### 3.3 JSON API: `/api/v1/...`

```
GET /api/v1/resolve?q=elliot anderson&type=player     -> candidates, for disambiguation
GET /api/v1/catalog                                     -> every card and its filters
GET /api/v1/options/player-heatmap/elliot-anderson      -> his seasons, his matches
GET /api/v1/viz/player-heatmap/elliot-anderson?filter=pass
  -> { viz, entity, filters (resolved), summary, embed_url, image_url, page_url, data_as_of }
```

It returns visuals and the numbers the card itself prints, not raw event
coordinates (section 6).

### 3.4 MCP server: `/api/mcp`

Remote MCP (streamable HTTP, Vercel's `mcp-handler`, inside the same Next
app). Tools come from the registry: `find_player` / `find_team` /
`find_match`, `list_visualizations`, `get_options`, and one tool per card
(`player_heatmap`, `match_pass_network`, ...) whose input schema is that
card's filters.

Each result returns the summary as text, the PNG, and the links. With the
**MCP Apps** extension (supported in Claude and ChatGPT) the result also
carries the embed as a UI resource, so the user gets the live, interactive
card inside the chat. That is rule 2 applied to assistants. Clients without
it fall back to the PNG. Re-check host support when building; it moves fast.

## 4. The cards and their existing filters

This is the parameter set. Every value is copied from the component as it
ships today.

### Player cards (scope: competition + season, as the player page picks)

| Card | Filters (site values) |
|---|---|
| **Heatmap** (`HeatmapZones`) | `filter`: all, pass, carry, shot, dribble, defensive · `match`: all or one of his matches · `zone`: one of the 18 zones (opens it) |
| **Pass map** (`PassMap`) | `filter`: all, progressive, key, corner · `match` · `zone` · `zone_outcome`: all, ok, fail · `zones`: on/off |
| **Shot map** | `season`: all or one · `filter`: ALL, GOALS, ON TARGET, BIG CHANCES · `match` · `zone` (pinned) · `outcome`: goal, own, saved, post, missed · `uniform_size`: on/off |
| **Defensive map** | `type`: all, Tackle, Interception, BallRecovery, Aerial, Clearance · `match` · `outcome`: all, won, lost |
| **Save map** (keepers) | `season`: all or one · `filter`: ALL, SAVED, CONCEDED, BIG CHANCES · `match` · `zone` (pinned) · `outcome` (pinned) · `uniform_size`: on/off |

### Team cards

| Card | Filters |
|---|---|
| **Pressing zones** (`TeamPressingZones`) | `type`: all, tackle, interception, recovery · `mode`: team, diff · `third`: one of the three pitch thirds · `zone` |
| **Pressing board** (`TeamPressingBoard`) | `metric`: ppda, height |

### Match cards

| Card | Filters |
|---|---|
| **Pass network** (`MatchPassNetwork`) | `side`: home, away · `min_passes`: All or one of that match's two steps (from `options`) · `player`: focus one player |
| **How they attacked** | `metric`: attacks, shots, xg · `side`: home, away |
| **Zone dominance** | `view`: control, regains, home, away · `filter`: all, h1, h2, level, home_ahead, away_ahead |
| Header, key events, lineups, xG, momentum | no filters: served as they render |

The remaining cards (radar, comparison, grades, season tables, team
chance creation, fouls, goal timing...) get their rows when they join the
registry, following the same rule.

Two things are deliberately **not** in the API because they are not on the
site: a "last N matches" window (the match chips are all-or-one) and a season
pass network for a team (the network is per match). If we want either, it
goes on the site first and the API inherits it.

## 5. Security, abuse and cost

- **Keys** for `/api/v1` and MCP: `api_keys` (hashed key, owner, tier, daily
  quota) + `api_usage`. Embeds and oEmbed stay keyless (browser-loaded,
  already rate-limited by `proxy.ts`).
- **Firewall:** a Vercel bypass rule for `/api/v1/*` and `/api/mcp` scoped to
  an `Authorization` header, like `/api/revalidate`. Test that `/embed/*`
  loads inside a third-party iframe with Bot Protection on: a challenge
  inside an iframe may never complete (third-party cookies). Test it, don't
  assume it.
- **Limits:** a per-key limit on the render endpoint, the only expensive one.
- **Cost:** renders, and the Storage cache makes repeats free. Data reads hit
  existing cached RPCs.

## 6. The big risk: data licensing

The event data behind most cards comes from WhoScored (Opta data), scraped
past their bot protection. Showing visuals on our own site is one level of
exposure; **serving them through a public API, embeds and an MCP is
redistribution at scale**, and Opta enforces its rights. That is why the
plan returns rendered visuals and the card's own printed numbers, never
event coordinates. Even so, this needs a deliberate decision before anything
public ships: a view on the terms, and which cards could run on BSD data,
which allows commercial use. It is the one decision that could undo the
rest, so it comes first.

## 7. Phases

| Phase | Ships | Size |
|---|---|---|
| **0. Decide** | Section 9; licensing view; first cards | days |
| **1. Embeds** | Registry; `initial` filter input on heatmap + pass map; `/embed` for both; `frame-ancestors`; branded footer + UTM; "Embed" in Shareable; oEmbed | ~1.5 weeks |
| **2. Images** | Headless render endpoint, Storage cache on data version, three sizes | ~1 week |
| **3. API v1** | resolve, catalog, options, viz endpoints, keys + quotas, firewall rule, docs page generated from the registry | ~1-1.5 weeks |
| **4. MCP** | Registry-generated tools, PNG + text results, MCP Apps UI, directory listings | ~1 week |
| **5. More cards** | Each card: an `initial` input, a registry entry, a static mode. ~1-2 days per card | ongoing |

Phase 1 is useful on its own: creators can embed cards before any API exists,
and it shows whether there is demand.

## 8. Changes to existing code

- Each card in the registry gains an optional `initial` prop with exactly its
  existing filter keys. Defaults unchanged, so the site behaves the same.
- A `static` render mode per card (no hover, no mid-animation capture),
  reusing the Shareable canvas snapshot.
- `next.config.ts`: a second `frame-ancestors` rule for `/embed/*`.
- New: `lib/viz/registry.ts`, `app/embed/...`, `app/api/v1/...`,
  `app/api/mcp/...`, `app/api/oembed`, migration for `api_keys`/`api_usage`.
- Pipeline: only a "data version" stamp for the render cache.

## 9. Decisions needed

1. **Licensing stance** (section 6): ship WhoScored-based cards as visuals
   only, wait for a terms view, or start with BSD-based cards?
2. **First audience:** creators (embeds + images first) or assistants (MCP
   first)? The plan assumes creators, since embeds come almost free.
3. **Keyless embeds and images** (maximum spread), keys only for JSON/MCP?
4. **First cards:** player heatmap + pass map, or include the match pass
   network, since it is the flagship team-style request?
5. **Paid tier later?** If yes, phase 3's key design should leave room now.
6. **Domain:** `flickstat.com/api/v1` + `/api/mcp`, or `api.` / `mcp.`
   subdomains (cleaner firewall rules)?
